DO $migration_principal$
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION
            'Identity migration requires the verified postgres migration role; current role is %',
            current_user;
    END IF;
END;
$migration_principal$;

DO $owner_membership_preflight$
DECLARE
    v_memberships text;
BEGIN
    SELECT pg_catalog.string_agg(
        pg_catalog.format(
            '%I is a member of %I',
            member_role.rolname,
            granted_role.rolname
        ),
        '; ' ORDER BY granted_role.rolname, member_role.rolname
    )
    INTO v_memberships
    FROM pg_catalog.pg_auth_members AS membership
    JOIN pg_catalog.pg_roles AS granted_role
        ON granted_role.oid = membership.roleid
    JOIN pg_catalog.pg_roles AS member_role
        ON member_role.oid = membership.member
    WHERE granted_role.rolname IN (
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
    );

    IF v_memberships IS NOT NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '55000',
            MESSAGE = pg_catalog.format(
                'Unexpected membership involving VIBIN function-owner roles: %s',
                v_memberships
            ),
            HINT = 'An administrator must review and explicitly remove the membership before rerunning this migration.';
    END IF;
END;
$owner_membership_preflight$;

DO $roles$
DECLARE
    v_role_name text;
    v_role record;
BEGIN
    FOREACH v_role_name IN ARRAY ARRAY[
        'vibin_auth_owner',
        'vibin_onboarding_owner',
        'vibin_policy_owner',
        'vibin_profile_owner'
    ]
    LOOP
        SELECT *
        INTO v_role
        FROM pg_catalog.pg_roles
        WHERE rolname = v_role_name;

        IF NOT FOUND THEN
            EXECUTE pg_catalog.format(
                'CREATE ROLE %I NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOLOGIN NOINHERIT NOBYPASSRLS',
                v_role_name
            );
        ELSE
            IF v_role.rolsuper
                OR v_role.rolcreatedb
                OR v_role.rolcreaterole
                OR v_role.rolreplication
                OR v_role.rolcanlogin
                OR v_role.rolinherit
                OR v_role.rolbypassrls
            THEN
                RAISE EXCEPTION
                    'Existing VIBIN owner role % has unexpected privileges; administrator review required',
                    v_role_name;
            END IF;
        END IF;
    END LOOP;
END;
$roles$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE ON SCHEMA public TO
    vibin_auth_owner,
    vibin_onboarding_owner,
    vibin_policy_owner,
    vibin_profile_owner;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA auth TO vibin_onboarding_owner, vibin_policy_owner;
GRANT EXECUTE ON FUNCTION auth.uid() TO vibin_onboarding_owner, vibin_policy_owner;

CREATE TABLE public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    username text COLLATE "C" UNIQUE,
    display_name text,
    bio text,
    avatar_path text,
    city text,
    region text,
    country_code text,
    account_status text NOT NULL DEFAULT 'onboarding'
        CHECK (account_status IN ('onboarding', 'active', 'suspended', 'deletion_pending')),
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT profiles_username_format
        CHECK (username IS NULL OR username COLLATE "C" ~ '^[a-z0-9_]{3,20}$'),
    -- Blank display names are ASCII SPACE, TAB, LF, CR, FORM FEED, or VERTICAL TAB only.
    CONSTRAINT profiles_display_name_length
        CHECK (
            display_name IS NULL
            OR (
                char_length(display_name) BETWEEN 1 AND 80
                AND pg_catalog.btrim(display_name, E' \t\n\r\f\013') <> ''
            )
        ),
    CONSTRAINT profiles_bio_length
        CHECK (bio IS NULL OR char_length(bio) <= 500),
    CONSTRAINT profiles_avatar_path_length
        CHECK (avatar_path IS NULL OR char_length(avatar_path) <= 1024),
    CONSTRAINT profiles_city_length
        CHECK (city IS NULL OR char_length(city) <= 100),
    CONSTRAINT profiles_region_length
        CHECK (region IS NULL OR char_length(region) <= 100),
    -- This validates two uppercase ASCII letters, not ISO 3166-1 alpha-2 membership.
    CONSTRAINT profiles_country_code_format
        CHECK (country_code IS NULL OR country_code COLLATE "C" ~ '^[A-Z]{2}$'),
    CONSTRAINT profiles_active_requires_required_fields
        CHECK (
            account_status <> 'active'
            OR (username IS NOT NULL AND display_name IS NOT NULL)
        )
);

