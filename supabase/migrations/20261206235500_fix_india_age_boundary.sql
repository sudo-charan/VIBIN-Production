DO $preflight$
DECLARE
    v_owner_role oid;
    v_function_oid oid;
    v_admin_membership_count integer;
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION
            'This migration requires the postgres migration principal; current role is %',
            current_user;
    END IF;

    IF current_database() <> 'postgres'
       OR current_setting('server_version_num')::integer < 170000
       OR current_setting('server_version_num')::integer >= 180000
    THEN
        RAISE EXCEPTION
            'This migration requires the Supabase postgres database on PostgreSQL 17';
    END IF;

    IF pg_catalog.to_regclass('supabase_migrations.schema_migrations') IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM supabase_migrations.schema_migrations
           WHERE version = '20261206140000'
       )
    THEN
        RAISE EXCEPTION
            'The applied Auth UID fix migration 20261206140000 is required';
    END IF;

    SELECT oid
    INTO v_owner_role
    FROM pg_catalog.pg_roles
    WHERE rolname = 'vibin_onboarding_owner'
      AND NOT rolsuper
      AND NOT rolcreatedb
      AND NOT rolcreaterole
      AND NOT rolreplication
      AND NOT rolcanlogin
      AND NOT rolinherit
      AND NOT rolbypassrls;

    IF v_owner_role IS NULL THEN
        RAISE EXCEPTION
            'The restricted vibin_onboarding_owner role is missing or unsafe';
    END IF;

    v_function_oid := pg_catalog.to_regprocedure(
        'public.complete_onboarding(date,text,text)'
    )::oid;

    IF v_function_oid IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           WHERE p.oid = v_function_oid
             AND p.proowner = v_owner_role
             AND p.prosecdef
             AND p.proconfig = ARRAY['search_path=pg_catalog']::text[]
       )
       OR NOT pg_catalog.has_function_privilege(
           'authenticated',
           v_function_oid,
           'EXECUTE'
       )
       OR pg_catalog.has_function_privilege('anon', v_function_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('service_role', v_function_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('authenticator', v_function_oid, 'EXECUTE')
    THEN
        RAISE EXCEPTION
            'complete_onboarding ownership, SECURITY DEFINER settings, or client grants are unexpected';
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
    WHERE owner_role.rolname IN (
        'vibin_auth_owner',
        'vibin_onboarding_owner',
        'vibin_policy_owner',
        'vibin_profile_owner'
    )
      AND member_role.rolname = 'postgres'
      AND grantor_role.oid = 10::oid
      AND m.admin_option
      AND NOT m.set_option
      AND NOT m.inherit_option;

    IF v_admin_membership_count <> 4 THEN
        RAISE EXCEPTION
            'Expected only the four bootstrap ADMIN-only memberships for postgres; administrator review required';
    END IF;

    IF NOT pg_catalog.has_schema_privilege('postgres', 'public', 'CREATE') THEN
        RAISE EXCEPTION
            'The postgres migration principal cannot grant temporary public-schema CREATE';
    END IF;
END;
$preflight$;

GRANT vibin_onboarding_owner TO postgres
    WITH ADMIN FALSE, INHERIT FALSE, SET TRUE
    GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO vibin_onboarding_owner;

DO $temporary_privilege_check$
BEGIN
    IF (
        SELECT count(*)::integer
        FROM pg_catalog.pg_auth_members AS m
        JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = m.roleid
        JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = m.member
        JOIN pg_catalog.pg_roles AS grantor_role ON grantor_role.oid = m.grantor
        WHERE granted_role.rolname = 'vibin_onboarding_owner'
          AND member_role.rolname = 'postgres'
          AND grantor_role.rolname = 'postgres'
          AND m.set_option
          AND NOT m.admin_option
          AND NOT m.inherit_option
    ) <> 1
       OR NOT pg_catalog.has_schema_privilege(
           'vibin_onboarding_owner',
           'public',
           'CREATE'
       )
    THEN
        RAISE EXCEPTION
            'Temporary onboarding-owner SET membership or CREATE privilege was not established';
    END IF;
END;
$temporary_privilege_check$;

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

    IF v_date_of_birth > (v_india_today - INTERVAL '18 years')::date THEN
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

REVOKE CREATE ON SCHEMA public FROM vibin_onboarding_owner;
REVOKE vibin_onboarding_owner FROM postgres GRANTED BY postgres;

DO $postflight$
DECLARE
    v_function_oid oid := pg_catalog.to_regprocedure(
        'public.complete_onboarding(date,text,text)'
    )::oid;
BEGIN
    IF v_function_oid IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           WHERE p.oid = v_function_oid
             AND p.proowner = (
                 SELECT oid
                 FROM pg_catalog.pg_roles
                 WHERE rolname = 'vibin_onboarding_owner'
             )
             AND p.prosecdef
             AND p.proconfig = ARRAY['search_path=pg_catalog']::text[]
             AND pg_catalog.strpos(
                 pg_catalog.pg_get_functiondef(p.oid),
                 'public.request_user_id()'
             ) > 0
             AND pg_catalog.strpos(
                 pg_catalog.pg_get_functiondef(p.oid),
                 'auth.uid()'
             ) = 0
       )
    THEN
        RAISE EXCEPTION
            'complete_onboarding ownership, security settings, or Auth UID helper usage failed postflight';
    END IF;

    IF NOT pg_catalog.has_function_privilege(
           'authenticated',
           v_function_oid,
           'EXECUTE'
       )
       OR pg_catalog.has_function_privilege('anon', v_function_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('service_role', v_function_oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('authenticator', v_function_oid, 'EXECUTE')
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_proc AS p
           CROSS JOIN LATERAL pg_catalog.aclexplode(
               COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
           ) AS acl
           WHERE p.oid = v_function_oid
             AND (
                 (acl.grantee = 0 AND acl.privilege_type = 'EXECUTE')
                 OR (
                     acl.privilege_type = 'EXECUTE'
                     AND acl.grantee NOT IN (
                         p.proowner,
                         (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = 'authenticated')
                     )
                 )
             )
       )
    THEN
        RAISE EXCEPTION
            'complete_onboarding EXECUTE grants changed unexpectedly';
    END IF;

    IF pg_catalog.has_schema_privilege(
           'vibin_onboarding_owner',
           'public',
           'CREATE'
       )
    THEN
        RAISE EXCEPTION
            'The onboarding owner retained temporary CREATE on public';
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
            'Temporary owner-role memberships remain or an unexpected membership exists';
    END IF;
END;
$postflight$;
