-- SQL cannot read Supabase's project reference. Target this migration with
-- --remote=szpdrljduokiusrxsmnt; see the review document before applying.
DO $preflight$
DECLARE
    v_role_count integer;
    v_policy_count integer;
    v_admin_membership_count integer;
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION
            'This migration requires the postgres migration principal; current role is %',
            current_user;
    END IF;

    IF current_database() <> 'postgres' THEN
        RAISE EXCEPTION
            'This migration requires the Supabase postgres database; current database is %',
            current_database();
    END IF;

    IF current_setting('server_version_num')::integer < 170000
       OR current_setting('server_version_num')::integer >= 180000
    THEN
        RAISE EXCEPTION 'This migration requires PostgreSQL 17';
    END IF;

    IF pg_catalog.to_regclass('supabase_migrations.schema_migrations') IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM supabase_migrations.schema_migrations
           WHERE version = '20261206130954'
       )
    THEN
        RAISE EXCEPTION
            'The applied identity migration 20261206130954 is required before this migration';
    END IF;

    SELECT count(*)::integer
    INTO v_role_count
    FROM pg_catalog.pg_roles
    WHERE rolname IN (
        'vibin_auth_owner',
        'vibin_onboarding_owner',
        'vibin_policy_owner',
        'vibin_profile_owner'
    )
      AND NOT rolsuper
      AND NOT rolcreatedb
      AND NOT rolcreaterole
      AND NOT rolreplication
      AND NOT rolcanlogin
      AND NOT rolinherit
      AND NOT rolbypassrls;

    IF v_role_count <> 4 THEN
        RAISE EXCEPTION
            'Expected all four restricted VIBIN function-owner roles; administrator review required';
    END IF;

    IF pg_catalog.to_regprocedure('public.request_user_id()') IS NOT NULL THEN
        RAISE EXCEPTION
            'public.request_user_id() already exists; review its owner and ACL before proceeding';
    END IF;

    IF pg_catalog.to_regprocedure('auth.uid()') IS NULL
       OR NOT pg_catalog.has_schema_privilege(current_user, 'auth', 'USAGE')
       OR NOT pg_catalog.has_function_privilege(current_user, 'auth.uid()', 'EXECUTE')
    THEN
        RAISE EXCEPTION
            'The postgres migration principal cannot safely call auth.uid()';
    END IF;

    IF NOT pg_catalog.has_schema_privilege(current_user, 'public', 'CREATE') THEN
        RAISE EXCEPTION
            'The postgres migration principal cannot create the narrowly scoped public helper';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class AS c
        WHERE c.oid = 'public.profiles'::regclass
          AND c.relowner = current_user::regrole
    ) OR NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class AS c
        WHERE c.oid = 'public.profile_private'::regclass
          AND c.relowner = current_user::regrole
    ) THEN
        RAISE EXCEPTION
            'The postgres migration principal must own profiles and profile_private to update their policies';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
        WHERE p.oid = 'public.complete_onboarding(date,text,text)'::regprocedure
          AND r.rolname = 'vibin_onboarding_owner'
          AND p.prosecdef
    ) OR NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
        WHERE p.oid = 'public.is_eligible_active_user()'::regprocedure
          AND r.rolname = 'vibin_policy_owner'
          AND p.prosecdef
    ) THEN
        RAISE EXCEPTION
            'The onboarding and eligibility functions do not have their expected SECURITY DEFINER owners';
    END IF;

    SELECT count(*)::integer
    INTO v_policy_count
    FROM pg_catalog.pg_policy AS p
    WHERE (p.polrelid = 'public.profiles'::regclass
           AND p.polname IN (
               'profiles_onboarding_owner_read',
               'profiles_onboarding_owner_update'
           ))
       OR (p.polrelid = 'public.profile_private'::regclass
           AND p.polname IN (
               'profile_private_onboarding_owner_read',
               'profile_private_onboarding_owner_insert',
               'profile_private_onboarding_owner_update'
           ));

    IF v_policy_count <> 5 THEN
        RAISE EXCEPTION
            'Expected the five onboarding-owner RLS policies; found %',
            v_policy_count;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_policy AS p
        WHERE (
            (p.polrelid = 'public.profiles'::regclass
             AND p.polname IN (
                 'profiles_onboarding_owner_read',
                 'profiles_onboarding_owner_update'
             ))
            OR (p.polrelid = 'public.profile_private'::regclass
                AND p.polname IN (
                    'profile_private_onboarding_owner_read',
                    'profile_private_onboarding_owner_insert',
                    'profile_private_onboarding_owner_update'
                ))
        )
          AND (
              p.polroles <> ARRAY['vibin_onboarding_owner'::regrole::oid]::oid[]
              OR p.polcmd::text <> CASE p.polname
                  WHEN 'profiles_onboarding_owner_read' THEN 'r'
                  WHEN 'profiles_onboarding_owner_update' THEN 'w'
                  WHEN 'profile_private_onboarding_owner_read' THEN 'r'
                  WHEN 'profile_private_onboarding_owner_insert' THEN 'a'
                  WHEN 'profile_private_onboarding_owner_update' THEN 'w'
              END
          )
    ) THEN
        RAISE EXCEPTION
            'An onboarding-owner policy has an unexpected role or command; review before migration';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_namespace AS n
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
        ) AS acl
        WHERE n.oid = 'auth'::regnamespace
          AND acl.grantee = 0
          AND acl.privilege_type IN ('USAGE', 'CREATE')
    ) THEN
        RAISE EXCEPTION
            'PUBLIC has privileges on the managed auth schema; administrator review required';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_namespace AS n
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
        ) AS acl
        WHERE n.oid = 'auth'::regnamespace
          AND acl.grantee IN (
              SELECT oid
              FROM pg_catalog.pg_roles
              WHERE rolname IN (
                  'vibin_auth_owner',
                  'vibin_onboarding_owner',
                  'vibin_policy_owner',
                  'vibin_profile_owner'
              )
          )
          AND acl.grantor <> 'postgres'::regrole::oid
    ) THEN
        RAISE EXCEPTION
            'A VIBIN owner has an auth-schema privilege granted by an unexpected role; administrator review required';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
        ) AS acl
        WHERE p.oid = 'auth.uid()'::regprocedure
          AND acl.grantee IN (
              SELECT oid
              FROM pg_catalog.pg_roles
              WHERE rolname IN (
                  'vibin_auth_owner',
                  'vibin_onboarding_owner',
                  'vibin_policy_owner',
                  'vibin_profile_owner'
              )
          )
          AND acl.grantor <> 'postgres'::regrole::oid
          AND acl.privilege_type = 'EXECUTE'
    ) THEN
        RAISE EXCEPTION
            'A VIBIN owner has auth.uid() EXECUTE granted by an unexpected role; administrator review required';
    END IF;

    IF NOT pg_catalog.has_schema_privilege('postgres', 'public', 'CREATE') THEN
        RAISE EXCEPTION
            'The postgres migration principal cannot grant the temporary function replacement privilege';
    END IF;

    IF EXISTS (
        SELECT 1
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
    ) THEN
        RAISE EXCEPTION
            'Unexpected role membership involves a VIBIN function-owner role; administrator review required';
    END IF;

    SELECT count(*)::integer
    INTO v_admin_membership_count
    FROM pg_catalog.pg_auth_members AS m
    JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = m.roleid
    JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = m.member
    JOIN pg_catalog.pg_roles AS grantor_role ON grantor_role.oid = m.grantor
    WHERE owner_role.rolname IN ('vibin_onboarding_owner', 'vibin_policy_owner')
      AND member_role.rolname = 'postgres'
      AND grantor_role.oid = 10::oid
      AND m.admin_option
      AND NOT m.set_option
      AND NOT m.inherit_option;

    IF v_admin_membership_count <> 2 THEN
        RAISE EXCEPTION
            'Postgres lacks the expected bootstrap ADMIN options needed for temporary ownership-role access';
    END IF;

