BEGIN;
-- No existing request is approved by this migration. A responsible operator
-- must review retention and explicitly approve one request before processing.
ALTER TABLE public.account_deletion_requests
  ADD COLUMN approved_at timestamptz,
  ADD COLUMN retention_policy text CHECK(retention_policy = 'retain_anonymized_safety'),
  ADD COLUMN cleanup_lease_id uuid,
  ADD COLUMN cleanup_lease_until timestamptz,
  ADD CONSTRAINT deletion_approval_pair CHECK ((approved_at IS NULL)=(retention_policy IS NULL));
-- The worker may process explicitly approved requests but cannot approve,
-- create, delete, or rewrite the subject of a request through the API.
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.account_deletion_requests FROM service_role;
GRANT SELECT ON public.account_deletion_requests TO service_role;
GRANT UPDATE(status,cleanup_lease_id,cleanup_lease_until,last_error_code,processed_at)
  ON public.account_deletion_requests TO service_role;

CREATE FUNCTION public.claim_reviewed_deletion(p_request uuid,p_lease uuid)
RETURNS SETOF public.account_deletion_requests LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
  UPDATE public.account_deletion_requests SET status='processing',
    cleanup_lease_id=p_lease,cleanup_lease_until=now()+interval '5 minutes',last_error_code=NULL
  WHERE id=p_request AND p_lease IS NOT NULL AND approved_at IS NOT NULL
    AND retention_policy IS NOT NULL AND status IN ('requested','processing','external_cleanup_pending','failed')
    AND (cleanup_lease_until IS NULL OR cleanup_lease_until<=now())
  RETURNING *;
$$;
REVOKE ALL ON FUNCTION public.claim_reviewed_deletion(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.claim_reviewed_deletion(uuid,uuid) TO service_role;

-- Only the restricted activity-function owner can use this narrowly scoped
-- helper. The approval and current lease must match a disabled account.
CREATE FUNCTION public.reviewed_deletion_subject(p_request uuid,p_lease uuid)
RETURNS TABLE(subject uuid,policy text) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT r.user_id,r.retention_policy FROM public.account_deletion_requests r
  JOIN public.profiles p ON p.id=r.user_id AND p.account_status='deletion_pending'
  WHERE r.id=p_request AND r.status='processing' AND r.approved_at IS NOT NULL
    AND r.cleanup_lease_id=p_lease AND r.cleanup_lease_until>now();
$$;
REVOKE ALL ON FUNCTION public.reviewed_deletion_subject(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.reviewed_deletion_subject(uuid,uuid) TO vibin_activity_owner;

GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO vibin_activity_owner;
SET ROLE vibin_activity_owner;
CREATE FUNCTION public.prepare_reviewed_deletion(p_request uuid,p_lease uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; retention text;
BEGIN
  SELECT subject,policy INTO actor,retention FROM public.reviewed_deletion_subject(p_request,p_lease);
  IF actor IS NULL THEN RAISE EXCEPTION 'DELETION_NOT_APPROVED'; END IF;
  -- Hosted activities and their dependent rows will cascade when Auth is
  -- hard-deleted. Scrub reports referencing them *before* that cascade.
  IF retention='retain_anonymized_safety' THEN
    UPDATE public.reports r SET reporter_id=CASE WHEN r.reporter_id=actor THEN NULL ELSE r.reporter_id END,
      target_id=CASE WHEN (r.target_type='user' AND r.target_id=actor)
        OR (r.target_type='activity' AND r.target_id IN (SELECT id FROM public.activities WHERE host_user_id=actor))
        OR (r.target_type='message' AND r.target_id IN (SELECT m.id FROM public.activity_messages m
          JOIN public.activities a ON a.id=m.activity_id WHERE m.sender_id=actor OR a.host_user_id=actor))
        THEN gen_random_uuid() ELSE r.target_id END,
      details=''
    WHERE r.reporter_id=actor OR (r.target_type='user' AND r.target_id=actor)
      OR (r.target_type='activity' AND r.target_id IN (SELECT id FROM public.activities WHERE host_user_id=actor))
      OR (r.target_type='message' AND r.target_id IN (SELECT m.id FROM public.activity_messages m
          JOIN public.activities a ON a.id=m.activity_id WHERE m.sender_id=actor OR a.host_user_id=actor));
    UPDATE public.activity_messages SET body='[Deleted account]',sender_id=NULL WHERE sender_id=actor;
  ELSE RAISE EXCEPTION 'DELETION_POLICY_REQUIRED';
  END IF;
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.prepare_reviewed_deletion(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.prepare_reviewed_deletion(uuid,uuid) TO service_role;
RESET ROLE;
REVOKE CREATE ON SCHEMA public FROM vibin_activity_owner;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
