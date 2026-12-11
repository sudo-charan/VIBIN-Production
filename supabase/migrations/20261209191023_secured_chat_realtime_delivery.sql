-- Authorization-gated Postgres Changes for activity group chat.
-- Requires the activity owner and policy owner roles from earlier migrations.
-- The helper belongs to a schema not exposed through the Data API.
BEGIN;
CREATE SCHEMA IF NOT EXISTS vibin_internal;
REVOKE ALL ON SCHEMA vibin_internal FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA vibin_internal TO authenticated, vibin_activity_owner;
GRANT CREATE ON SCHEMA vibin_internal TO vibin_activity_owner;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
CREATE FUNCTION vibin_internal.can_receive_chat_message(p_activity_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT auth.uid() IS NOT NULL
  AND public.is_eligible_active_user()
  AND public.app_can_read_chat(p_activity_id,auth.uid()) $$;
ALTER FUNCTION vibin_internal.can_receive_chat_message(uuid) OWNER TO vibin_activity_owner;
SET ROLE vibin_activity_owner;
REVOKE ALL ON FUNCTION vibin_internal.can_receive_chat_message(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION vibin_internal.can_receive_chat_message(uuid) TO authenticated;
RESET ROLE;
REVOKE CREATE ON SCHEMA vibin_internal FROM vibin_activity_owner;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
-- These internal helpers must be callable by the wrapper's owner.
GRANT EXECUTE ON FUNCTION public.request_user_id() TO vibin_activity_owner;
GRANT vibin_policy_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_policy_owner;
GRANT EXECUTE ON FUNCTION public.is_eligible_active_user() TO vibin_activity_owner;
RESET ROLE;
REVOKE vibin_policy_owner FROM postgres GRANTED BY postgres;
-- SELECT is needed for Realtime; the policy ensures only current authorized
-- participants can read messages from an activity. No client write grant.
GRANT SELECT ON public.activity_messages TO authenticated;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_activity_owner;
CREATE POLICY chat_realtime_member_read ON public.activity_messages
FOR SELECT TO authenticated USING (vibin_internal.can_receive_chat_message(activity_id));
RESET ROLE;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_messages;
COMMIT;