END;
$preflight$;

DO $auth_privilege_cleanup$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_namespace AS n
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
        ) AS acl
        WHERE n.oid = 'auth'::regnamespace
          AND acl.grantee IN (
              SELECT oid
              FROM pg_catalog.pg_roles
              WHERE rolname IN (
                  'vibin_auth_owner',
                  'vibin_onboarding_owner',
                  'vibin_policy_owner',
                  'vibin_profile_owner'
              )
          )
          AND acl.grantor = 'postgres'::regrole::oid
    ) THEN
        EXECUTE
            'REVOKE ALL PRIVILEGES ON SCHEMA auth FROM '
            || 'vibin_auth_owner, vibin_onboarding_owner, '
            || 'vibin_policy_owner, vibin_profile_owner '
            || 'GRANTED BY postgres';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
        ) AS acl
        WHERE p.oid = 'auth.uid()'::regprocedure
          AND acl.grantee IN (
              SELECT oid
              FROM pg_catalog.pg_roles
              WHERE rolname IN (
                  'vibin_auth_owner',
                  'vibin_onboarding_owner',
                  'vibin_policy_owner',
                  'vibin_profile_owner'
              )
          )
          AND acl.grantor = 'postgres'::regrole::oid
          AND acl.privilege_type = 'EXECUTE'
    ) THEN
        EXECUTE
            'REVOKE EXECUTE ON FUNCTION auth.uid() FROM '
            || 'vibin_auth_owner, vibin_onboarding_owner, '
            || 'vibin_policy_owner, vibin_profile_owner '
            || 'GRANTED BY postgres';
    END IF;
