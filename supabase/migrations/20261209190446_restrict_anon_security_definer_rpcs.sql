-- Initial attempt to remove anonymous privileges. Later owner-run correction is required.
DO $$
DECLARE f record;
BEGIN
 FOR f IN SELECT p.oid,p.oid::regprocedure AS signature,
  has_function_privilege('authenticated',p.oid,'EXECUTE') AS was_authenticated
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prosecdef AND has_function_privilege('anon',p.oid,'EXECUTE') LOOP
 EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon',f.signature);
 IF f.was_authenticated THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature); END IF;
 END LOOP;
END $$;
