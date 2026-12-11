-- Stage 1: verified account deletion request. Full cleanup requires approved retention rules.
BEGIN;
CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','processing','external_cleanup_pending','completed','failed')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  last_error_code text
);
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_requests FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.submit_verified_account_deletion(p_user_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_id uuid;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'USER_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id=p_user_id) THEN RAISE EXCEPTION 'USER_NOT_FOUND'; END IF;
  UPDATE public.profiles SET account_status='deletion_pending' WHERE id=p_user_id AND account_status IN ('active','deletion_pending');
  IF NOT FOUND THEN RAISE EXCEPTION 'ACCOUNT_NOT_ACTIVE'; END IF;
  INSERT INTO public.account_deletion_requests(user_id,status) VALUES(p_user_id,'requested')
  ON CONFLICT(user_id) DO UPDATE SET user_id=excluded.user_id RETURNING id INTO v_id;
  RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.submit_verified_account_deletion(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.submit_verified_account_deletion(uuid) TO service_role;
COMMIT;
