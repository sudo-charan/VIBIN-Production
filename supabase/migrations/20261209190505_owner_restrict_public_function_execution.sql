-- Replayable correction to security definer RPC grants, executed by the function owner.
BEGIN;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_activity_owner;
DO $$
DECLARE f record;
BEGIN
 FOR f IN SELECT p.oid,p.oid::regprocedure AS signature,
   has_function_privilege('authenticated',p.oid,'EXECUTE') AS was_auth
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prosecdef AND pg_get_userbyid(p.proowner)='vibin_activity_owner'
   AND has_function_privilege('anon',p.oid,'EXECUTE')
 LOOP
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f.signature);
   IF f.was_auth THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.signature); END IF;
   IF has_function_privilege('anon',f.oid,'EXECUTE') THEN
     RAISE EXCEPTION 'Anonymous access remains on %',f.signature;
   END IF;
 END LOOP;
END $$;
RESET ROLE;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
