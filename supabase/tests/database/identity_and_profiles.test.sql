BEGIN;

-- Exact PostgreSQL patch-version verification is a separate deployment check.
SELECT plan(92);

SELECT ok(
    current_setting('server_version_num')::integer >= 170000
        AND current_setting('server_version_num')::integer < 180000,
    'tests run against PostgreSQL 17'
);

SELECT ok(
    NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_namespace AS n
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
        ) AS acl
        WHERE n.oid = 'public'::regnamespace
          AND acl.grantee = 0
          AND acl.privilege_type = 'CREATE'
    ),
    'PUBLIC has no CREATE privilege on schema public'
);
SELECT ok(
    NOT pg_catalog.has_schema_privilege('anon', 'public', 'CREATE'),
    'anon has no effective CREATE privilege on schema public'
);
SELECT ok(
    NOT pg_catalog.has_schema_privilege('authenticated', 'public', 'CREATE'),
    'authenticated has no effective CREATE privilege on schema public'
);
SELECT ok(
    NOT pg_catalog.has_schema_privilege('service_role', 'public', 'CREATE'),
    'service_role has no effective CREATE privilege on schema public'
);
SELECT ok(
    NOT pg_catalog.has_schema_privilege('authenticator', 'public', 'CREATE'),
    'authenticator has no effective CREATE privilege on schema public'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_roles AS r
        WHERE r.rolname IN (
            'vibin_auth_owner',
            'vibin_onboarding_owner',
            'vibin_policy_owner',
            'vibin_profile_owner'
        )
          AND pg_catalog.has_schema_privilege(r.oid, 'public', 'CREATE')
    ),
    0,
    'function-owner roles do not retain CREATE on schema public'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_roles AS r
        WHERE r.rolname IN (
            'vibin_auth_owner',
            'vibin_onboarding_owner',
            'vibin_policy_owner',
            'vibin_profile_owner'
        )
        AND NOT r.rolsuper
        AND NOT r.rolcreatedb
        AND NOT r.rolcreaterole
        AND NOT r.rolreplication
          AND NOT r.rolcanlogin
          AND NOT r.rolinherit
          AND NOT r.rolbypassrls
    ),
    4,
    'all function-owner roles are NOLOGIN, NOINHERIT, and NOBYPASSRLS'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_auth_members AS m
        JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = m.roleid
        JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = m.member
        JOIN pg_catalog.pg_roles AS grantor_role ON grantor_role.oid = m.grantor
        WHERE (
            granted_role.rolname IN (
                'vibin_auth_owner',
                'vibin_onboarding_owner',
                'vibin_policy_owner',
                'vibin_profile_owner'
            )
            OR member_role.rolname IN (
                'vibin_auth_owner',
                'vibin_onboarding_owner',
                'vibin_policy_owner',
                'vibin_profile_owner'
            )
        )
          AND NOT (
              member_role.rolname = 'postgres'
              AND granted_role.rolname IN (
                  'vibin_auth_owner',
                  'vibin_onboarding_owner',
                  'vibin_policy_owner',
                  'vibin_profile_owner'
              )
              AND grantor_role.oid = 10::oid
              AND grantor_role.rolsuper
              AND m.admin_option
              AND NOT m.set_option
              AND NOT m.inherit_option
          )
    ),
    0,
    'only unavoidable bootstrap ADMIN-only memberships for postgres remain'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_auth_members AS m
        JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = m.roleid
        JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = m.member
        JOIN pg_catalog.pg_roles AS grantor_role ON grantor_role.oid = m.grantor
        WHERE granted_role.rolname IN (
            'vibin_auth_owner',
            'vibin_onboarding_owner',
            'vibin_policy_owner',
            'vibin_profile_owner'
        )
          AND member_role.rolname = 'postgres'
          AND grantor_role.rolname = 'postgres'
    ),
    0,
    'temporary postgres-granted function-owner memberships are removed'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_roles AS untrusted
        CROSS JOIN pg_catalog.pg_roles AS owner_role
        WHERE untrusted.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
          AND owner_role.rolname IN (
              'vibin_auth_owner',
              'vibin_onboarding_owner',
              'vibin_policy_owner',
              'vibin_profile_owner'
          )
          AND pg_catalog.pg_has_role(untrusted.oid, owner_role.oid, 'SET')
    ),
    0,
    'untrusted roles cannot SET ROLE to function owners'
);
SELECT ok(
    NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = p.proowner
        WHERE p.oid IN (
            'public.bootstrap_profile()'::regprocedure,
            'public.canonicalize_profile_username()'::regprocedure,
            'public.is_eligible_active_user()'::regprocedure,
            'public.complete_onboarding(date,text,text)'::regprocedure,
            'public.assert_profile_private_dob_cleared()'::regprocedure
        )
          AND (
              NOT p.prosecdef
              OR owner_role.rolname <> CASE p.proname
                  WHEN 'bootstrap_profile' THEN 'vibin_auth_owner'
                  WHEN 'is_eligible_active_user' THEN 'vibin_policy_owner'
                  WHEN 'complete_onboarding' THEN 'vibin_onboarding_owner'
                  WHEN 'assert_profile_private_dob_cleared' THEN 'vibin_onboarding_owner'
                  ELSE 'vibin_profile_owner'
              END
          )
    ),
    'SECURITY DEFINER functions have their dedicated owners'
);
SELECT ok(
    NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        WHERE p.prosecdef
          AND p.oid IN (
              'public.canonicalize_profile_username()'::regprocedure,
              'public.bootstrap_profile()'::regprocedure,
              'public.is_eligible_active_user()'::regprocedure,
              'public.complete_onboarding(date,text,text)'::regprocedure,
              'public.assert_profile_private_dob_cleared()'::regprocedure
          )
          AND NOT EXISTS (
              SELECT 1
              FROM unnest(p.proconfig) AS setting
              WHERE setting LIKE 'search_path=pg_catalog%'
          )
    ),
    'all public SECURITY DEFINER functions use a fixed pg_catalog-first search_path'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_proc AS p
        WHERE p.oid IN (
            'public.normalize_username(text)'::regprocedure,
            'public.canonicalize_profile_username()'::regprocedure,
            'public.set_updated_at()'::regprocedure,
            'public.bootstrap_profile()'::regprocedure,
            'public.is_eligible_active_user()'::regprocedure,
            'public.complete_onboarding(date,text,text)'::regprocedure,
            'public.assert_profile_private_dob_cleared()'::regprocedure
        )
          AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ),
    2,
    'authenticated can execute only complete_onboarding and the eligibility helper'
);
SELECT ok(
    NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
        ) AS acl
        WHERE p.oid IN (
            'public.normalize_username(text)'::regprocedure,
            'public.canonicalize_profile_username()'::regprocedure,
            'public.set_updated_at()'::regprocedure,
            'public.bootstrap_profile()'::regprocedure,
            'public.is_eligible_active_user()'::regprocedure,
            'public.complete_onboarding(date,text,text)'::regprocedure,
            'public.assert_profile_private_dob_cleared()'::regprocedure
        )
          AND acl.grantee = 0
          AND acl.privilege_type = 'EXECUTE'
    ),
    'PUBLIC has no EXECUTE privilege on identity functions'
);
SELECT is(
    (
        SELECT count(*)::integer
        FROM pg_catalog.pg_proc AS p
        WHERE p.oid IN (
            'public.normalize_username(text)'::regprocedure,
            'public.canonicalize_profile_username()'::regprocedure,
            'public.set_updated_at()'::regprocedure,
            'public.bootstrap_profile()'::regprocedure,
            'public.is_eligible_active_user()'::regprocedure,
            'public.complete_onboarding(date,text,text)'::regprocedure,
            'public.assert_profile_private_dob_cleared()'::regprocedure
        )
          AND (
              pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
              OR pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
          )
    ),
    0,
    'anon and service_role cannot execute identity functions'
);

