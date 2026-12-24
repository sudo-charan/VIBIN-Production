BEGIN;

SELECT plan(134);

-- Users: 1 host, 2 alice, 3 bob, 4 carol, 5 still onboarding, 6 suspended.
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT ('10000000-0000-4000-8000-00000000000' || n)::uuid, 'u' || n || '@example.test', '{}'::jsonb
FROM generate_series(1, 6) AS n;

UPDATE public.profiles
SET account_status = CASE WHEN id = '10000000-0000-4000-8000-000000000006' THEN 'suspended' ELSE 'active' END,
    username = 'user' || right(id::text, 1),
    display_name = 'User ' || right(id::text, 1)
WHERE id IN ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000006');
INSERT INTO public.profile_private (user_id, age_eligible_at, age_check_method, age_policy_version)
SELECT id, now(), 'dob_self_attested', 'india_18_plus_v1'
FROM public.profiles WHERE id IN ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000006');

CREATE FUNCTION pg_temp.as_user(n integer) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    RESET ROLE;
    PERFORM set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000' || n, true);
    SET LOCAL ROLE authenticated;
END;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(2);
SELECT throws_ok('SELECT * FROM public.activities', '42501', NULL, 'authenticated cannot read activities directly');
SELECT throws_ok('SELECT * FROM public.activity_locations', '42501', NULL, 'authenticated cannot read exact venues directly');
SELECT throws_ok('SELECT * FROM public.activity_members', '42501', NULL, 'authenticated cannot read memberships directly');
SELECT is_empty('SELECT id FROM public.activity_messages', 'authenticated nonmembers see no messages through realtime RLS');
SELECT throws_ok('SELECT * FROM public.reports', '42501', NULL, 'authenticated cannot read reports');
SELECT throws_ok('SELECT * FROM public.blocks', '42501', NULL, 'authenticated cannot read blocks directly');
SELECT throws_ok('INSERT INTO public.activity_messages (id, activity_id, body) VALUES (gen_random_uuid(), gen_random_uuid(), ''x'')',
    '42501', NULL, 'authenticated cannot write messages directly');
SELECT is((SELECT count(*)::integer FROM public.activity_categories), 12, 'signed-in users read the category catalogue');
SELECT throws_ok('SELECT public.app_actor()', '42501', NULL, 'internal helpers are not callable by clients');
SELECT throws_ok('SELECT public.app_close_started_requests()', '42501', NULL, 'internal cleanup is not callable by clients');

RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok('SELECT public.list_activities()', '42501', NULL, 'anon cannot call RPCs');
SELECT throws_ok('SELECT * FROM public.activity_categories', '42501', NULL, 'anon cannot read categories');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok('SELECT public.list_activities()', 'P0001', 'NOT_ELIGIBLE', 'a signed-out request is rejected');
SELECT pg_temp.as_user(5);
SELECT throws_ok('SELECT public.list_activities()', 'P0001', 'NOT_ELIGIBLE', 'a user who has not finished onboarding is rejected');
SELECT pg_temp.as_user(6);
SELECT throws_ok('SELECT public.list_activities()', 'P0001', 'NOT_ELIGIBLE', 'a suspended user is rejected');

-- ---------------------------------------------------------------------------------------------------------
-- Creating and editing drafts
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(1);
SELECT is(
    public.create_activity('a0000000-0000-4000-8000-000000000001', '  Sunrise   hike ', 'Easy trail', 'Outdoors', 'Kadri Park',
        '12 Hill Road', 'Meet at gate 2', now() + interval '2 days', now() + interval '2 days 2 hours', 3, 'automatic', false) ->> 'status',
    'draft', 'host creates a draft');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000001') ->> 'title', 'Sunrise hike', 'title whitespace is normalized');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000001') ->> 'exactVenue', '12 Hill Road', 'host reads own draft venue');