END;
$auth_privilege_cleanup$;

CREATE FUNCTION public.request_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
    SELECT auth.uid()
$function$;

REVOKE ALL ON FUNCTION public.request_user_id()
    FROM PUBLIC, anon, authenticated, service_role, authenticator,
         vibin_auth_owner, vibin_profile_owner;
GRANT EXECUTE ON FUNCTION public.request_user_id()
    TO vibin_onboarding_owner, vibin_policy_owner;

-- These temporary grants permit replacement under each existing function owner.
GRANT vibin_onboarding_owner, vibin_policy_owner
TO postgres
WITH ADMIN FALSE, INHERIT FALSE, SET TRUE
GRANTED BY postgres;
GRANT CREATE ON SCHEMA public
TO vibin_onboarding_owner, vibin_policy_owner;

DO $temporary_privilege_check$
BEGIN
    IF (
        SELECT count(*)::integer
        FROM pg_catalog.pg_auth_members AS m
        JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = m.roleid
        JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = m.member
        JOIN pg_catalog.pg_roles AS grantor_role ON grantor_role.oid = m.grantor
        WHERE granted_role.rolname IN (
            'vibin_onboarding_owner',
            'vibin_policy_owner'
        )
          AND member_role.rolname = 'postgres'
          AND grantor_role.rolname = 'postgres'
          AND m.set_option
          AND NOT m.admin_option
          AND NOT m.inherit_option
    ) <> 2
       OR NOT pg_catalog.has_schema_privilege('vibin_onboarding_owner', 'public', 'CREATE')
       OR NOT pg_catalog.has_schema_privilege('vibin_policy_owner', 'public', 'CREATE')
    THEN
        RAISE EXCEPTION
            'Temporary function-replacement SET memberships or CREATE privileges were not established';
    END IF;
END;
$temporary_privilege_check$;

SET ROLE vibin_policy_owner;
CREATE OR REPLACE FUNCTION public.is_eligible_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.profile_private AS pp ON pp.user_id = p.id
        WHERE p.id = public.request_user_id()
          AND p.account_status = 'active'
          AND pp.age_eligible_at IS NOT NULL
    )
