BEGIN;
-- Private account-owned preferences. No public profile projection is expanded.
CREATE TABLE public.profile_preferences (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 occupation text NOT NULL DEFAULT '' CHECK (char_length(occupation)<=320),
 languages text[] NOT NULL DEFAULT '{}' CHECK (cardinality(languages)<=100 AND octet_length(languages::text)<=8192),
 interests text[] NOT NULL DEFAULT '{}' CHECK (cardinality(interests)<=100 AND octet_length(interests::text)<=8192)
);
ALTER TABLE public.profile_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profile_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profile_preferences TO authenticated;
CREATE POLICY own_preferences ON public.profile_preferences FOR ALL TO authenticated USING (user_id = (select auth.uid()) AND (select public.is_eligible_active_user())) WITH CHECK (user_id = (select auth.uid()) AND (select public.is_eligible_active_user()));
COMMIT;
BEGIN;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO vibin_activity_owner;
CREATE FUNCTION public.list_discovery_page(p_after_at timestamptz DEFAULT NULL, p_after_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_uid uuid := public.app_actor(); v_result jsonb;
BEGIN
 IF v_uid IS NULL OR NOT public.is_eligible_active_user() THEN PERFORM public.app_fail('NOT_ELIGIBLE'); END IF;
 SELECT coalesce(jsonb_agg(public.app_activity_json(a.id,v_uid) ORDER BY a.starts_at,a.id),'[]'::jsonb) INTO v_result
 FROM (SELECT id,starts_at FROM public.activities WHERE status='published' AND ends_at>now() AND (p_after_at IS NULL OR (starts_at,id)>(p_after_at,p_after_id)) ORDER BY starts_at,id LIMIT 50) a;
 RETURN v_result;
END; $$;
ALTER FUNCTION public.list_discovery_page(timestamptz,uuid) OWNER TO vibin_activity_owner;
REVOKE ALL ON FUNCTION public.list_discovery_page(timestamptz,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_discovery_page(timestamptz,uuid) TO authenticated;
REVOKE CREATE ON SCHEMA public FROM vibin_activity_owner;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
