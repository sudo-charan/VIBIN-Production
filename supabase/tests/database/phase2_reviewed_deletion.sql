-- Synthetic identities only. The entire test is rolled back.
BEGIN;
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('f5100000-0000-4000-8000-000000000001','deletion-fixture@example.test','{}'),
 ('f5100000-0000-4000-8000-000000000002','deletion-other@example.test','{}');
UPDATE public.profiles SET account_status='active',username='deltest'||right(id::text,1),display_name='Deletion fixture'
 WHERE id IN ('f5100000-0000-4000-8000-000000000001','f5100000-0000-4000-8000-000000000002');
INSERT INTO public.profile_private(user_id,age_eligible_at,age_check_method,age_policy_version)
 SELECT id,now(),'dob_self_attested','india_18_plus_v1' FROM public.profiles
 WHERE id IN ('f5100000-0000-4000-8000-000000000001','f5100000-0000-4000-8000-000000000002');
INSERT INTO public.profile_preferences(user_id,occupation) VALUES ('f5100000-0000-4000-8000-000000000001','Fixture');
-- The restricted NOLOGIN role owns activity tables. Grant temporary
-- role-switch permission inside this rollback-only fixture, never in production.
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET LOCAL ROLE vibin_activity_owner;
INSERT INTO public.activities(id,host_user_id,category_slug,title,description,location,status,join_policy,max_participants,starts_at,ends_at,published_at)
 SELECT 'f5200000-0000-4000-8000-000000000001','f5100000-0000-4000-8000-000000000002',slug,'Deletion fixture','Synthetic data','Fixture area','published','automatic',5,now()+interval '1 day',now()+interval '2 days',now() FROM public.activity_categories LIMIT 1;
INSERT INTO public.activity_messages(id,activity_id,sender_id,body) VALUES
 ('f5300000-0000-4000-8000-000000000001','f5200000-0000-4000-8000-000000000001','f5100000-0000-4000-8000-000000000001','Fixture private text');
INSERT INTO public.reports(id,reporter_id,target_type,target_id,reason,details,status) VALUES
 ('f5400000-0000-4000-8000-000000000001','f5100000-0000-4000-8000-000000000002','message','f5300000-0000-4000-8000-000000000001','other','Private fixture details','submitted'),
 ('f5400000-0000-4000-8000-000000000002','f5100000-0000-4000-8000-000000000001','user','f5100000-0000-4000-8000-000000000002','other','Private fixture details','submitted');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT public.submit_verified_account_deletion('f5100000-0000-4000-8000-000000000001');
DO $$ DECLARE req uuid; BEGIN
 SELECT id INTO req FROM public.account_deletion_requests WHERE user_id='f5100000-0000-4000-8000-000000000001';
 IF EXISTS (SELECT 1 FROM public.claim_reviewed_deletion(req,'f5500000-0000-4000-8000-000000000001')) THEN RAISE EXCEPTION 'Unapproved deletion claimed'; END IF;
 IF has_column_privilege(current_user,'public.account_deletion_requests','approved_at','UPDATE') THEN RAISE EXCEPTION 'Worker can approve deletion'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','f5100000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 IF public.is_eligible_active_user() THEN RAISE EXCEPTION 'Pending user still eligible'; END IF;
 IF has_function_privilege(current_user,'public.claim_reviewed_deletion(uuid,uuid)','EXECUTE')
 OR has_function_privilege(current_user,'public.prepare_reviewed_deletion(uuid,uuid)','EXECUTE')
 OR has_function_privilege(current_user,'public.reviewed_deletion_subject(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Client can invoke deletion worker'; END IF;
END $$;
RESET ROLE;
-- Only approve this synthetic request.
UPDATE public.account_deletion_requests SET approved_at=now(),retention_policy='retain_anonymized_safety'
 WHERE user_id='f5100000-0000-4000-8000-000000000001';
SET LOCAL ROLE service_role;
DO $$ DECLARE req uuid; lease constant uuid:='f5500000-0000-4000-8000-000000000001'; BEGIN
 SELECT id INTO req FROM public.account_deletion_requests WHERE user_id='f5100000-0000-4000-8000-000000000001';
 IF NOT EXISTS (SELECT 1 FROM public.claim_reviewed_deletion(req,lease)) THEN RAISE EXCEPTION 'Approved request not claimed'; END IF;
 IF EXISTS (SELECT 1 FROM public.claim_reviewed_deletion(req,'f5500000-0000-4000-8000-000000000002')) THEN RAISE EXCEPTION 'Concurrent claim succeeded'; END IF;
 IF NOT public.prepare_reviewed_deletion(req,lease) THEN RAISE EXCEPTION 'Prepare failed'; END IF;
 IF NOT public.prepare_reviewed_deletion(req,lease) THEN RAISE EXCEPTION 'Retry failed'; END IF;
END $$;
RESET ROLE;
-- Model the Auth API hard-delete cascade without touching any real user.
DELETE FROM auth.users WHERE id='f5100000-0000-4000-8000-000000000001';
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.profiles WHERE id='f5100000-0000-4000-8000-000000000001')
    OR EXISTS (SELECT 1 FROM public.profile_private WHERE user_id='f5100000-0000-4000-8000-000000000001')
    OR EXISTS (SELECT 1 FROM public.profile_preferences WHERE user_id='f5100000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Private data retained'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id='f5100000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Unrelated account affected'; END IF;
END $$;
SET LOCAL ROLE vibin_activity_owner;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.activity_messages WHERE id='f5300000-0000-4000-8000-000000000001' AND sender_id IS NULL AND body='[Deleted account]') THEN RAISE EXCEPTION 'Message not anonymized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reports WHERE id='f5400000-0000-4000-8000-000000000001' AND target_id<>'f5300000-0000-4000-8000-000000000001' AND details='') THEN RAISE EXCEPTION 'Target report not anonymized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reports WHERE id='f5400000-0000-4000-8000-000000000002' AND reporter_id IS NULL AND details='') THEN RAISE EXCEPTION 'Reporter report not anonymized'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.account_deletion_requests WHERE cleanup_lease_id='f5500000-0000-4000-8000-000000000001' AND user_id IS NULL) THEN RAISE EXCEPTION 'Request subject not cleared'; END IF;
END $$;
ROLLBACK;
SELECT 'reviewed deletion privacy, approval, lease and cascade passed' AS result;