$function$;
RESET ROLE;

SET ROLE vibin_onboarding_owner;
CREATE OR REPLACE FUNCTION public.complete_onboarding(
    date_of_birth date,
    username text,
    display_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_date_of_birth date := $1;
    v_username text := $2;
    v_display_name text := $3;
    v_user_id uuid := public.request_user_id();
    v_account_status text;
    v_existing_username text;
    v_existing_display_name text;
    v_has_eligibility boolean;
    v_canonical_username text;
    v_india_today date;
    v_eligible_at timestamptz;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '28000',
            MESSAGE = 'AUTHENTICATION_REQUIRED';
    END IF;

    SELECT p.account_status, p.username, p.display_name
      INTO v_account_status, v_existing_username, v_existing_display_name
    FROM public.profiles AS p
    WHERE p.id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'PROFILE_NOT_FOUND';
    END IF;

    IF v_account_status = 'active' THEN
        SELECT pp.age_eligible_at IS NOT NULL
          INTO v_has_eligibility
        FROM public.profile_private AS pp
        WHERE pp.user_id = v_user_id;

        IF NOT COALESCE(v_has_eligibility, false) THEN
            RAISE EXCEPTION USING
                ERRCODE = 'P0001',
                MESSAGE = 'ACCOUNT_NOT_ELIGIBLE';
        END IF;

        RETURN pg_catalog.jsonb_build_object(
            'profile_id', v_user_id,
            'username', v_existing_username,
            'display_name', v_existing_display_name,
            'account_status', v_account_status
        );
    END IF;

    IF v_account_status <> 'onboarding' THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'ACCOUNT_NOT_ELIGIBLE';
    END IF;

    IF v_display_name IS NULL
       OR char_length(v_display_name) NOT BETWEEN 1 AND 80
       OR pg_catalog.btrim(v_display_name, E' \t\n\r\f\013') = ''
    THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'INVALID_DISPLAY_NAME';
    END IF;

    v_india_today := (pg_catalog.transaction_timestamp() AT TIME ZONE 'Asia/Kolkata')::date;
    IF v_date_of_birth IS NULL OR v_date_of_birth > v_india_today THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'INVALID_DATE_OF_BIRTH';
    END IF;

    IF pg_catalog.age(v_india_today::timestamp, v_date_of_birth::timestamp) < INTERVAL '18 years' THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'UNDER_18';
    END IF;

    v_canonical_username := public.normalize_username(v_username);
    v_eligible_at := pg_catalog.transaction_timestamp();

    BEGIN
        UPDATE public.profiles AS p
        SET username = v_canonical_username,
            display_name = v_display_name,
            account_status = 'active'
        WHERE p.id = v_user_id;
    EXCEPTION
        WHEN unique_violation THEN
            RAISE EXCEPTION USING
                ERRCODE = '23505',
                MESSAGE = 'USERNAME_TAKEN';
    END;

    INSERT INTO public.profile_private (user_id, date_of_birth)
    VALUES (v_user_id, v_date_of_birth);

    UPDATE public.profile_private AS pp
    SET date_of_birth = NULL,
        age_eligible_at = v_eligible_at,
        age_check_method = 'dob_self_attested',
        age_policy_version = 'india_18_plus_v1'
    WHERE pp.user_id = v_user_id;

    RETURN pg_catalog.jsonb_build_object(
        'profile_id', v_user_id,
        'username', v_canonical_username,
        'display_name', v_display_name,
        'account_status', 'active'
    );
END;
$function$;
RESET ROLE;

ALTER POLICY profiles_onboarding_owner_read
    ON public.profiles
    USING (id = public.request_user_id());
ALTER POLICY profiles_onboarding_owner_update
    ON public.profiles
    USING (id = public.request_user_id())
    WITH CHECK (id = public.request_user_id());
ALTER POLICY profile_private_onboarding_owner_read
    ON public.profile_private
    USING (user_id = public.request_user_id());
ALTER POLICY profile_private_onboarding_owner_insert
    ON public.profile_private
    WITH CHECK (user_id = public.request_user_id());
ALTER POLICY profile_private_onboarding_owner_update
    ON public.profile_private
    USING (user_id = public.request_user_id())
    WITH CHECK (user_id = public.request_user_id());

REVOKE CREATE ON SCHEMA public
    FROM vibin_onboarding_owner, vibin_policy_owner;
REVOKE vibin_onboarding_owner, vibin_policy_owner
    FROM postgres
    GRANTED BY postgres;

DO $postflight$
DECLARE
    v_helper_oid oid := pg_catalog.to_regprocedure('public.request_user_id()')::oid;
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION 'Migration did not return to the postgres principal';
    END IF;

    IF v_helper_oid IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           WHERE p.oid = v_helper_oid
             AND p.proowner = current_user::regrole
             AND p.prosecdef
             AND p.provolatile = 's'
             AND p.prorettype = 'uuid'::regtype
             AND p.pronargs = 0
             AND p.proconfig = ARRAY['search_path=pg_catalog']::text[]
       )
    THEN
        RAISE EXCEPTION
            'request_user_id() ownership, signature, SECURITY DEFINER, or search_path verification failed';
    END IF;

    IF NOT pg_catalog.has_function_privilege('vibin_onboarding_owner', v_helper_oid, 'EXECUTE')
       OR NOT pg_catalog.has_function_privilege('vibin_policy_owner', v_helper_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('anon', v_helper_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('authenticated', v_helper_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('service_role', v_helper_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('authenticator', v_helper_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('vibin_auth_owner', v_helper_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('vibin_profile_owner', v_helper_oid, 'EXECUTE')
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           CROSS JOIN LATERAL pg_catalog.aclexplode(
               COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
           ) AS acl
           WHERE p.oid = v_helper_oid
             AND acl.grantee = 0
             AND acl.privilege_type = 'EXECUTE'
       )
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           CROSS JOIN LATERAL pg_catalog.aclexplode(
               COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
           ) AS acl
           WHERE p.oid = v_helper_oid
             AND acl.privilege_type = 'EXECUTE'
             AND acl.grantee NOT IN (
                 p.proowner,
                 (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = 'vibin_onboarding_owner'),
                 (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = 'vibin_policy_owner')
             )
       )
    THEN
        RAISE EXCEPTION
            'request_user_id() EXECUTE privileges are broader or narrower than the approved internal-role contract';
    END IF;

    IF pg_catalog.has_schema_privilege('vibin_auth_owner', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('vibin_onboarding_owner', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('vibin_policy_owner', 'auth', 'USAGE')
       OR pg_catalog.has_schema_privilege('vibin_profile_owner', 'auth', 'USAGE')
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_namespace AS n
           CROSS JOIN LATERAL pg_catalog.aclexplode(
               COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
           ) AS acl
           WHERE n.oid = 'auth'::regnamespace
             AND acl.grantee IN (
                 SELECT oid
                 FROM pg_catalog.pg_roles
                 WHERE rolname IN (
                     'vibin_auth_owner',
                     'vibin_onboarding_owner',
                     'vibin_policy_owner',
                     'vibin_profile_owner'
                 )
             )
       )
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           CROSS JOIN LATERAL pg_catalog.aclexplode(
               COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
           ) AS acl
           WHERE p.oid = 'auth.uid()'::regprocedure
             AND acl.grantee IN (
                 SELECT oid
                 FROM pg_catalog.pg_roles
                 WHERE rolname IN (
                     'vibin_auth_owner',
                     'vibin_onboarding_owner',
                     'vibin_policy_owner',
                     'vibin_profile_owner'
                 )
             )
             AND acl.privilege_type = 'EXECUTE'
       )
    THEN
        RAISE EXCEPTION
            'VIBIN owner roles retain direct auth privileges after cleanup';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
        WHERE p.oid = 'public.complete_onboarding(date,text,text)'::regprocedure
          AND r.rolname = 'vibin_onboarding_owner'
          AND p.prosecdef
          AND p.proconfig = ARRAY['search_path=pg_catalog']::text[]
    ) OR NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
        WHERE p.oid = 'public.is_eligible_active_user()'::regprocedure
          AND r.rolname = 'vibin_policy_owner'
          AND p.prosecdef
          AND p.proconfig = ARRAY['search_path=pg_catalog']::text[]
    ) THEN
        RAISE EXCEPTION
            'Updated SECURITY DEFINER functions have incorrect owners or search_path settings';
    END IF;

    IF NOT pg_catalog.has_function_privilege(
           'authenticated',
           'public.complete_onboarding(date,text,text)',
           'EXECUTE'
       )
       OR NOT pg_catalog.has_function_privilege(
           'authenticated',
           'public.is_eligible_active_user()',
           'EXECUTE'
       )
       OR pg_catalog.has_function_privilege(
           'anon',
           'public.complete_onboarding(date,text,text)',
           'EXECUTE'
       )
       OR pg_catalog.has_function_privilege(
           'service_role',
           'public.complete_onboarding(date,text,text)',
           'EXECUTE'
       )
       OR pg_catalog.has_function_privilege(
           'anon',
           'public.is_eligible_active_user()',
           'EXECUTE'
       )
       OR pg_catalog.has_function_privilege(
           'service_role',
           'public.is_eligible_active_user()',
           'EXECUTE'
       )
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           CROSS JOIN LATERAL pg_catalog.aclexplode(
               COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
           ) AS acl
           WHERE p.oid IN (
               'public.complete_onboarding(date,text,text)'::regprocedure,
               'public.is_eligible_active_user()'::regprocedure
           )
             AND acl.grantee = 0
             AND acl.privilege_type = 'EXECUTE'
       )
    THEN
        RAISE EXCEPTION
            'Existing onboarding or eligibility RPC EXECUTE grants changed unexpectedly';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        WHERE p.oid IN (
            'public.complete_onboarding(date,text,text)'::regprocedure,
            'public.is_eligible_active_user()'::regprocedure
        )
          AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'auth.uid()') > 0
    ) THEN
        RAISE EXCEPTION
            'An updated internal function still calls auth.uid() directly';
    END IF;

    IF (
        SELECT count(*)::integer
        FROM pg_catalog.pg_policy AS p
        WHERE (p.polrelid = 'public.profiles'::regclass
               AND p.polname IN (
                   'profiles_onboarding_owner_read',
                   'profiles_onboarding_owner_update'
               ))
           OR (p.polrelid = 'public.profile_private'::regclass
               AND p.polname IN (
                   'profile_private_onboarding_owner_read',
                   'profile_private_onboarding_owner_insert',
                   'profile_private_onboarding_owner_update'
               ))
    ) <> 5 OR EXISTS (
        WITH expected(policy_name, relation_oid, command, using_column, check_column) AS (
            VALUES
                ('profiles_onboarding_owner_read', 'public.profiles'::regclass, 'r', 'id', NULL::text),
                ('profiles_onboarding_owner_update', 'public.profiles'::regclass, 'w', 'id', 'id'),
                ('profile_private_onboarding_owner_read', 'public.profile_private'::regclass, 'r', 'user_id', NULL::text),
                ('profile_private_onboarding_owner_insert', 'public.profile_private'::regclass, 'a', NULL::text, 'user_id'),
                ('profile_private_onboarding_owner_update', 'public.profile_private'::regclass, 'w', 'user_id', 'user_id')
        ),
        actual AS (
            SELECT
                e.policy_name,
                e.command,
                e.using_column,
                e.check_column,
                p.oid AS policy_oid,
                p.polroles,
                p.polcmd,
                p.polqual,
                p.polwithcheck,
                pg_catalog.replace(
                    pg_catalog.regexp_replace(
                        COALESCE(pg_catalog.pg_get_expr(p.polqual, p.polrelid), ''),
                        '[[:space:]]+',
                        '',
                        'g'
                    ),
                    'public.request_user_id()',
                    'request_user_id()'
                ) AS using_expression,
                pg_catalog.replace(
                    pg_catalog.regexp_replace(
                        COALESCE(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), ''),
                        '[[:space:]]+',
                        '',
                        'g'
                    ),
                    'public.request_user_id()',
                    'request_user_id()'
                ) AS check_expression
            FROM expected AS e
            LEFT JOIN pg_catalog.pg_policy AS p
              ON p.polrelid = e.relation_oid
             AND p.polname = e.policy_name
        )
        SELECT 1
        FROM actual AS a
        WHERE a.policy_oid IS NULL
           OR a.polroles <> ARRAY['vibin_onboarding_owner'::regrole::oid]::oid[]
           OR a.polcmd::text <> a.command
           OR (
               a.using_column IS NULL
               AND (a.polqual IS NOT NULL OR a.using_expression <> '')
           )
           OR (
               a.using_column IS NOT NULL
               AND (
                   a.polqual IS NULL
                   OR a.using_expression NOT IN (
                       '(' || a.using_column || '=request_user_id())',
                       a.using_column || '=request_user_id()'
                   )
                   OR pg_catalog.strpos(a.using_expression, 'auth.uid()') > 0
               )
           )
           OR (
               a.check_column IS NULL
               AND (a.polwithcheck IS NOT NULL OR a.check_expression <> '')
           )
           OR (
               a.check_column IS NOT NULL
               AND (
                   a.polwithcheck IS NULL
                   OR a.check_expression NOT IN (
                       '(' || a.check_column || '=request_user_id())',
                       a.check_column || '=request_user_id()'
                   )
                   OR pg_catalog.strpos(a.check_expression, 'auth.uid()') > 0
               )
           )
    ) THEN
        RAISE EXCEPTION
            'An onboarding-owner policy was not converted to request_user_id() as expected';
    END IF;

    IF pg_catalog.has_schema_privilege('vibin_auth_owner', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_onboarding_owner', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_policy_owner', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_profile_owner', 'public', 'CREATE')
    THEN
        RAISE EXCEPTION
            'A VIBIN function-owner role retains CREATE on schema public';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_auth_members AS m
        JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = m.roleid
        JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = m.member
        JOIN pg_catalog.pg_roles AS grantor_role ON grantor_role.oid = m.grantor
        WHERE granted_role.rolname IN (
            'vibin_onboarding_owner',
            'vibin_policy_owner'
        )
          AND member_role.rolname = 'postgres'
          AND grantor_role.rolname = 'postgres'
          AND m.set_option
    ) THEN
        RAISE EXCEPTION
            'Explicit postgres-granted SET membership remains after function replacement';
    END IF;

    IF EXISTS (
        SELECT 1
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
    ) THEN
        RAISE EXCEPTION
            'Unexpected function-owner membership remains after privilege cleanup';
    END IF;

    IF EXISTS (
        SELECT 1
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
    ) THEN
        RAISE EXCEPTION
            'Unexpected function-owner role membership remains after cleanup';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles AS application_role
        CROSS JOIN pg_catalog.pg_roles AS owner_role
        WHERE application_role.rolname IN (
            'anon',
            'authenticated',
            'service_role',
            'authenticator'
        )
          AND owner_role.rolname IN (
              'vibin_auth_owner',
              'vibin_onboarding_owner',
              'vibin_policy_owner',
              'vibin_profile_owner'
          )
          AND pg_catalog.pg_has_role(application_role.oid, owner_role.oid, 'SET')
    ) THEN
        RAISE EXCEPTION
            'An application role can SET ROLE to a VIBIN function-owner role';
    END IF;
END;
$postflight$;
