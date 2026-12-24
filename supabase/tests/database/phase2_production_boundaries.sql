-- Run as the database administrator against a disposable database or via
-- a single transaction. Only fixture IDs are changed; every change rolls back.
BEGIN;
INSERT INTO auth.users(id,email,raw_user_meta_data)
VALUES ('f1000000-0000-4000-8000-000000000001','phase2-host@example.test','{}'),
       ('f1000000-0000-4000-8000-000000000002','phase2-member@example.test','{}'),
       ('f1000000-0000-4000-8000-000000000003','phase2-outsider@example.test','{}');
UPDATE public.profiles SET account_status='active',
  username='phase2test'||right(id::text,1),display_name='Phase 2 Fixture'
WHERE id IN ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000003');
INSERT INTO public.profile_private(user_id,age_eligible_at,age_check_method,age_policy_version)
SELECT id,now(),'dob_self_attested','india_18_plus_v1' FROM public.profiles
WHERE id IN ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000003');
INSERT INTO public.profile_preferences(user_id,occupation) VALUES ('f1000000-0000-4000-8000-000000000002','Fixture only');
UPDATE public.profiles SET avatar_path=id::text||'/avatar.jpg'
WHERE id='f1000000-0000-4000-8000-000000000001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
  IF NOT public.is_eligible_active_user() THEN RAISE EXCEPTION 'Fixture host not eligible'; END IF;
  PERFORM public.create_activity('f2000000-0000-4000-8000-000000000001','Phase Two Fixture','Synthetic data','Outdoors','Fixture park','Private fixture venue',NULL,
    now()+interval '2 days',now()+interval '2 days 1 hour',5,'automatic',true);
  PERFORM public.register_device_push_token('ExpoPushToken[phase2-rollback-only]','android');
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id='f1000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Cross-user profile exposure';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profile_preferences WHERE user_id='f1000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Cross-user preferences exposure'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
  IF public.get_activity('f2000000-0000-4000-8000-000000000001') ? 'exactVenue' THEN
    RAISE EXCEPTION 'Nonmember received venue';
  END IF;
  PERFORM public.request_join('f2000000-0000-4000-8000-000000000001');
  IF public.get_activity('f2000000-0000-4000-8000-000000000001')->>'exactVenue' IS DISTINCT FROM 'Private fixture venue' THEN
    RAISE EXCEPTION 'Approved member did not receive venue';
  END IF;
  IF public.get_member_avatar_path('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001')
    IS DISTINCT FROM 'f1000000-0000-4000-8000-000000000001/avatar.jpg' THEN RAISE EXCEPTION 'Authorized avatar denied'; END IF;
  PERFORM public.send_message('f3000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','Synthetic test message');
  PERFORM public.register_device_push_token('ExpoPushToken[phase2-rollback-only]','android');
  IF NOT EXISTS (SELECT 1 FROM public.device_push_tokens WHERE token='ExpoPushToken[phase2-rollback-only]') THEN RAISE EXCEPTION 'Token transfer failed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.activity_messages WHERE id='f3000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Member realtime RLS denied'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.device_push_tokens WHERE token='ExpoPushToken[phase2-rollback-only]') THEN RAISE EXCEPTION 'Previous user retained token'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.activity_messages WHERE id='f3000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Host realtime RLS denied'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.activity_messages WHERE id='f3000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Outsider realtime RLS leak'; END IF;
  IF EXISTS (SELECT 1 FROM public.device_push_tokens WHERE token='ExpoPushToken[phase2-rollback-only]') THEN RAISE EXCEPTION 'Outsider token leak'; END IF;
  BEGIN
    PERFORM public.get_member_avatar_path('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Outsider avatar allowed';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'NOT_FOUND' THEN RAISE; END IF;
  END;
  IF has_function_privilege(current_user,'public.claim_push_delivery_job(uuid)','EXECUTE')
     OR has_function_privilege(current_user,'public.get_push_delivery_payload(uuid,uuid)','EXECUTE')
     OR has_function_privilege(current_user,'public.submit_verified_account_deletion(uuid)','EXECUTE')
     OR has_table_privilege(current_user,'public.push_delivery_receipts','SELECT') THEN
    RAISE EXCEPTION 'Privileged endpoint exposed';
  END IF;
END $$;
RESET ROLE;
-- Queue claim and payload on synthetic work only (earliest possible due time).
UPDATE public.push_delivery_queue SET next_attempt_at='-infinity'
WHERE recipient_id IN ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002');
SET LOCAL ROLE service_role;
DO $$ DECLARE j public.push_delivery_queue; payload jsonb; BEGIN
  SELECT * INTO j FROM public.claim_push_delivery_job('f4000000-0000-4000-8000-000000000001');
  IF j.id IS NULL OR j.recipient_id NOT IN ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Fixture claim failed'; END IF;
  payload := public.get_push_delivery_payload(j.id,'f4000000-0000-4000-8000-000000000001');
  IF payload IS NULL THEN RAISE EXCEPTION 'Claimed payload missing'; END IF;
  IF public.get_push_delivery_payload(j.id,'f4000000-0000-4000-8000-000000000002') IS NOT NULL THEN RAISE EXCEPTION 'Wrong lease returned payload'; END IF;
  PERFORM public.submit_verified_account_deletion('f1000000-0000-4000-8000-000000000002');
  IF EXISTS (SELECT 1 FROM public.device_push_tokens WHERE token='ExpoPushToken[phase2-rollback-only]') THEN RAISE EXCEPTION 'Pending deletion retained token'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'phase2 isolation, chat, avatar, push, and deletion-request boundaries passed' AS result;
