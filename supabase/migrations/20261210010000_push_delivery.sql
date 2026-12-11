-- Push tokens are private to their owner; delivery queue is service-role only.
BEGIN;
CREATE TABLE IF NOT EXISTS public.device_push_tokens (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL CHECK (token ~ '^ExponentPushToken\[[^]]+\]$|^ExpoPushToken\[[^]]+\]$'),
  platform text NOT NULL CHECK (platform IN ('android','ios')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, token)
);
CREATE INDEX IF NOT EXISTS device_push_tokens_token_idx ON public.device_push_tokens(token);
ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.device_push_tokens FROM PUBLIC,anon,authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_push_tokens TO authenticated;
CREATE POLICY device_push_tokens_self ON public.device_push_tokens FOR ALL TO authenticated
  USING (user_id=(SELECT auth.uid()) AND public.is_eligible_active_user())
  WITH CHECK (user_id=(SELECT auth.uid()) AND public.is_eligible_active_user());
CREATE TABLE IF NOT EXISTS public.push_delivery_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL UNIQUE REFERENCES public.membership_notifications(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_delivery_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_delivery_queue FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.enqueue_membership_push() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.push_delivery_queue(notification_id,recipient_id) VALUES (NEW.id,NEW.user_id)
 ON CONFLICT(notification_id) DO NOTHING;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enqueue_membership_push() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER enqueue_membership_push AFTER INSERT ON public.membership_notifications
FOR EACH ROW EXECUTE FUNCTION public.enqueue_membership_push();
COMMIT;