SELECT is(public.create_activity('a0000000-0000-4000-8000-000000000001', 'Other', 'Other', 'Food', 'X Y', 'Z Z', NULL,
    now() + interval '3 days', now() + interval '4 days', 3, 'manual', false) ->> 'title', 'Sunrise hike',
    'retrying a create with the same id returns the stored draft');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'ab', 'd', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'automatic')$$,
    'P0001', 'INVALID_TITLE', 'short titles are rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'Fine title', 'd', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 0, 'automatic')$$,
    'P0001', 'INVALID_CAPACITY', 'capacity below 1 is rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'Fine title', 'd', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 501, 'automatic')$$,
    'P0001', 'INVALID_CAPACITY', 'capacity above 500 is rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'Fine title', 'd', 'Food', 'Place', 'Venue', NULL, now() + interval '2 days', now() + interval '1 day', 3, 'automatic')$$,
    'P0001', 'INVALID_SCHEDULE', 'end before start is rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'Fine title', 'd', 'Nonsense', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'automatic')$$,
    'P0001', 'INVALID_CATEGORY', 'unknown categories are rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'Fine title', 'd', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'friends')$$,
    'P0001', 'INVALID_JOIN_POLICY', 'unknown join policies are rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), E'Bad\x01title', 'd', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'automatic')$$,
    'P0001', 'INVALID_TITLE', 'control characters are rejected');
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'Past plan', 'd', 'Food', 'Place', 'Venue', NULL, now() - interval '1 day', now() + interval '1 day', 3, 'automatic', true)$$,
    'P0001', 'INVALID_SCHEDULE', 'a past activity cannot be published on creation');
SELECT is(public.update_draft('a0000000-0000-4000-8000-000000000001', '{"title":"Sunrise hike at Kadri","maxParticipants":2}') ->> 'title',
    'Sunrise hike at Kadri', 'host edits a draft');
SELECT throws_ok($$SELECT public.update_draft('a0000000-0000-4000-8000-000000000001', '{"maxParticipants":"many"}')$$,
    'P0001', 'INVALID_REQUEST', 'non-numeric capacity patches are rejected');
SELECT throws_ok($$SELECT public.update_draft('a0000000-0000-4000-8000-000000000001', '{"joinPolicy":"anyone"}')$$,
    'P0001', 'INVALID_JOIN_POLICY', 'invalid join policy patches are rejected');

SELECT pg_temp.as_user(2);
SELECT throws_ok($$SELECT public.get_activity('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_FOUND', 'others cannot read a draft');
SELECT throws_ok($$SELECT public.update_draft('a0000000-0000-4000-8000-000000000001', '{"title":"Hijack"}')$$, 'P0001', 'NOT_FOUND', 'others cannot edit a draft');
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_FOUND', 'nobody can join a draft');
SELECT throws_ok($$SELECT public.publish_activity('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_FOUND', 'others cannot publish a draft');
SELECT is(public.list_activities() -> 0, NULL, 'drafts do not appear in discovery');
SELECT throws_ok($$SELECT public.create_activity('a0000000-0000-4000-8000-000000000001', 'Steal', 'x', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'automatic')$$,
    'P0001', 'NOT_FOUND', 'another user cannot reuse a draft id');

-- ---------------------------------------------------------------------------------------------------------
-- Publishing and the exact-venue rule
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(1);
SELECT is(public.publish_activity('a0000000-0000-4000-8000-000000000001') ->> 'status', 'published', 'host publishes the draft');
SELECT throws_ok($$SELECT public.update_draft('a0000000-0000-4000-8000-000000000001', '{"title":"Changed"}')$$, 'P0001', 'NOT_A_DRAFT', 'published activities are frozen');
SELECT throws_ok($$SELECT public.delete_draft('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_A_DRAFT', 'published activities cannot be deleted as drafts');
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'HOST_CANNOT_JOIN', 'the host cannot join their own activity');

SELECT pg_temp.as_user(2);
SELECT is(jsonb_array_length(public.list_activities()), 1, 'published activity appears in discovery');
SELECT ok(NOT (public.list_activities() -> 0) ? 'exactVenue', 'discovery never carries the exact venue');
SELECT ok(NOT (public.list_activities() -> 0) ? 'instructions', 'discovery never carries arrival instructions');
SELECT ok(NOT public.get_activity('a0000000-0000-4000-8000-000000000001') ? 'exactVenue', 'a non-member cannot read the venue');
SELECT is(public.request_join('a0000000-0000-4000-8000-000000000001') ->> 'status', 'approved', 'automatic activities approve immediately');
SELECT is(public.request_join('a0000000-0000-4000-8000-000000000001') ->> 'status', 'approved', 'joining twice is harmless');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000001') ->> 'exactVenue', '12 Hill Road', 'approved members read the venue');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000001') ->> 'participantCount', '1', 'participant count counts approved members');

