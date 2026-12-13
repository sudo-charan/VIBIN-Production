BEGIN;
CREATE FUNCTION public.get_my_account_status() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT account_status FROM public.profiles WHERE id=auth.uid() LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.get_my_account_status() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_my_account_status() TO authenticated;
COMMIT;
