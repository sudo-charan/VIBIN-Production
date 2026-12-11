BEGIN;
GRANT vibin_policy_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_policy_owner;
GRANT EXECUTE ON FUNCTION public.is_eligible_active_user() TO vibin_activity_owner;
RESET ROLE;
REVOKE vibin_policy_owner FROM postgres GRANTED BY postgres;
COMMIT;
