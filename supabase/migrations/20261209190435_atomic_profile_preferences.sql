BEGIN;
CREATE FUNCTION public.save_profile_and_preferences(p_username text,p_display_name text,p_bio text,p_city text,p_occupation text,p_languages text[],p_interests text[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE uid uuid := auth.uid();
BEGIN
 IF uid IS NULL OR NOT public.is_eligible_active_user() THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 UPDATE public.profiles SET username=p_username,display_name=p_display_name,bio=p_bio,city=p_city WHERE id=uid;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;
 INSERT INTO public.profile_preferences(user_id,occupation,languages,interests) VALUES(uid,p_occupation,p_languages,p_interests)
 ON CONFLICT(user_id) DO UPDATE SET occupation=excluded.occupation,languages=excluded.languages,interests=excluded.interests;
END; $$;
REVOKE ALL ON FUNCTION public.save_profile_and_preferences(text,text,text,text,text,text[],text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.save_profile_and_preferences(text,text,text,text,text,text[],text[]) TO authenticated;
COMMIT;
