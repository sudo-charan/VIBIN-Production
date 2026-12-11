-- Make auth.uid() a statement-scoped stable expression in profile policies.
BEGIN;
ALTER POLICY profile_interests_authenticated_delete ON public.profile_interests USING (profile_id=(select auth.uid()) AND public.is_eligible_active_user());
ALTER POLICY profile_interests_authenticated_insert ON public.profile_interests WITH CHECK (profile_id=(select auth.uid()) AND public.is_eligible_active_user() AND EXISTS (SELECT 1 FROM public.interests i WHERE i.id=interest_id AND i.active));
ALTER POLICY profile_interests_authenticated_read ON public.profile_interests USING (profile_id=(select auth.uid()) AND public.is_eligible_active_user());
ALTER POLICY profiles_authenticated_update ON public.profiles USING (id=(select auth.uid()) AND account_status='active' AND public.is_eligible_active_user()) WITH CHECK (id=(select auth.uid()) AND account_status='active' AND public.is_eligible_active_user());
COMMIT;