SELECT ok(
    NOT has_function_privilege('authenticated', 'public.normalize_username(text)', 'EXECUTE'),
    'authenticated cannot call the internal username normalizer'
);
SELECT ok(
    NOT has_function_privilege('anon', 'public.complete_onboarding(date,text,text)', 'EXECUTE'),
    'anonymous users cannot call complete_onboarding'
);
SELECT ok(
    NOT has_function_privilege('authenticated', 'public.bootstrap_profile()', 'EXECUTE'),
    'authenticated users cannot call the Auth bootstrap trigger function'
);
SELECT ok(
    NOT has_table_privilege('authenticated', 'public.profile_private', 'SELECT'),
    'authenticated users have no direct profile_private read privilege'
);
SELECT ok(
    NOT has_table_privilege('authenticated', 'public.profile_private', 'INSERT'),
    'authenticated users have no direct profile_private insert privilege'
);
SELECT ok(
    has_function_privilege('authenticated', 'public.complete_onboarding(date,text,text)', 'EXECUTE'),
    'authenticated users can invoke only their onboarding RPC'
);

INSERT INTO auth.users (
    id,
    email,
    raw_user_meta_data
)
VALUES
    (
        '10000000-0000-4000-8000-000000000001',
        'identity-test-one@example.invalid',
        '{"username":"forged","age_eligible":true,"date_of_birth":"1990-01-01"}'::jsonb
    ),
    (
        '10000000-0000-4000-8000-000000000002',
        'identity-test-two@example.invalid',
        '{}'::jsonb
    ),
    (
        '10000000-0000-4000-8000-000000000003',
        'identity-test-three@example.invalid',
        '{}'::jsonb
    );

