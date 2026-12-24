BEGIN;
-- Each physical Expo token belongs to at most one account.
-- Fail rather than silently choosing between historical duplicate assignments.
CREATE UNIQUE INDEX device_push_tokens_one_owner ON public.device_push_tokens(token);

CREATE FUNCTION public.register_device_push_token(p_token text, p_platform text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR NOT public.is_eligible_active_user() THEN
    RAISE EXCEPTION 'NOT_ELIGIBLE';
  END IF;
  IF p_token IS NULL OR length(p_token)>512 OR
     p_token !~ '^Expo(nent)?PushToken\[[^]]+\]$' OR
     p_platform IS NULL OR p_platform NOT IN ('android','ios') THEN
    RAISE EXCEPTION 'INVALID_PUSH_TOKEN';
  END IF;
  -- Serialize registration with account deactivation.
  PERFORM 1 FROM public.profiles WHERE id=actor AND account_status='active' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
  INSERT INTO public.device_push_tokens(user_id,token,platform,updated_at)
  VALUES(actor,p_token,p_platform,now())
  ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,
    platform=excluded.platform,updated_at=excluded.updated_at;
END; $$;
REVOKE ALL ON FUNCTION public.register_device_push_token(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.register_device_push_token(text,text) TO authenticated;

ALTER TABLE public.push_delivery_queue
  ADD COLUMN lease_id uuid,
  ADD COLUMN lease_until timestamptz,
  ADD COLUMN accepted_tokens text[] NOT NULL DEFAULT '{}',
  ADD COLUMN outcome text CHECK(outcome IN ('accepted','skipped','exhausted'));
CREATE INDEX push_queue_due ON public.push_delivery_queue(next_attempt_at,created_at)
  WHERE delivered_at IS NULL AND attempts<5;

-- Service-only atomic claim: concurrent workers cannot send the same pending job.
CREATE FUNCTION public.claim_push_delivery_job(p_lease uuid)
RETURNS SETOF public.push_delivery_queue LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
  UPDATE public.push_delivery_queue q
  SET lease_id=p_lease, lease_until=now()+interval '2 minutes'
  WHERE p_lease IS NOT NULL AND q.id=(
    SELECT j.id FROM public.push_delivery_queue j
    WHERE j.delivered_at IS NULL AND j.attempts<5 AND j.next_attempt_at<=now()
      AND (j.lease_until IS NULL OR j.lease_until<=now())
    ORDER BY j.next_attempt_at,j.created_at
    FOR UPDATE SKIP LOCKED LIMIT 1
  ) RETURNING q.*;
$$;
REVOKE ALL ON FUNCTION public.claim_push_delivery_job(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.claim_push_delivery_job(uuid) TO service_role;

-- The worker previously tried to select profiles directly despite lacking that
-- grant. A narrow, service-only payload RPC avoids broad access to private rows.
CREATE FUNCTION public.get_push_delivery_payload(p_job uuid,p_lease uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT jsonb_build_object(
    'kind',n.kind,'activityId',n.activity_id,'notificationId',n.id,
    'tokens',coalesce((SELECT jsonb_agg(t.token ORDER BY t.token)
      FROM public.device_push_tokens t WHERE t.user_id=q.recipient_id
        AND NOT(t.token=ANY(q.accepted_tokens))), '[]'::jsonb))
  FROM public.push_delivery_queue q
  JOIN public.membership_notifications n ON n.id=q.notification_id AND n.user_id=q.recipient_id
  JOIN public.profiles p ON p.id=q.recipient_id AND p.account_status='active'
  WHERE q.id=p_job AND q.lease_id=p_lease AND q.lease_until>now() AND q.delivered_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.get_push_delivery_payload(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_push_delivery_payload(uuid,uuid) TO service_role;

CREATE TABLE public.push_delivery_receipts(
  receipt_id text PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  check_after timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
  checked_at timestamptz,
  outcome text CHECK(outcome IN ('ok','error','expired'))
);
ALTER TABLE public.push_delivery_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_delivery_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.push_delivery_receipts TO service_role;
CREATE INDEX push_receipts_due ON public.push_delivery_receipts(check_after) WHERE checked_at IS NULL;
-- Resolve avatar visibility without granting the Edge Function access to profiles
-- and blocks. Only a verified caller sharing the activity can get the path.
CREATE FUNCTION public.get_member_avatar_path(p_activity_id uuid,p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid := auth.uid(); person jsonb; avatar text;
BEGIN
  IF actor IS NULL OR NOT public.is_eligible_active_user() THEN
    RAISE EXCEPTION 'NOT_ELIGIBLE';
  END IF;
  person := public.get_activity_person(p_activity_id,p_user_id);
  IF person IS NULL OR person->>'id' IS DISTINCT FROM p_user_id::text OR EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id=actor AND b.blocked_id=p_user_id)
      OR (b.blocker_id=p_user_id AND b.blocked_id=actor)
  ) THEN RETURN NULL; END IF;
  SELECT p.avatar_path INTO avatar FROM public.profiles p
    WHERE p.id=p_user_id AND p.account_status='active'
      AND p.avatar_path=p_user_id::text||'/avatar.jpg';
  RETURN avatar;
END; $$;
REVOKE ALL ON FUNCTION public.get_member_avatar_path(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_member_avatar_path(uuid,uuid) TO authenticated;
COMMIT;
