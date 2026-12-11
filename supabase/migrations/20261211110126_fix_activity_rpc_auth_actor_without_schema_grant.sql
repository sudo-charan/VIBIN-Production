-- Applied to production on 2026-12-11.
-- Fixes activity RPC HTTP 403 ("permission denied for schema auth").
-- app_actor() is SECURITY INVOKER called from restricted SECURITY DEFINER
-- activity RPCs. Its former direct auth.uid() reference required an auth
-- schema privilege intentionally not granted to vibin_activity_owner.
-- Reuse the existing, restricted public.request_user_id() helper instead.
--
-- The activity owner role is deliberately unable to CREATE in public or
-- assume it by SET ROLE from postgres. These grants are temporary and
-- are reset below. The supplemental postgres-granted role membership
-- must be removed by the follow-up migration 20261211110151.
GRANT CREATE ON SCHEMA public TO vibin_activity_owner;
GRANT vibin_activity_owner TO postgres WITH SET TRUE;
SET ROLE vibin_activity_owner;
CREATE OR REPLACE FUNCTION public.app_actor()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  v_uid uuid := public.request_user_id();
BEGIN
  IF v_uid IS NULL OR NOT public.is_eligible_active_user() THEN
    PERFORM public.app_fail('NOT_ELIGIBLE');
  END IF;
  RETURN v_uid;
END;
$function$;
RESET ROLE;
REVOKE CREATE ON SCHEMA public FROM vibin_activity_owner;
GRANT vibin_activity_owner TO postgres WITH SET FALSE;