INSERT INTO public.interests (id, slug, name, active)
VALUES
    ('20000000-0000-4000-8000-000000000001', 'hiking', 'Hiking', true),
    ('20000000-0000-4000-8000-000000000002', 'internal_test', 'Internal test', false);

SELECT is(
    (SELECT p.account_status FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000001'),
    'onboarding',
    'Auth bootstrap creates an onboarding profile'
);
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000001'),
    NULL::text,
    'Auth bootstrap ignores username and eligibility metadata'
);
SELECT is_empty(
    $$ SELECT 1 FROM public.profile_private WHERE user_id = '10000000-0000-4000-8000-000000000001' $$,
    'Auth bootstrap does not create private eligibility data'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

SELECT is_empty(
    $$ SELECT id FROM public.profiles WHERE id = '10000000-0000-4000-8000-000000000001' $$,
    'onboarding users cannot read protected profile rows'
);

SELECT is(
    (
        public.complete_onboarding(
            date_of_birth => (timezone('Asia/Kolkata', now())::date - INTERVAL '18 years')::date,
            username => '  AlIce  ',
            display_name => 'Alice'
        ) ->> 'username'
    ),
    'alice',
    'complete_onboarding accepts an exactly 18-year-old user and canonicalizes the username'
);
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = auth.uid()),
    'alice',
    'the eligible user can read their public profile'
);
UPDATE public.profiles
SET username = '  ALICE  '
WHERE id = auth.uid();
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = auth.uid()),
    'alice',
    'direct username updates are canonicalized in the database'
);
UPDATE public.profiles
SET username = chr(32) || chr(9) || chr(10) || chr(13) || chr(12) || chr(11)
    || 'MiXeD_42'
    || chr(32) || chr(9) || chr(10) || chr(13) || chr(12) || chr(11)
