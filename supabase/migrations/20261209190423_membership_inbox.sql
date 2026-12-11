BEGIN;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_activity_owner;
GRANT REFERENCES ON public.activities TO postgres;
GRANT TRIGGER ON public.activity_members TO postgres;
RESET ROLE;
CREATE TABLE public.membership_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('join_request','approved','rejected','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz
);
CREATE INDEX membership_notifications_inbox_idx ON public.membership_notifications(user_id,created_at DESC,id DESC);
ALTER TABLE public.membership_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.membership_notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE(read_at) ON public.membership_notifications TO authenticated;
CREATE POLICY inbox_read ON public.membership_notifications FOR SELECT TO authenticated USING (user_id=(select auth.uid()) AND (select public.is_eligible_active_user()));
CREATE POLICY inbox_mark ON public.membership_notifications FOR UPDATE TO authenticated USING (user_id=(select auth.uid()) AND (select public.is_eligible_active_user())) WITH CHECK (user_id=(select auth.uid()) AND (select public.is_eligible_active_user()));
CREATE FUNCTION public.emit_membership_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE recipient uuid; event_kind text;
BEGIN
 IF TG_OP='UPDATE' AND OLD.status=NEW.status THEN RETURN NEW; END IF;
 IF NEW.status='pending' THEN
   SELECT host_user_id INTO recipient FROM public.activities WHERE id=NEW.activity_id;
   event_kind:='join_request';
 ELSE
   recipient:=NEW.user_id; event_kind:=NEW.status;
 END IF;
 IF recipient IS NOT NULL AND event_kind IN ('join_request','approved','rejected','cancelled') THEN
   INSERT INTO public.membership_notifications(user_id,activity_id,kind) VALUES(recipient,NEW.activity_id,event_kind);
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.emit_membership_notification() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER membership_notification AFTER INSERT OR UPDATE OF status ON public.activity_members FOR EACH ROW EXECUTE FUNCTION public.emit_membership_notification();
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
-- Only the recipient-owned inbox is published, never raw messages or private venues.
ALTER PUBLICATION supabase_realtime ADD TABLE public.membership_notifications;
COMMIT;