CREATE TABLE public.profile_private (
    user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
    date_of_birth date,
    age_eligible_at timestamptz,
    age_check_method text,
    age_policy_version text,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT profile_private_age_decision_consistent
        CHECK (
            (
                age_eligible_at IS NULL
                AND age_check_method IS NULL
                AND age_policy_version IS NULL
            )
            OR (
                age_eligible_at IS NOT NULL
                AND date_of_birth IS NULL
                AND age_check_method = 'dob_self_attested'
                AND age_policy_version = 'india_18_plus_v1'
            )
        )
);

CREATE TABLE public.interests (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    slug text COLLATE "C" NOT NULL UNIQUE,
    name text NOT NULL,
    icon_key text,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT interests_slug_format CHECK (slug COLLATE "C" ~ '^[a-z0-9_]+$')
);

CREATE TABLE public.profile_interests (
    profile_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    interest_id uuid NOT NULL REFERENCES public.interests (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (profile_id, interest_id)
);

CREATE INDEX profile_interests_interest_id_idx
    ON public.profile_interests (interest_id, profile_id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_private ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_interests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles, public.profile_private, public.interests, public.profile_interests
    FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT (id, account_status) ON TABLE public.profiles TO vibin_auth_owner;
GRANT SELECT (id, account_status, username, display_name)
    ON TABLE public.profiles TO vibin_onboarding_owner;
GRANT UPDATE (username, display_name, account_status)
    ON TABLE public.profiles TO vibin_onboarding_owner;
GRANT SELECT (user_id, date_of_birth, age_eligible_at, age_check_method, age_policy_version)
    ON TABLE public.profile_private TO vibin_onboarding_owner;
GRANT INSERT (user_id, date_of_birth)
    ON TABLE public.profile_private TO vibin_onboarding_owner;
GRANT UPDATE (date_of_birth, age_eligible_at, age_check_method, age_policy_version)
    ON TABLE public.profile_private TO vibin_onboarding_owner;
GRANT SELECT (id, account_status) ON TABLE public.profiles TO vibin_policy_owner;
GRANT SELECT (user_id, age_eligible_at) ON TABLE public.profile_private TO vibin_policy_owner;

GRANT SELECT (id, username, display_name, bio, avatar_path, city, region, country_code)
    ON TABLE public.profiles TO authenticated;
GRANT UPDATE (username, display_name, bio, avatar_path, city, region, country_code)
    ON TABLE public.profiles TO authenticated;
GRANT SELECT (id, slug, name, icon_key, active) ON TABLE public.interests TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.profile_interests TO authenticated;

CREATE OR REPLACE FUNCTION public.normalize_username(p_username text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog
AS $function$
DECLARE
    v_trim_chars text := pg_catalog.chr(32)
        || pg_catalog.chr(9)
        || pg_catalog.chr(10)
        || pg_catalog.chr(13)
        || pg_catalog.chr(12)
        || pg_catalog.chr(11);
    v_canonical text;
BEGIN
    IF p_username IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'INVALID_USERNAME';
    END IF;

    v_canonical := pg_catalog.translate(
        pg_catalog.btrim(p_username, v_trim_chars),
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        'abcdefghijklmnopqrstuvwxyz'
    );

    IF v_canonical COLLATE "C" !~ '^[a-z0-9_]{3,20}$' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'INVALID_USERNAME';
    END IF;

    RETURN v_canonical;
END;
$function$;

REVOKE ALL ON FUNCTION public.normalize_username(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.normalize_username(text)
    TO vibin_auth_owner, vibin_onboarding_owner, vibin_profile_owner;

-- Grant only the temporary privileges required for the ownership transfers below.
-- CREATEROLE also creates a bootstrap-superuser ADMIN-only membership for postgres;
-- the explicit SET grant below is separate and is the one this migration can revoke.
GRANT vibin_auth_owner,
    vibin_onboarding_owner,
    vibin_policy_owner,
    vibin_profile_owner
TO postgres
WITH ADMIN FALSE, INHERIT FALSE, SET TRUE
GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO
    vibin_auth_owner,
    vibin_onboarding_owner,
    vibin_policy_owner,
    vibin_profile_owner;

DO $ownership_transfer_preflight$
DECLARE
    v_unready_roles text;
BEGIN
    SELECT pg_catalog.string_agg(role.rolname, ', ' ORDER BY role.rolname)
    INTO v_unready_roles
    FROM pg_catalog.pg_roles AS role
    WHERE role.rolname IN (
        'vibin_auth_owner',
        'vibin_onboarding_owner',
        'vibin_policy_owner',
        'vibin_profile_owner'
    )
      AND (
          NOT pg_catalog.pg_has_role(current_user, role.oid, 'SET')
          OR NOT pg_catalog.has_schema_privilege(role.oid, 'public', 'CREATE')
      );

    IF v_unready_roles IS NOT NULL THEN
        RAISE EXCEPTION
            'Function ownership transfer is not authorized for owner role(s): %',
            v_unready_roles
            USING HINT = 'Verify the temporary postgres role memberships and public CREATE grants before retrying.';
    END IF;
END;
$ownership_transfer_preflight$;

ALTER FUNCTION public.normalize_username(text) OWNER TO vibin_profile_owner;

CREATE OR REPLACE FUNCTION public.canonicalize_profile_username()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    IF NEW.username IS NOT NULL THEN
        NEW.username := public.normalize_username(NEW.username);
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.canonicalize_profile_username()
    FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER profiles_canonicalize_username
    BEFORE INSERT OR UPDATE OF username ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.canonicalize_profile_username();
ALTER FUNCTION public.canonicalize_profile_username() OWNER TO vibin_profile_owner;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_updated_at()
    FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER profiles_set_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER interests_set_updated_at
    BEFORE UPDATE ON public.interests
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
ALTER FUNCTION public.set_updated_at() OWNER TO vibin_profile_owner;

CREATE OR REPLACE FUNCTION public.bootstrap_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    INSERT INTO public.profiles (id, account_status)
    VALUES (NEW.id, 'onboarding');
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.bootstrap_profile()
    FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER on_auth_user_created_bootstrap_profile
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.bootstrap_profile();
ALTER FUNCTION public.bootstrap_profile() OWNER TO vibin_auth_owner;

CREATE OR REPLACE FUNCTION public.is_eligible_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.profile_private AS pp ON pp.user_id = p.id
        WHERE p.id = auth.uid()
          AND p.account_status = 'active'
          AND pp.age_eligible_at IS NOT NULL
    )
$function$;

REVOKE ALL ON FUNCTION public.is_eligible_active_user()
    FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.is_eligible_active_user() TO authenticated;

CREATE POLICY profiles_auth_owner_bootstrap
    ON public.profiles
    FOR INSERT
    TO vibin_auth_owner
    WITH CHECK (
        account_status = 'onboarding'
        AND username IS NULL
        AND display_name IS NULL
        AND bio IS NULL
        AND avatar_path IS NULL
        AND city IS NULL
        AND region IS NULL
        AND country_code IS NULL
    );

CREATE POLICY profiles_policy_owner_read
    ON public.profiles
    FOR SELECT
    TO vibin_policy_owner
    USING (true);

CREATE POLICY profile_private_policy_owner_read
    ON public.profile_private
    FOR SELECT
    TO vibin_policy_owner
    USING (true);

CREATE POLICY profiles_onboarding_owner_read
    ON public.profiles
    FOR SELECT
    TO vibin_onboarding_owner
    USING (id = auth.uid());

CREATE POLICY profiles_onboarding_owner_update
    ON public.profiles
    FOR UPDATE
    TO vibin_onboarding_owner
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

CREATE POLICY profile_private_onboarding_owner_read
    ON public.profile_private
    FOR SELECT
    TO vibin_onboarding_owner
    USING (user_id = auth.uid());

CREATE POLICY profile_private_onboarding_owner_insert
    ON public.profile_private
    FOR INSERT
    TO vibin_onboarding_owner
    WITH CHECK (user_id = auth.uid());

CREATE POLICY profile_private_onboarding_owner_update
    ON public.profile_private
    FOR UPDATE
    TO vibin_onboarding_owner
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY profiles_authenticated_read
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (
        account_status = 'active'
        AND public.is_eligible_active_user()
    );

CREATE POLICY profiles_authenticated_update
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (
        id = auth.uid()
        AND account_status = 'active'
        AND public.is_eligible_active_user()
    )
    WITH CHECK (
        id = auth.uid()
        AND account_status = 'active'
        AND public.is_eligible_active_user()
    );

CREATE POLICY interests_authenticated_read
    ON public.interests
    FOR SELECT
    TO authenticated
    USING (active AND public.is_eligible_active_user());

CREATE POLICY profile_interests_authenticated_read
    ON public.profile_interests
    FOR SELECT
    TO authenticated
    USING (
        profile_id = auth.uid()
        AND public.is_eligible_active_user()
    );

CREATE POLICY profile_interests_authenticated_insert
    ON public.profile_interests
    FOR INSERT
    TO authenticated
    WITH CHECK (
        profile_id = auth.uid()
        AND public.is_eligible_active_user()
        AND EXISTS (
            SELECT 1
            FROM public.interests AS i
            WHERE i.id = interest_id
              AND i.active
        )
    );

CREATE POLICY profile_interests_authenticated_delete
    ON public.profile_interests
    FOR DELETE
    TO authenticated
    USING (
        profile_id = auth.uid()
        AND public.is_eligible_active_user()
    );

ALTER FUNCTION public.is_eligible_active_user() OWNER TO vibin_policy_owner;

CREATE OR REPLACE FUNCTION public.complete_onboarding(
    date_of_birth date,
    username text,
    display_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_date_of_birth date := $1;
    v_username text := $2;
    v_display_name text := $3;
    v_user_id uuid := auth.uid();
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

REVOKE ALL ON FUNCTION public.complete_onboarding(date, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_onboarding(date, text, text) TO authenticated;
ALTER FUNCTION public.complete_onboarding(date, text, text) OWNER TO vibin_onboarding_owner;

CREATE OR REPLACE FUNCTION public.assert_profile_private_dob_cleared()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.profile_private AS pp
        WHERE pp.user_id = NEW.user_id
          AND pp.date_of_birth IS NOT NULL
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            MESSAGE = 'DOB_MUST_NOT_BE_RETAINED';
    END IF;

    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_profile_private_dob_cleared()
    FROM PUBLIC, anon, authenticated, service_role;
CREATE CONSTRAINT TRIGGER profile_private_dob_cleared_at_commit
    AFTER INSERT OR UPDATE ON public.profile_private
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW
    EXECUTE FUNCTION public.assert_profile_private_dob_cleared();
ALTER FUNCTION public.assert_profile_private_dob_cleared() OWNER TO vibin_onboarding_owner;

REVOKE CREATE ON SCHEMA public FROM
    vibin_auth_owner,
    vibin_onboarding_owner,
    vibin_policy_owner,
    vibin_profile_owner;
-- Remove only postgres's temporary SET grants; the migration principal cannot revoke the bootstrap ADMIN-only rows.
REVOKE vibin_auth_owner,
    vibin_onboarding_owner,
    vibin_policy_owner,
    vibin_profile_owner
FROM postgres
GRANTED BY postgres;

DO $owner_membership_postflight$
DECLARE
    v_memberships text;
BEGIN
    SELECT pg_catalog.string_agg(
        pg_catalog.format(
            '%I is a member of %I',
            member_role.rolname,
            granted_role.rolname
        ),
        '; ' ORDER BY granted_role.rolname, member_role.rolname
    )
    INTO v_memberships
    FROM pg_catalog.pg_auth_members AS membership
    JOIN pg_catalog.pg_roles AS granted_role
        ON granted_role.oid = membership.roleid
    JOIN pg_catalog.pg_roles AS member_role
        ON member_role.oid = membership.member
    JOIN pg_catalog.pg_roles AS grantor_role
        ON grantor_role.oid = membership.grantor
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
        AND grantor_role.oid = 10::oid
        AND grantor_role.rolsuper
        AND membership.admin_option
        AND NOT membership.set_option
        AND NOT membership.inherit_option
    );

    IF v_memberships IS NOT NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '55000',
            MESSAGE = pg_catalog.format(
                'Unexpected remaining function-owner membership (only bootstrap ADMIN-only memberships for postgres are allowed): %s',
                v_memberships
            ),
            HINT = 'Check that the postgres-granted SET memberships were revoked and no application role can assume a function-owner role.';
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
$owner_membership_postflight$;

DO $public_schema_acl$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_namespace AS n
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
        ) AS acl
        WHERE n.oid = 'public'::regnamespace
          AND acl.grantee = 0
          AND acl.privilege_type = 'CREATE'
    )
       OR pg_catalog.has_schema_privilege('anon', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('authenticated', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('service_role', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('authenticator', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_auth_owner', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_onboarding_owner', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_policy_owner', 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege('vibin_profile_owner', 'public', 'CREATE')
    THEN
        RAISE EXCEPTION 'An untrusted or function-owner role can CREATE in schema public';
    END IF;
END;
$public_schema_acl$;