WHERE id = auth.uid();
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = auth.uid()),
    'mixed_42',
    'trims the exact ASCII edge-whitespace set and lowercases ASCII'
);
UPDATE public.profiles SET username = 'abc' WHERE id = auth.uid();
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = auth.uid()),
    'abc',
    'accepts the minimum username length'
);
UPDATE public.profiles SET username = repeat('a', 20) WHERE id = auth.uid();
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = auth.uid()),
    repeat('a', 20),
    'accepts the maximum username length'
);
UPDATE public.profiles SET username = 'alice' WHERE id = auth.uid();
SELECT throws_ok(
    $$ UPDATE public.profiles SET username = 'ab' WHERE id = auth.uid() $$,
    '22023',
    'INVALID_USERNAME',
    'rejects usernames shorter than three characters'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET username = repeat('a', 21) WHERE id = auth.uid() $$,
    '22023',
    'INVALID_USERNAME',
    'rejects usernames longer than twenty characters'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET username = 'bad-name' WHERE id = auth.uid() $$,
    '22023',
    'INVALID_USERNAME',
    'rejects punctuation'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET username = 'bad' || chr(9) || 'name' WHERE id = auth.uid() $$,
    '22023',
    'INVALID_USERNAME',
    'rejects interior ASCII whitespace'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET username = 'name' || chr(160) WHERE id = auth.uid() $$,
    '22023',
    'INVALID_USERNAME',
    'rejects non-ASCII whitespace'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET display_name = '' WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'empty display names are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET display_name = '   ' WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'space-only display names are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET display_name = E'\t\t' WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'tab-only display names are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET display_name = E'\n\n' WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'newline-only display names are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET display_name = repeat('x', 81) WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'oversized display names are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET display_name = NULL WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'active profiles require a display name'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET bio = repeat('x', 501) WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'oversized bios are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET city = repeat('x', 101) WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'oversized city values are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET region = repeat('x', 101) WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'oversized region values are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET avatar_path = repeat('x', 1025) WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'oversized avatar paths are rejected'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET country_code = 'IND' WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'country codes must use two uppercase ASCII letters'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET country_code = 'in' WHERE id = auth.uid() $$,
    '23514',
    NULL,
    'lowercase country codes are rejected'
);
UPDATE public.profiles SET country_code = 'IN' WHERE id = auth.uid();
SELECT is(
    (SELECT p.country_code FROM public.profiles AS p WHERE p.id = auth.uid()),
    'IN',
    'two uppercase ASCII letters are accepted without ISO membership validation'
);
SELECT is(
    (SELECT count(*)::integer FROM public.interests),
    1,
    'eligible users can see active interests only'
);
INSERT INTO public.profile_interests (profile_id, interest_id)
VALUES (auth.uid(), '20000000-0000-4000-8000-000000000001');
SELECT is(
    (SELECT count(*)::integer FROM public.profile_interests),
    1,
    'eligible users can create and read their own interest links'
);
SELECT throws_ok(
    $$ INSERT INTO public.profile_interests (profile_id, interest_id)
       VALUES ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001') $$,
    '42501',
    NULL,
    'users cannot create interest links for another profile'
);
SELECT throws_ok(
    $$ INSERT INTO public.profile_interests (profile_id, interest_id)
       VALUES (auth.uid(), '20000000-0000-4000-8000-000000000001') $$,
    '23505',
    NULL,
    'duplicate interest selections are rejected'
);
SELECT throws_ok(
    $$ SELECT * FROM public.profile_private WHERE user_id = auth.uid() $$,
    '42501',
    NULL,
    'authenticated users cannot directly read private profile data'
);
SELECT throws_ok(
    $$ INSERT INTO public.profile_private (user_id, date_of_birth)
       VALUES (auth.uid(), DATE '1990-01-01') $$,
    '42501',
    NULL,
    'authenticated users cannot insert private profile data'
);
SELECT throws_ok(
    $$ UPDATE public.profile_private SET age_eligible_at = now() WHERE user_id = auth.uid() $$,
    '42501',
    NULL,
    'authenticated users cannot update private profile data'
);
SELECT throws_ok(
    $$ DELETE FROM public.profile_private WHERE user_id = auth.uid() $$,
    '42501',
    NULL,
    'authenticated users cannot delete private profile data'
);

SELECT is(
    public.complete_onboarding(NULL, 'not a valid username', 'Ignored retry') ->> 'account_status',
    'active',
    'successful onboarding retries return the existing active state'
);

