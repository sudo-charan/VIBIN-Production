-- Turning off access must remove outstanding push destinations and jobs immediately.
BEGIN;
CREATE FUNCTION public.clear_push_for_inactive_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NEW.account_status IS DISTINCT FROM 'active' THEN
    DELETE FROM public.device_push_tokens WHERE user_id=NEW.id;
    DELETE FROM public.push_delivery_queue WHERE recipient_id=NEW.id AND delivered_at IS NULL;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.clear_push_for_inactive_profile() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER inactive_profile_push_cleanup AFTER UPDATE OF account_status ON public.profiles
FOR EACH ROW WHEN (NEW.account_status IS DISTINCT FROM 'active')
EXECUTE FUNCTION public.clear_push_for_inactive_profile();
COMMIT;
