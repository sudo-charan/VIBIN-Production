BEGIN;
GRANT CREATE ON SCHEMA vibin_internal TO vibin_activity_owner;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_activity_owner;
CREATE OR REPLACE FUNCTION vibin_internal.can_receive_chat_message(p_activity_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT public.request_user_id() IS NOT NULL AND public.is_eligible_active_user()
 AND public.app_can_read_chat(p_activity_id,public.request_user_id()) $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA vibin_internal FROM vibin_activity_owner;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