SELECT throws_ok(
    $$ UPDATE public.profiles SET account_status = 'active' WHERE id = auth.uid() $$,
    '42501',
    NULL,
    'clients cannot update account_status directly'
);
SELECT throws_ok(
    $$ UPDATE public.profiles SET id = '10000000-0000-4000-8000-000000000002' WHERE id = auth.uid() $$,
    '42501',
    NULL,
    'clients cannot update profile identity directly'
);
RESET ROLE;

SELECT is(
    (SELECT p.account_status FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000001'),
    'active',
    'successful onboarding leaves the profile active'
);
SELECT is(
    (SELECT pp.date_of_birth FROM public.profile_private AS pp WHERE pp.user_id = '10000000-0000-4000-8000-000000000001'),
    NULL::date,
    'DOB is not retained after successful onboarding'
);
SELECT ok(
    (SELECT pp.age_eligible_at IS NOT NULL FROM public.profile_private AS pp WHERE pp.user_id = '10000000-0000-4000-8000-000000000001'),
    'successful onboarding records server-established eligibility'
);
SET CONSTRAINTS profile_private_dob_cleared_at_commit IMMEDIATE;
SET CONSTRAINTS profile_private_dob_cleared_at_commit DEFERRED;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT throws_ok(
    $$ SELECT * FROM public.complete_onboarding((timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date, 'ALICE', 'Duplicate') $$,
    '23505',
    'USERNAME_TAKEN',
    'canonical username collisions are rejected'
);
SELECT is_empty(
    $$ SELECT id FROM public.profiles WHERE id = auth.uid() $$,
    'a profile remains hidden after a failed username collision'
);

RESET ROLE;
SELECT is(
    (SELECT p.account_status FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000002'),
    'onboarding',
    'a username collision leaves the second profile in onboarding'
);
SELECT is_empty(
    $$ SELECT 1 FROM public.profile_private WHERE user_id = '10000000-0000-4000-8000-000000000002' $$,
    'a username collision creates no private eligibility row'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT is(
    public.complete_onboarding(DATE '2008-02-29', 'bob', 'Bob') ->> 'username',
    'bob',
    'a leap-day DOB can complete onboarding when the user is over eighteen'
);
SET CONSTRAINTS profile_private_dob_cleared_at_commit IMMEDIATE;
SET CONSTRAINTS profile_private_dob_cleared_at_commit DEFERRED;
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000001'),
    NULL,
    'an eligible user cannot enumerate another account profile directly'
);
RESET ROLE;
SELECT is(
    (SELECT p.account_status FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000002'),
    'active',
    'the second user profile becomes active only after successful onboarding'
);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT is(
    (SELECT p.username FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000002'),
    NULL,
    'direct profile isolation works in both directions'
);
RESET ROLE;

UPDATE public.profiles
SET account_status = 'suspended'
WHERE id = '10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT is_empty(
    $$ SELECT 'profile' FROM public.profiles WHERE id = auth.uid()
       UNION ALL SELECT 'interest' FROM public.interests
       UNION ALL SELECT 'profile_interest' FROM public.profile_interests $$,
    'suspended accounts cannot access protected profile or interest data'
);
WITH changed AS (
    UPDATE public.profiles
    SET bio = 'blocked'
    WHERE id = auth.uid()
    RETURNING id
)
SELECT is(
    (SELECT count(*)::integer FROM changed),
    0,
    'suspended accounts cannot update their profile'
);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(DATE '1990-01-01', 'alice', 'Alice') $$,
    'P0001',
    'ACCOUNT_NOT_ELIGIBLE',
    'suspended accounts cannot use onboarding to reactivate'
);
RESET ROLE;

UPDATE public.profiles
SET account_status = 'deletion_pending'
WHERE id = '10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT is_empty(
    $$ SELECT 'profile' FROM public.profiles WHERE id = auth.uid()
       UNION ALL SELECT 'interest' FROM public.interests
       UNION ALL SELECT 'profile_interest' FROM public.profile_interests $$,
    'deletion_pending accounts cannot access protected profile or interest data'
);
WITH changed AS (
    UPDATE public.profiles
    SET bio = 'blocked'
    WHERE id = auth.uid()
    RETURNING id
)
SELECT is(
    (SELECT count(*)::integer FROM changed),
    0,
    'deletion_pending accounts cannot update their profile'
);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(DATE '1990-01-01', 'alice', 'Alice') $$,
    'P0001',
    'ACCOUNT_NOT_ELIGIBLE',
    'deletion_pending accounts cannot use onboarding to reactivate'
);
RESET ROLE;

SELECT is(
    DATE '2008-02-29' > (DATE '2026-02-28' - INTERVAL '18 years')::date,
    true,
    'a leap-day DOB remains under eighteen through February 28'
);
SELECT is(
    DATE '2008-02-29' <= (DATE '2026-03-01' - INTERVAL '18 years')::date,
    true,
    'a leap-day DOB reaches eighteen on March 1'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date,
        'missing_name',
        NULL
    ) $$,
    '22023',
    'INVALID_DISPLAY_NAME',
    'a display name is required during onboarding'
);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date,
        'long_name',
        repeat('x', 81)
    ) $$,
    '22023',
    'INVALID_DISPLAY_NAME',
    'an oversized onboarding display name is rejected'
);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date,
        'space_name',
        '   '
    ) $$,
    '22023',
    'INVALID_DISPLAY_NAME',
    'complete_onboarding rejects a space-only display name'
);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date,
        'tab_name',
        E'\t\t'
    ) $$,
    '22023',
    'INVALID_DISPLAY_NAME',
    'complete_onboarding rejects a tab-only display name'
);
SELECT throws_ok(
    $$ SELECT public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date,
        'newline_name',
        E'\n\n'
    ) $$,
    '22023',
    'INVALID_DISPLAY_NAME',
    'complete_onboarding rejects a newline-only display name'
);
SELECT throws_ok(
    $$ SELECT * FROM public.complete_onboarding((timezone('Asia/Kolkata', now())::date + INTERVAL '1 day')::date, 'future_user', 'Future') $$,
    'P0001',
    'INVALID_DATE_OF_BIRTH',
    'a future DOB is rejected'
);
SELECT throws_ok(
    $$ SELECT * FROM public.complete_onboarding(NULL, 'missing_dob', 'Missing DOB') $$,
    'P0001',
    'INVALID_DATE_OF_BIRTH',
    'a missing DOB is rejected'
);
SELECT throws_ok(
    $$ SELECT * FROM public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '25 years')::date,
        NULL,
        'Missing username'
    ) $$,
    '22023',
    'INVALID_USERNAME',
    'a missing username is rejected'
);
SELECT throws_ok(
    $$ SELECT * FROM public.complete_onboarding((timezone('Asia/Kolkata', now())::date - INTERVAL '17 years')::date, 'young_user', 'Young') $$,
    'P0001',
    'UNDER_18',
    'an underage user cannot complete onboarding'
);
SELECT throws_ok(
    $$ SELECT * FROM public.complete_onboarding(
        (timezone('Asia/Kolkata', now())::date - INTERVAL '18 years' + INTERVAL '1 day')::date,
        'one_day_young',
        'One day young'
    ) $$,
    'P0001',
    'UNDER_18',
    'the day before the eighteenth birthday is rejected'
);

RESET ROLE;
SELECT is(
    (SELECT p.account_status FROM public.profiles AS p WHERE p.id = '10000000-0000-4000-8000-000000000003'),
    'onboarding',
    'underage rejection leaves the profile in onboarding'
);
SELECT is_empty(
    $$ SELECT 1 FROM public.profile_private WHERE user_id = '10000000-0000-4000-8000-000000000003' $$,
    'underage rejection stores no DOB or eligibility row'
);

SELECT * FROM finish();
ROLLBACK;