SELECT pg_temp.as_user(3);
SELECT is(public.request_join('a0000000-0000-4000-8000-000000000001') ->> 'status', 'approved', 'second member takes the last seat');
SELECT pg_temp.as_user(4);
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'ACTIVITY_FULL', 'a full activity rejects new members');

SELECT pg_temp.as_user(2);
SELECT is(public.leave_activity('a0000000-0000-4000-8000-000000000001') ->> 'status', 'left', 'a member can leave');
SELECT ok(NOT public.get_activity('a0000000-0000-4000-8000-000000000001') ? 'exactVenue', 'leaving revokes the venue immediately');
SELECT throws_ok($$SELECT public.leave_activity('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_A_MEMBER', 'leaving twice is rejected');
SELECT pg_temp.as_user(4);
SELECT is(public.request_join('a0000000-0000-4000-8000-000000000001') ->> 'status', 'approved', 'the freed seat can be taken');
SELECT pg_temp.as_user(2);
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'ACTIVITY_FULL', 'rejoining a full activity fails');

SELECT pg_temp.as_user(1);
SELECT throws_ok($$SELECT public.set_activity_capacity('a0000000-0000-4000-8000-000000000001', 1)$$, 'P0001', 'CAPACITY_BELOW_APPROVED', 'capacity cannot drop below approved members');
SELECT is(public.set_activity_capacity('a0000000-0000-4000-8000-000000000001', 3) ->> 'maxParticipants', '3', 'host raises capacity');
SELECT throws_ok($$SELECT public.set_activity_capacity('a0000000-0000-4000-8000-000000000001', 501)$$, 'P0001', 'INVALID_CAPACITY', 'capacity above 500 is rejected');
SELECT throws_ok($$SELECT public.reschedule_activity('a0000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '1 day')$$, 'P0001', 'INVALID_SCHEDULE', 'rescheduling into the past is rejected');
SELECT is((public.reschedule_activity('a0000000-0000-4000-8000-000000000001', now() + interval '5 days', now() + interval '5 days 2 hours') ->> 'startsAt')::timestamptz > now() + interval '4 days',
    true, 'host reschedules a future activity');
SELECT pg_temp.as_user(2);
SELECT throws_ok($$SELECT public.set_activity_capacity('a0000000-0000-4000-8000-000000000001', 9)$$, 'P0001', 'NOT_FOUND', 'only the host changes capacity');
SELECT throws_ok($$SELECT public.cancel_activity('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_FOUND', 'only the host cancels');

-- ---------------------------------------------------------------------------------------------------------
-- Rosters and people projection
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(3);
SELECT is((SELECT count(*)::integer FROM jsonb_array_elements(public.list_memberships()) AS m WHERE m ->> 'status' = 'approved'), 2,
    'an approved member sees the approved roster');
SELECT is(public.get_activity_person('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004') ->> 'username', 'user4',
    'members can see fellow members');
SELECT ok(NOT public.get_activity_person('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004') ? 'bio',
    'the people projection exposes no extra profile fields');
SELECT pg_temp.as_user(2);
SELECT throws_ok($$SELECT public.get_activity_person('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004')$$,
    'P0001', 'NOT_FOUND', 'someone who left cannot look people up');

-- ---------------------------------------------------------------------------------------------------------
-- Manual approval
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(1);
SELECT is(public.create_activity('a0000000-0000-4000-8000-000000000002', 'Board game night', 'Bring a game', 'Gaming', 'Mangaluru', 'Cafe Lane',
    NULL, now() + interval '3 days', now() + interval '3 days 3 hours', 1, 'manual', true) ->> 'status', 'published', 'host publishes a manual activity directly');
SELECT pg_temp.as_user(2);
SELECT is(public.request_join('a0000000-0000-4000-8000-000000000002') ->> 'status', 'pending', 'manual activities create pending requests');
SELECT ok(NOT public.get_activity('a0000000-0000-4000-8000-000000000002') ? 'exactVenue', 'a pending request cannot read the venue');
SELECT pg_temp.as_user(3);
SELECT is(public.request_join('a0000000-0000-4000-8000-000000000002') ->> 'status', 'pending', 'pending requests do not reserve seats');
SELECT is((SELECT count(*)::integer FROM jsonb_array_elements(public.list_memberships()) AS m WHERE m ->> 'activityId' = 'a0000000-0000-4000-8000-000000000002'), 1,
    'applicants see only their own request');
RESET ROLE;
SELECT set_config('t.m22', (SELECT id::text FROM public.activity_members WHERE activity_id = 'a0000000-0000-4000-8000-000000000002' AND user_id = '10000000-0000-4000-8000-000000000002'), true);
SELECT set_config('t.m23', (SELECT id::text FROM public.activity_members WHERE activity_id = 'a0000000-0000-4000-8000-000000000002' AND user_id = '10000000-0000-4000-8000-000000000003'), true);
SELECT pg_temp.as_user(1);
SELECT is((SELECT count(*)::integer FROM jsonb_array_elements(public.list_memberships()) AS m WHERE m ->> 'activityId' = 'a0000000-0000-4000-8000-000000000002'), 2,
    'the host sees every request');
SELECT throws_ok($$SELECT public.review_request(current_setting('t.m22')::uuid, NULL)$$,
    'P0001', 'INVALID_REQUEST', 'a review needs a decision');
SELECT is(public.review_request(current_setting('t.m22')::uuid, true) ->> 'status',
    'approved', 'host approves a request');
SELECT throws_ok($$SELECT public.review_request(current_setting('t.m23')::uuid, true)$$,
    'P0001', 'ACTIVITY_FULL', 'approval rechecks capacity');
SELECT is(public.review_request(current_setting('t.m23')::uuid, false) ->> 'rejectionReason',
    'host_rejected', 'host rejects a request');
SELECT throws_ok($$SELECT public.review_request(current_setting('t.m23')::uuid, true)$$,
    'P0001', 'NOT_PENDING', 'a decided request cannot be decided again');
SELECT pg_temp.as_user(3);
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000002')$$, 'P0001', 'REQUEST_REJECTED', 'a rejected member cannot retry on their own');
SELECT throws_ok($$SELECT public.review_request(current_setting('t.m23')::uuid, true)$$,
    'P0001', 'NOT_FOUND', 'applicants cannot approve themselves');
SELECT pg_temp.as_user(1);
SELECT throws_ok($$SELECT public.reopen_request(current_setting('t.m23')::uuid)$$,
    'P0001', 'ACTIVITY_FULL', 'a request cannot be reopened while full');
SELECT is(public.set_activity_capacity('a0000000-0000-4000-8000-000000000002', 2) ->> 'maxParticipants', '2', 'host adds a seat');
SELECT is(public.reopen_request(current_setting('t.m23')::uuid) ->> 'status',
    'pending', 'host reopens a rejected request');

-- A pending request closes by itself once the activity starts.
RESET ROLE;
UPDATE public.activities SET starts_at = now() - interval '1 hour', ends_at = now() - interval '10 minutes'
WHERE id = 'a0000000-0000-4000-8000-000000000002';
SELECT pg_temp.as_user(3);
SELECT is((SELECT m ->> 'rejectionReason' FROM jsonb_array_elements(public.list_memberships()) AS m WHERE m ->> 'activityId' = 'a0000000-0000-4000-8000-000000000002'),
    'activity_started', 'pending requests are rejected when the activity starts');
SELECT pg_temp.as_user(1);
SELECT throws_ok($$SELECT public.cancel_activity('a0000000-0000-4000-8000-000000000002')$$, 'P0001', 'CANNOT_CANCEL', 'a started activity cannot be cancelled');
SELECT is(public.complete_activity('a0000000-0000-4000-8000-000000000002') ->> 'status', 'completed', 'host completes an ended activity');
SELECT pg_temp.as_user(4);
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000002')$$, 'P0001', 'NOT_ACCEPTING', 'completed activities do not accept members');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000002') ->> 'status', 'completed', 'completed activities stay readable by id');
SELECT pg_temp.as_user(2);
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000002') ->> 'exactVenue', NULL, 'members lose the venue once completed');

-- ---------------------------------------------------------------------------------------------------------
-- Group chat
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(4);
SELECT is(public.send_message('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', E'  Hello\r\nteam ') ->> 'text', E'Hello\nteam', 'members send messages');
SELECT is(public.send_message('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Hello again') ->> 'text', E'Hello\nteam',
    'a retried message id returns the original');
SELECT pg_temp.as_user(3);
SELECT throws_ok($$SELECT public.send_message('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Take over')$$, 'P0001', 'CONFLICT', 'a message id cannot be taken over');
SELECT throws_ok($$SELECT public.send_message(gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', '   ')$$, 'P0001', 'INVALID_MESSAGE', 'blank messages are rejected');
SELECT throws_ok($$SELECT public.send_message(gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', repeat('a', 1001))$$, 'P0001', 'INVALID_MESSAGE', 'long messages are rejected');
SELECT is(jsonb_array_length(public.get_chat_messages('a0000000-0000-4000-8000-000000000001')), 1, 'members read the chat');
SELECT is((public.list_chats() -> 0 ->> 'unread')::integer, 1, 'unread counts other people''s messages');
SELECT public.mark_chat_read('a0000000-0000-4000-8000-000000000001');
SELECT is((public.list_chats() -> 0 ->> 'unread')::integer, 0, 'marking read clears the unread count');
SELECT is((public.list_chats() -> 0 ->> 'status'), 'open', 'a published activity has an open chat');

SELECT pg_temp.as_user(2);
SELECT throws_ok($$SELECT public.get_chat_messages('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_FOUND', 'someone who left cannot read the chat');
SELECT throws_ok($$SELECT public.send_message(gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'hi')$$, 'P0001', 'NOT_FOUND', 'someone who left cannot send');
SELECT is(jsonb_array_length(public.list_chats()), 1, 'the completed activity chat stays visible to its members');
SELECT is((public.list_chats() -> 0 ->> 'status'), 'read_only', 'a completed activity chat is read-only');
SELECT throws_ok($$SELECT public.send_message(gen_random_uuid(), 'a0000000-0000-4000-8000-000000000002', 'hi')$$, 'P0001', 'CHAT_CLOSED', 'a completed chat rejects new messages');

SELECT pg_temp.as_user(1);
SELECT is(public.send_message('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Welcome!') ->> 'mine', 'true', 'the host sends messages');

-- Rate limit: 20 messages per minute per sender.
RESET ROLE;
INSERT INTO public.activity_messages (id, activity_id, sender_id, body)
SELECT gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'spam ' || n FROM generate_series(1, 19) AS n;
SELECT pg_temp.as_user(4);
SELECT throws_ok($$SELECT public.send_message(gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'one too many')$$, 'P0001', 'RATE_LIMITED', 'message sending is rate limited');

-- ---------------------------------------------------------------------------------------------------------
-- Safety
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(4);
SELECT throws_ok($$SELECT public.block_user('10000000-0000-4000-8000-000000000004')$$, 'P0001', 'INVALID_REQUEST', 'users cannot block themselves');
SELECT throws_ok($$SELECT public.block_user(gen_random_uuid())$$, 'P0001', 'INVALID_REQUEST', 'unknown users cannot be blocked');
SELECT is(public.block_user('10000000-0000-4000-8000-000000000003') ->> 'blocked', 'true', 'a user can block another user');
SELECT is(jsonb_array_length(public.list_blocked_users()), 1, 'blocked users are listed');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000001') ->> 'exactVenue', '12 Hill Road', 'blocking does not remove a shared activity');
SELECT is(jsonb_array_length(public.get_chat_messages('a0000000-0000-4000-8000-000000000001', 5)), 5, 'blocking does not hide shared chat messages and limits are honored');
SELECT is(public.unblock_user('10000000-0000-4000-8000-000000000003') ->> 'blocked', 'false', 'a user can unblock');
SELECT is(jsonb_array_length(public.list_blocked_users()), 0, 'the block list is empty after unblocking');

SELECT throws_ok($$SELECT public.submit_report('activity', 'a0000000-0000-4000-8000-000000000001', 'Spam!', '')$$, 'P0001', 'INVALID_REASON', 'unknown reasons are rejected');
SELECT throws_ok($$SELECT public.submit_report('group', 'a0000000-0000-4000-8000-000000000001', 'spam', '')$$, 'P0001', 'INVALID_REQUEST', 'unknown target types are rejected');
SELECT throws_ok($$SELECT public.submit_report('user', '10000000-0000-4000-8000-000000000004', 'spam', '')$$, 'P0001', 'NOT_FOUND', 'users cannot report themselves');
SELECT throws_ok($$SELECT public.submit_report('activity', gen_random_uuid(), 'spam', '')$$, 'P0001', 'NOT_FOUND', 'reports need a real target');
SELECT throws_ok($$SELECT public.submit_report('activity', 'a0000000-0000-4000-8000-000000000001', 'spam', repeat('a', 1001))$$, 'P0001', 'INVALID_DETAILS', 'report details are bounded');
SELECT is(public.submit_report('activity', 'a0000000-0000-4000-8000-000000000001', 'spam', 'looks fake') ->> 'status', 'submitted', 'a user reports an activity');
SELECT is((SELECT count(*)::integer FROM jsonb_build_array(public.submit_report('activity', 'a0000000-0000-4000-8000-000000000001', 'harassment', 'again'))), 1, 'a duplicate open report is accepted');
RESET ROLE;
SELECT is((SELECT count(*)::integer FROM public.reports WHERE target_id = 'a0000000-0000-4000-8000-000000000001'), 1, 'a duplicate open report does not create a second row');
SELECT pg_temp.as_user(4);
SELECT is(public.submit_report('message', 'b0000000-0000-4000-8000-000000000002', 'harassment', '') ->> 'targetType', 'message', 'a user reports a chat message they can read');
SELECT pg_temp.as_user(2);
SELECT throws_ok($$SELECT public.submit_report('message', 'b0000000-0000-4000-8000-000000000002', 'spam', '')$$, 'P0001', 'NOT_FOUND', 'messages from chats the reporter cannot read cannot be reported');

-- ---------------------------------------------------------------------------------------------------------
-- Cancellation
-- ---------------------------------------------------------------------------------------------------------
SELECT pg_temp.as_user(1);
SELECT is(public.cancel_activity('a0000000-0000-4000-8000-000000000001') ->> 'status', 'cancelled', 'host cancels a future activity');
SELECT is(public.get_activity('a0000000-0000-4000-8000-000000000001') ->> 'exactVenue', '12 Hill Road', 'the host keeps the venue after cancelling');
SELECT pg_temp.as_user(3);
SELECT ok(NOT public.get_activity('a0000000-0000-4000-8000-000000000001') ? 'exactVenue', 'members lose the venue on cancellation');
SELECT is((public.list_chats() -> 0 ->> 'status'), 'closed', 'a cancelled activity chat is closed');
SELECT is(jsonb_array_length(public.get_chat_messages('a0000000-0000-4000-8000-000000000001')) > 0, true, 'members of a cancelled activity can still read its chat');
SELECT throws_ok($$SELECT public.send_message(gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'hello?')$$, 'P0001', 'CHAT_CLOSED', 'a cancelled chat rejects messages');
SELECT throws_ok($$SELECT public.request_join('a0000000-0000-4000-8000-000000000001')$$, 'P0001', 'NOT_ACCEPTING', 'cancelled activities do not accept members');

SELECT pg_temp.as_user(1);
SELECT is(public.create_activity('a0000000-0000-4000-8000-000000000003', 'Draft to delete', 'x', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'automatic') ->> 'status', 'draft', 'host creates another draft');
SELECT is(public.delete_draft('a0000000-0000-4000-8000-000000000003') ->> 'deleted', 'true', 'host deletes a draft');
SELECT throws_ok($$SELECT public.get_activity('a0000000-0000-4000-8000-000000000003')$$, 'P0001', 'NOT_FOUND', 'a deleted draft is gone');
RESET ROLE;
SELECT is((SELECT count(*)::integer FROM public.activity_locations WHERE activity_id = 'a0000000-0000-4000-8000-000000000003'), 0, 'deleting a draft removes its exact venue');
SELECT pg_temp.as_user(1);

-- Creation rate limit: 10 per hour.
RESET ROLE;
INSERT INTO public.activities (id, host_user_id, category_slug, title, description, location, max_participants, starts_at, ends_at)
SELECT gen_random_uuid(), '10000000-0000-4000-8000-000000000001', 'food', 'Bulk draft ' || n, 'x', 'Place', 3, now() + interval '1 day', now() + interval '2 days'
FROM generate_series(1, 10) AS n;
SELECT pg_temp.as_user(1);
SELECT throws_ok($$SELECT public.create_activity(gen_random_uuid(), 'One too many', 'x', 'Food', 'Place', 'Venue', NULL, now() + interval '1 day', now() + interval '2 days', 3, 'automatic')$$,
    'P0001', 'RATE_LIMITED', 'activity creation is rate limited');

SELECT * FROM finish();
ROLLBACK;

