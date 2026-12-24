BEGIN;
-- Realtime's Postgres Changes authorization requires SELECT and a matching RLS
-- policy. Production already publishes activity_messages and has the policy,
-- but the authenticated role lost SELECT. Restore read-only access.
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_activity_owner;
GRANT SELECT ON public.activity_messages TO authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.activity_messages FROM authenticated;
RESET ROLE;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
