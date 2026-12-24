BEGIN;
-- The mobile app reads its own row directly. Other participants are projected
-- via activity RPCs; direct profile enumeration exposes unnecessary information.
ALTER POLICY profiles_authenticated_read ON public.profiles
  USING (id=(select auth.uid()) AND account_status='active' AND (select public.is_eligible_active_user()));
COMMIT;
