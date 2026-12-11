-- VIBIN activities, memberships, group chat and safety backend.
--
-- Product decisions applied (owner approval given on 2026-12-08; recommended option of each open item):
--   P-01 terminal activities stay readable by ID; P-02 exact venue only for the host and, while the activity is
--   published, for approved members; P-03 only the coarse public area is public; P-04 title 3-100, description 1-5000,
--   instructions <= 3000, capacity 1-500; P-05 twelve launch categories; P-09 blocks are stored and manageable but do
--   not change shared activities or group chat; P-10 users, activities and chat messages can be reported;
--   P-12 no featured ordering; S-06 chat is persisted and refetched (no Realtime yet); S-10 clients call RPCs only.
-- Deferred on purpose: Storage (activity images), outbox/worker, retention schedules, legal holds, push.
--
-- Security model: every table is owned by the NOLOGIN role vibin_activity_owner and has RLS enabled. Clients get no
-- table privileges except SELECT on the category catalogue. All reads and writes go through SECURITY DEFINER RPCs that
-- re-check the caller with auth.uid() and public.is_eligible_active_user() on every call.

DO $migration_principal$
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION 'Activities migration requires the postgres migration role; current role is %', current_user;
    END IF;
END;
$migration_principal$;

DO $role$
DECLARE
    v_role record;
BEGIN
    SELECT * INTO v_role FROM pg_catalog.pg_roles WHERE rolname = 'vibin_activity_owner';
    IF NOT FOUND THEN
        CREATE ROLE vibin_activity_owner NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOLOGIN NOINHERIT NOBYPASSRLS;
    ELSIF v_role.rolsuper OR v_role.rolcreatedb OR v_role.rolcreaterole OR v_role.rolreplication
        OR v_role.rolcanlogin OR v_role.rolinherit OR v_role.rolbypassrls THEN
        RAISE EXCEPTION 'Existing role vibin_activity_owner has unexpected privileges; administrator review required';
    END IF;
END;
$role$;

GRANT USAGE ON SCHEMA public, auth TO vibin_activity_owner;
GRANT EXECUTE ON FUNCTION auth.uid() TO vibin_activity_owner;
GRANT EXECUTE ON FUNCTION public.is_eligible_active_user() TO vibin_activity_owner;

-- Temporary privileges needed only to hand ownership to the function-owner role (revoked at the end).
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO vibin_activity_owner;

-- ---------------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------------

CREATE TABLE public.activity_categories (
    slug text PRIMARY KEY CHECK (slug ~ '^[a-z][a-z0-9_]{1,30}$'),
    name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 40),
    sort_order smallint NOT NULL,
    active boolean NOT NULL DEFAULT true
);

INSERT INTO public.activity_categories (slug, name, sort_order) VALUES
    ('sports', 'Sports', 1), ('fitness', 'Fitness', 2), ('outdoors', 'Outdoors', 3), ('food', 'Food', 4),
    ('entertainment', 'Entertainment', 5), ('creativity', 'Creativity', 6), ('learning', 'Learning', 7),
    ('social', 'Social', 8), ('travel', 'Travel', 9), ('gaming', 'Gaming', 10), ('photography', 'Photography', 11),
    ('music', 'Music', 12);

CREATE TABLE public.activities (
    id uuid PRIMARY KEY,
    host_user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    category_slug text NOT NULL REFERENCES public.activity_categories (slug),
    title text NOT NULL,
    description text NOT NULL,
    instructions text,
    location text NOT NULL,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
    join_policy text NOT NULL DEFAULT 'automatic' CHECK (join_policy IN ('automatic', 'manual')),
    max_participants integer NOT NULL CHECK (max_participants BETWEEN 1 AND 500),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    published_at timestamptz,
    cancelled_at timestamptz,
    completed_at timestamptz,
    CONSTRAINT activities_title_length CHECK (char_length(title) BETWEEN 3 AND 100 AND pg_catalog.btrim(title) <> ''),
    CONSTRAINT activities_description_length
        CHECK (char_length(description) BETWEEN 1 AND 5000 AND pg_catalog.btrim(description) <> ''),
    CONSTRAINT activities_instructions_length CHECK (instructions IS NULL OR char_length(instructions) <= 3000),
    CONSTRAINT activities_location_length CHECK (char_length(location) BETWEEN 2 AND 200),
    CONSTRAINT activities_schedule CHECK (ends_at > starts_at),
    CONSTRAINT activities_lifecycle_timestamps CHECK (
        (status = 'draft' AND published_at IS NULL AND cancelled_at IS NULL AND completed_at IS NULL)
        OR (status = 'published' AND published_at IS NOT NULL AND cancelled_at IS NULL AND completed_at IS NULL)
        OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND completed_at IS NULL)
        OR (status = 'completed' AND published_at IS NOT NULL AND completed_at IS NOT NULL AND cancelled_at IS NULL)
    )
);
CREATE INDEX activities_discovery_idx ON public.activities (starts_at, id) WHERE status = 'published';
CREATE INDEX activities_host_idx ON public.activities (host_user_id, created_at DESC);

CREATE TABLE public.activity_locations (
    activity_id uuid PRIMARY KEY REFERENCES public.activities (id) ON DELETE CASCADE,
    exact_venue text NOT NULL CHECK (char_length(exact_venue) BETWEEN 2 AND 200)
);

CREATE TABLE public.activity_members (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    activity_id uuid NOT NULL REFERENCES public.activities (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    requested_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    decided_at timestamptz,
    decided_by text CHECK (decided_by IN ('host', 'system')),
    rejection_reason text CHECK (rejection_reason IN ('activity_started', 'activity_completed', 'host_rejected')),
    left_activity boolean NOT NULL DEFAULT false,
    was_approved_before_cancellation boolean NOT NULL DEFAULT false,
    UNIQUE (activity_id, user_id)
);
CREATE INDEX activity_members_user_idx ON public.activity_members (user_id, status, activity_id);
CREATE INDEX activity_members_activity_idx ON public.activity_members (activity_id, status, user_id);
CREATE INDEX activity_members_pending_idx ON public.activity_members (activity_id) WHERE status = 'pending';

CREATE TABLE public.activity_messages (
    id uuid PRIMARY KEY,
    activity_id uuid NOT NULL REFERENCES public.activities (id) ON DELETE CASCADE,
    sender_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000 AND pg_catalog.btrim(body) <> ''),
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE INDEX activity_messages_activity_idx ON public.activity_messages (activity_id, created_at DESC, id);
CREATE INDEX activity_messages_sender_idx ON public.activity_messages (sender_id, created_at DESC);

CREATE TABLE public.activity_chat_reads (
    activity_id uuid NOT NULL REFERENCES public.activities (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    last_read_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (activity_id, user_id)
);

CREATE TABLE public.blocks (
    blocker_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    blocked_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);

CREATE TABLE public.reports (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    reporter_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
    target_type text NOT NULL CHECK (target_type IN ('user', 'activity', 'message')),
    target_id uuid NOT NULL,
    reason text NOT NULL CHECK (reason IN (
        'inappropriate_behaviour', 'harassment', 'fake_profile', 'spam', 'unsafe_activity',
        'misleading_information', 'other'
    )),
    details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 1000),
    status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewing', 'resolved', 'dismissed')),
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE UNIQUE INDEX reports_open_unique_idx ON public.reports (reporter_id, target_type, target_id)
    WHERE status IN ('submitted', 'reviewing');
CREATE INDEX reports_reporter_idx ON public.reports (reporter_id, created_at DESC);

ALTER TABLE public.activity_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_chat_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.activity_categories, public.activities, public.activity_locations,
    public.activity_members, public.activity_messages, public.activity_chat_reads, public.blocks, public.reports
    FROM PUBLIC, anon, authenticated, service_role;

-- The only direct client read: the curated category catalogue.
GRANT SELECT (slug, name, sort_order) ON TABLE public.activity_categories TO authenticated;
CREATE POLICY activity_categories_authenticated_read ON public.activity_categories
    FOR SELECT TO authenticated
    USING (active AND public.is_eligible_active_user());

-- The function-owner role reads the narrow profile projection used for host and roster names.
GRANT SELECT (id, username, display_name, account_status) ON TABLE public.profiles TO vibin_activity_owner;
CREATE POLICY profiles_activity_owner_read ON public.profiles
    FOR SELECT TO vibin_activity_owner
    USING (account_status = 'active');

ALTER TABLE public.activity_categories OWNER TO vibin_activity_owner;
ALTER TABLE public.activities OWNER TO vibin_activity_owner;
ALTER TABLE public.activity_locations OWNER TO vibin_activity_owner;
ALTER TABLE public.activity_members OWNER TO vibin_activity_owner;
ALTER TABLE public.activity_messages OWNER TO vibin_activity_owner;
ALTER TABLE public.activity_chat_reads OWNER TO vibin_activity_owner;
ALTER TABLE public.blocks OWNER TO vibin_activity_owner;
ALTER TABLE public.reports OWNER TO vibin_activity_owner;

-- ---------------------------------------------------------------------------------------------------------------
-- Internal helpers (not granted to any API role)
-- ---------------------------------------------------------------------------------------------------------------

CREATE FUNCTION public.app_fail(p_code text)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
BEGIN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = p_code;
END;
$function$;

-- The verified caller: signed in, active, and age-eligible. Everything user-facing starts here.
CREATE FUNCTION public.app_actor()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL OR NOT public.is_eligible_active_user() THEN
        PERFORM public.app_fail('NOT_ELIGIBLE');
    END IF;
    RETURN v_uid;
END;
$function$;

CREATE FUNCTION public.app_clean_line(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
    SELECT pg_catalog.btrim(pg_catalog.regexp_replace(COALESCE(p_value, ''), '[[:space:]]+', ' ', 'g'))
$function$;

-- Multi-line text keeps its line breaks but loses carriage returns and surrounding whitespace.
CREATE FUNCTION public.app_clean_text(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
    SELECT pg_catalog.btrim(pg_catalog.replace(COALESCE(p_value, ''), E'\r', ''))
$function$;

CREATE FUNCTION public.app_has_control_chars(p_value text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
    SELECT COALESCE(p_value, '') ~ '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'
$function$;

CREATE FUNCTION public.app_close_started_requests()
RETURNS void
LANGUAGE sql
SET search_path = pg_catalog
AS $function$
    UPDATE public.activity_members AS m
    SET status = 'rejected', decided_by = 'system', decided_at = pg_catalog.now(),
        rejection_reason = 'activity_started'
    FROM public.activities AS a
    WHERE a.id = m.activity_id
      AND m.status = 'pending'
      AND a.status = 'published'
      AND a.starts_at <= pg_catalog.now()
$function$;

-- Whether the viewer may read the exact venue and arrival instructions (docs: P-02).
CREATE FUNCTION public.app_can_see_venue(p_activity_id uuid, p_viewer uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.activities AS a
        WHERE a.id = p_activity_id
          AND (
              a.host_user_id = p_viewer
              OR (
                  a.status = 'published'
                  AND EXISTS (
                      SELECT 1 FROM public.activity_members AS m
                      WHERE m.activity_id = a.id AND m.user_id = p_viewer AND m.status = 'approved'
                  )
              )
          )
    )
$function$;

-- Group chat access: the host, approved members, and members of a cancelled activity who were approved and did not leave.
CREATE FUNCTION public.app_can_read_chat(p_activity_id uuid, p_viewer uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.activities AS a
        WHERE a.id = p_activity_id
          AND a.published_at IS NOT NULL
          AND (
              a.host_user_id = p_viewer
              OR EXISTS (
                  SELECT 1 FROM public.activity_members AS m
                  WHERE m.activity_id = a.id AND m.user_id = p_viewer
                    AND (
                        m.status = 'approved'
                        OR (a.status = 'cancelled' AND m.status = 'cancelled'
                            AND m.was_approved_before_cancellation AND NOT m.left_activity)
                    )
              )
          )
    )
$function$;

CREATE FUNCTION public.app_activity_json(p_activity_id uuid, p_viewer uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $function$
    SELECT pg_catalog.jsonb_build_object(
        'id', a.id,
        'title', a.title,
        'description', a.description,
        'category', c.name,
        'location', a.location,
        'startsAt', a.starts_at,
        'endsAt', a.ends_at,
        'maxParticipants', a.max_participants,
        'participantCount', (
            SELECT pg_catalog.count(*)::integer FROM public.activity_members AS m
            WHERE m.activity_id = a.id AND m.status = 'approved'
        ),
        'hostId', a.host_user_id,
        'hostName', COALESCE(h.display_name, 'VIBIN member'),
        'status', a.status,
        'joinPolicy', a.join_policy,
        'createdAt', a.created_at
    ) || CASE
        WHEN public.app_can_see_venue(a.id, p_viewer) THEN pg_catalog.jsonb_build_object(
            'exactVenue', l.exact_venue,
            'instructions', a.instructions
        )
        ELSE '{}'::jsonb
    END
    FROM public.activities AS a
    JOIN public.activity_categories AS c ON c.slug = a.category_slug
    LEFT JOIN public.profiles AS h ON h.id = a.host_user_id
    LEFT JOIN public.activity_locations AS l ON l.activity_id = a.id
    WHERE a.id = p_activity_id
$function$;

CREATE FUNCTION public.app_member_json(p_member_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $function$
    SELECT pg_catalog.jsonb_build_object(
        'id', m.id,
        'activityId', m.activity_id,
        'userId', m.user_id,
        'username', COALESCE(p.username, ''),
        'displayName', COALESCE(p.display_name, 'VIBIN member'),
        'status', CASE WHEN m.status = 'cancelled' AND m.left_activity THEN 'left' ELSE m.status END,
        'requestedAt', m.requested_at,
        'decidedAt', m.decided_at,
        'decidedBy', m.decided_by,
        'rejectionReason', m.rejection_reason,
        'wasApprovedBeforeCancellation', m.was_approved_before_cancellation,
        'leftActivity', m.left_activity
    )
    FROM public.activity_members AS m
    LEFT JOIN public.profiles AS p ON p.id = m.user_id
    WHERE m.id = p_member_id
$function$;

-- Validates and normalizes the editable activity fields; raises a stable code for the first problem found.
CREATE FUNCTION public.app_check_activity_fields(
    p_title text, p_description text, p_instructions text, p_location text, p_exact_venue text,
    p_max_participants integer, p_starts_at timestamptz, p_ends_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
BEGIN
    IF char_length(p_title) NOT BETWEEN 3 AND 100 OR public.app_has_control_chars(p_title) THEN
        PERFORM public.app_fail('INVALID_TITLE');
    END IF;
    IF char_length(p_description) NOT BETWEEN 1 AND 5000 OR public.app_has_control_chars(p_description) THEN
        PERFORM public.app_fail('INVALID_DESCRIPTION');
    END IF;
    IF p_instructions IS NOT NULL
        AND (char_length(p_instructions) > 3000 OR public.app_has_control_chars(p_instructions)) THEN
        PERFORM public.app_fail('INVALID_INSTRUCTIONS');
    END IF;
    IF char_length(p_location) NOT BETWEEN 2 AND 200 OR public.app_has_control_chars(p_location) THEN
        PERFORM public.app_fail('INVALID_LOCATION');
    END IF;
    IF char_length(p_exact_venue) NOT BETWEEN 2 AND 200 OR public.app_has_control_chars(p_exact_venue) THEN
        PERFORM public.app_fail('INVALID_VENUE');
    END IF;
    IF p_max_participants IS NULL OR p_max_participants NOT BETWEEN 1 AND 500 THEN
        PERFORM public.app_fail('INVALID_CAPACITY');
    END IF;
    IF p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at <= p_starts_at THEN
        PERFORM public.app_fail('INVALID_SCHEDULE');
    END IF;
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Activity commands
-- ---------------------------------------------------------------------------------------------------------------

CREATE FUNCTION public.create_activity(
    p_id uuid, p_title text, p_description text, p_category text, p_location text, p_exact_venue text,
    p_instructions text, p_starts_at timestamptz, p_ends_at timestamptz, p_max_participants integer,
    p_join_policy text, p_publish boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_title text := public.app_clean_line(p_title);
    v_description text := public.app_clean_text(p_description);
    v_instructions text := NULLIF(public.app_clean_text(p_instructions), '');
    v_location text := public.app_clean_line(p_location);
    v_venue text := public.app_clean_line(p_exact_venue);
    v_slug text;
    v_existing public.activities;
BEGIN
    IF p_id IS NULL THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END IF;
    IF p_join_policy IS NULL OR p_join_policy NOT IN ('automatic', 'manual') THEN
        PERFORM public.app_fail('INVALID_JOIN_POLICY');
    END IF;

    SELECT * INTO v_existing FROM public.activities WHERE id = p_id;
    IF FOUND THEN
        -- A retry of the same create (same client-generated id) returns the stored activity.
        IF v_existing.host_user_id <> v_uid THEN
            PERFORM public.app_fail('NOT_FOUND');
        END IF;
        RETURN public.app_activity_json(p_id, v_uid);
    END IF;

    SELECT slug INTO v_slug FROM public.activity_categories
    WHERE active AND (slug = pg_catalog.lower(p_category) OR pg_catalog.lower(name) = pg_catalog.lower(p_category));
    IF v_slug IS NULL THEN
        PERFORM public.app_fail('INVALID_CATEGORY');
    END IF;

    PERFORM public.app_check_activity_fields(
        v_title, v_description, v_instructions, v_location, v_venue, p_max_participants, p_starts_at, p_ends_at
    );
    IF p_publish AND p_starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('INVALID_SCHEDULE');
    END IF;

    IF (
        SELECT pg_catalog.count(*) FROM public.activities
        WHERE host_user_id = v_uid AND created_at > pg_catalog.now() - interval '1 hour'
    ) >= 10 THEN
        PERFORM public.app_fail('RATE_LIMITED');
    END IF;

    INSERT INTO public.activities (
        id, host_user_id, category_slug, title, description, instructions, location, status, join_policy,
        max_participants, starts_at, ends_at, published_at
    ) VALUES (
        p_id, v_uid, v_slug, v_title, v_description, v_instructions, v_location,
        CASE WHEN p_publish THEN 'published' ELSE 'draft' END, p_join_policy,
        p_max_participants, p_starts_at, p_ends_at, CASE WHEN p_publish THEN pg_catalog.now() END
    );
    INSERT INTO public.activity_locations (activity_id, exact_venue) VALUES (p_id, v_venue);

    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

-- Drafts are fully editable; a published activity only accepts reschedule, capacity and cancellation.
CREATE FUNCTION public.update_draft(p_id uuid, p_patch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
    v_venue text;
    v_slug text;
    v_title text;
    v_description text;
    v_instructions text;
    v_location text;
    v_starts timestamptz;
    v_ends timestamptz;
    v_max integer;
    v_policy text;
BEGIN
    IF p_patch IS NULL OR pg_catalog.jsonb_typeof(p_patch) <> 'object' THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END IF;
    SELECT * INTO v_a FROM public.activities WHERE id = p_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status <> 'draft' THEN
        PERFORM public.app_fail('NOT_A_DRAFT');
    END IF;

    SELECT exact_venue INTO v_venue FROM public.activity_locations WHERE activity_id = p_id;
    v_title := CASE WHEN p_patch ? 'title' THEN public.app_clean_line(p_patch ->> 'title') ELSE v_a.title END;
    v_description := CASE WHEN p_patch ? 'description' THEN public.app_clean_text(p_patch ->> 'description') ELSE v_a.description END;
    v_instructions := CASE WHEN p_patch ? 'instructions' THEN NULLIF(public.app_clean_text(p_patch ->> 'instructions'), '') ELSE v_a.instructions END;
    v_location := CASE WHEN p_patch ? 'location' THEN public.app_clean_line(p_patch ->> 'location') ELSE v_a.location END;
    IF p_patch ? 'exactVenue' THEN
        v_venue := public.app_clean_line(p_patch ->> 'exactVenue');
    END IF;
    BEGIN
        v_starts := CASE WHEN p_patch ? 'startsAt' THEN (p_patch ->> 'startsAt')::timestamptz ELSE v_a.starts_at END;
        v_ends := CASE WHEN p_patch ? 'endsAt' THEN (p_patch ->> 'endsAt')::timestamptz ELSE v_a.ends_at END;
        v_max := CASE WHEN p_patch ? 'maxParticipants' THEN (p_patch ->> 'maxParticipants')::integer ELSE v_a.max_participants END;
    EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow OR numeric_value_out_of_range
        OR invalid_datetime_format THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END;
    v_policy := CASE WHEN p_patch ? 'joinPolicy' THEN p_patch ->> 'joinPolicy' ELSE v_a.join_policy END;
    IF v_policy IS NULL OR v_policy NOT IN ('automatic', 'manual') THEN
        PERFORM public.app_fail('INVALID_JOIN_POLICY');
    END IF;
    v_slug := v_a.category_slug;
    IF p_patch ? 'category' THEN
        SELECT slug INTO v_slug FROM public.activity_categories
        WHERE active AND (slug = pg_catalog.lower(p_patch ->> 'category')
            OR pg_catalog.lower(name) = pg_catalog.lower(p_patch ->> 'category'));
        IF v_slug IS NULL THEN
            PERFORM public.app_fail('INVALID_CATEGORY');
        END IF;
    END IF;

    PERFORM public.app_check_activity_fields(
        v_title, v_description, v_instructions, v_location, v_venue, v_max, v_starts, v_ends
    );

    UPDATE public.activities
    SET title = v_title, description = v_description, instructions = v_instructions, location = v_location,
        category_slug = v_slug, starts_at = v_starts, ends_at = v_ends, max_participants = v_max,
        join_policy = v_policy, updated_at = pg_catalog.now()
    WHERE id = p_id;
    UPDATE public.activity_locations SET exact_venue = v_venue WHERE activity_id = p_id;

    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

CREATE FUNCTION public.publish_activity(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
BEGIN
    SELECT * INTO v_a FROM public.activities WHERE id = p_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status <> 'draft' THEN
        PERFORM public.app_fail('NOT_A_DRAFT');
    END IF;
    IF v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('INVALID_SCHEDULE');
    END IF;
    UPDATE public.activities
    SET status = 'published', published_at = pg_catalog.now(), updated_at = pg_catalog.now()
    WHERE id = p_id;
    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

CREATE FUNCTION public.delete_draft(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
BEGIN
    DELETE FROM public.activities WHERE id = p_id AND host_user_id = v_uid AND status = 'draft';
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_A_DRAFT');
    END IF;
    RETURN pg_catalog.jsonb_build_object('deleted', true);
END;
$function$;

CREATE FUNCTION public.cancel_activity(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
BEGIN
    SELECT * INTO v_a FROM public.activities WHERE id = p_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status NOT IN ('draft', 'published') OR v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('CANNOT_CANCEL');
    END IF;
    UPDATE public.activity_members
    SET was_approved_before_cancellation = (status = 'approved'), status = 'cancelled',
        decided_by = 'host', decided_at = pg_catalog.now()
    WHERE activity_id = p_id AND status IN ('pending', 'approved');
    UPDATE public.activities
    SET status = 'cancelled', cancelled_at = pg_catalog.now(), updated_at = pg_catalog.now()
    WHERE id = p_id;
    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

CREATE FUNCTION public.complete_activity(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
BEGIN
    SELECT * INTO v_a FROM public.activities WHERE id = p_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status <> 'published' THEN
        PERFORM public.app_fail('CANNOT_COMPLETE');
    END IF;
    IF v_a.ends_at > pg_catalog.now() THEN
        PERFORM public.app_fail('NOT_ENDED');
    END IF;
    UPDATE public.activity_members
    SET status = 'rejected', decided_by = 'system', decided_at = pg_catalog.now(),
        rejection_reason = 'activity_completed'
    WHERE activity_id = p_id AND status = 'pending';
    UPDATE public.activities
    SET status = 'completed', completed_at = pg_catalog.now(), updated_at = pg_catalog.now()
    WHERE id = p_id;
    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

CREATE FUNCTION public.reschedule_activity(p_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
BEGIN
    SELECT * INTO v_a FROM public.activities WHERE id = p_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status <> 'published' OR v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('CANNOT_RESCHEDULE');
    END IF;
    IF p_starts_at IS NULL OR p_ends_at IS NULL OR p_starts_at <= pg_catalog.now() OR p_ends_at <= p_starts_at THEN
        PERFORM public.app_fail('INVALID_SCHEDULE');
    END IF;
    UPDATE public.activities SET starts_at = p_starts_at, ends_at = p_ends_at, updated_at = pg_catalog.now()
    WHERE id = p_id;
    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

CREATE FUNCTION public.set_activity_capacity(p_id uuid, p_max_participants integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
BEGIN
    IF p_max_participants IS NULL OR p_max_participants NOT BETWEEN 1 AND 500 THEN
        PERFORM public.app_fail('INVALID_CAPACITY');
    END IF;
    SELECT * INTO v_a FROM public.activities WHERE id = p_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status NOT IN ('draft', 'published') OR (v_a.status = 'published' AND v_a.starts_at <= pg_catalog.now()) THEN
        PERFORM public.app_fail('CANNOT_CHANGE_CAPACITY');
    END IF;
    IF p_max_participants < (
        SELECT pg_catalog.count(*) FROM public.activity_members WHERE activity_id = p_id AND status = 'approved'
    ) THEN
        PERFORM public.app_fail('CAPACITY_BELOW_APPROVED');
    END IF;
    UPDATE public.activities SET max_participants = p_max_participants, updated_at = pg_catalog.now() WHERE id = p_id;
    RETURN public.app_activity_json(p_id, v_uid);
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Activity reads
-- ---------------------------------------------------------------------------------------------------------------

-- Upcoming published activities (discovery) plus everything the caller hosts or has a membership in.
CREATE FUNCTION public.list_activities(p_limit integer DEFAULT 200)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_limit integer := least(greatest(COALESCE(p_limit, 200), 1), 200);
    v_result jsonb;
BEGIN
    PERFORM public.app_close_started_requests();
    WITH mine AS (
        SELECT a.id, a.starts_at
        FROM public.activities AS a
        WHERE a.host_user_id = v_uid
           OR EXISTS (SELECT 1 FROM public.activity_members AS m WHERE m.activity_id = a.id AND m.user_id = v_uid)
        ORDER BY a.starts_at DESC, a.id
        LIMIT 500
    ),
    discovery AS (
        SELECT a.id, a.starts_at
        FROM public.activities AS a
        WHERE a.status = 'published' AND a.ends_at > pg_catalog.now()
        ORDER BY a.starts_at, a.id
        LIMIT v_limit
    ),
    visible AS (
        SELECT id, starts_at FROM mine
        UNION
        SELECT id, starts_at FROM discovery
    )
    SELECT COALESCE(pg_catalog.jsonb_agg(public.app_activity_json(v.id, v_uid) ORDER BY v.starts_at, v.id), '[]'::jsonb)
    INTO v_result
    FROM visible AS v;
    RETURN v_result;
END;
$function$;

-- Public projection by ID (published, cancelled and completed are readable; drafts only by their host).
CREATE FUNCTION public.get_activity(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_result jsonb;
BEGIN
    SELECT public.app_activity_json(a.id, v_uid) INTO v_result
    FROM public.activities AS a
    WHERE a.id = p_id AND (a.status <> 'draft' OR a.host_user_id = v_uid);
    IF v_result IS NULL THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    RETURN v_result;
END;
$function$;

-- The caller's own memberships, every membership on activities they host, and the approved roster of activities
-- they are approved in. Rosters carry only the display name and username.
CREATE FUNCTION public.list_memberships()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_result jsonb;
BEGIN
    PERFORM public.app_close_started_requests();
    SELECT COALESCE(pg_catalog.jsonb_agg(public.app_member_json(m.id) ORDER BY m.requested_at, m.id), '[]'::jsonb)
    INTO v_result
    FROM public.activity_members AS m
    JOIN public.activities AS a ON a.id = m.activity_id
    WHERE m.user_id = v_uid
       OR a.host_user_id = v_uid
       OR (
           m.status = 'approved'
           AND EXISTS (
               SELECT 1 FROM public.activity_members AS mine
               WHERE mine.activity_id = m.activity_id AND mine.user_id = v_uid AND mine.status = 'approved'
           )
       );
    RETURN v_result;
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Membership commands (activity row is always locked before the membership row)
-- ---------------------------------------------------------------------------------------------------------------

CREATE FUNCTION public.request_join(p_activity_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
    v_m public.activity_members;
    v_status text;
BEGIN
    SELECT * INTO v_a FROM public.activities WHERE id = p_activity_id AND status <> 'draft' FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status <> 'published' THEN
        PERFORM public.app_fail('NOT_ACCEPTING');
    END IF;
    IF v_a.host_user_id = v_uid THEN
        PERFORM public.app_fail('HOST_CANNOT_JOIN');
    END IF;
    IF v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('ACTIVITY_STARTED');
    END IF;

    SELECT * INTO v_m FROM public.activity_members WHERE activity_id = p_activity_id AND user_id = v_uid FOR UPDATE;
    IF FOUND AND v_m.status IN ('pending', 'approved') THEN
        RETURN public.app_member_json(v_m.id);
    END IF;
    IF FOUND AND v_m.status = 'rejected' THEN
        PERFORM public.app_fail('REQUEST_REJECTED');
    END IF;
    IF (
        SELECT pg_catalog.count(*) FROM public.activity_members WHERE activity_id = p_activity_id AND status = 'approved'
    ) >= v_a.max_participants THEN
        PERFORM public.app_fail('ACTIVITY_FULL');
    END IF;

    v_status := CASE WHEN v_a.join_policy = 'manual' THEN 'pending' ELSE 'approved' END;
    IF v_m.id IS NULL THEN
        INSERT INTO public.activity_members (activity_id, user_id, status, decided_at)
        VALUES (p_activity_id, v_uid, v_status, CASE WHEN v_status = 'approved' THEN pg_catalog.now() END)
        RETURNING * INTO v_m;
    ELSE
        UPDATE public.activity_members
        SET status = v_status, requested_at = pg_catalog.now(),
            decided_at = CASE WHEN v_status = 'approved' THEN pg_catalog.now() END,
            decided_by = NULL, rejection_reason = NULL, left_activity = false,
            was_approved_before_cancellation = false
        WHERE id = v_m.id
        RETURNING * INTO v_m;
    END IF;
    RETURN public.app_member_json(v_m.id);
END;
$function$;

CREATE FUNCTION public.leave_activity(p_activity_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
    v_m public.activity_members;
BEGIN
    SELECT * INTO v_a FROM public.activities WHERE id = p_activity_id AND status <> 'draft' FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    SELECT * INTO v_m FROM public.activity_members
    WHERE activity_id = p_activity_id AND user_id = v_uid AND status IN ('pending', 'approved') FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM public.app_fail('NOT_A_MEMBER');
    END IF;
    IF v_a.status <> 'published' OR v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('ACTIVITY_STARTED');
    END IF;
    UPDATE public.activity_members
    SET status = 'cancelled', left_activity = true, decided_at = pg_catalog.now(), decided_by = NULL,
        was_approved_before_cancellation = false
    WHERE id = v_m.id;
    RETURN public.app_member_json(v_m.id);
END;
$function$;

CREATE FUNCTION public.review_request(p_member_id uuid, p_approve boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_activity_id uuid;
    v_a public.activities;
    v_m public.activity_members;
BEGIN
    IF p_approve IS NULL THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END IF;
    SELECT activity_id INTO v_activity_id FROM public.activity_members WHERE id = p_member_id;
    SELECT * INTO v_a FROM public.activities WHERE id = v_activity_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_a.join_policy <> 'manual' THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    IF v_a.status <> 'published' THEN
        PERFORM public.app_fail('NOT_ACCEPTING');
    END IF;
    IF v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('ACTIVITY_STARTED');
    END IF;
    SELECT * INTO v_m FROM public.activity_members WHERE id = p_member_id FOR UPDATE;
    IF v_m.status <> 'pending' THEN
        PERFORM public.app_fail('NOT_PENDING');
    END IF;
    IF p_approve AND (
        SELECT pg_catalog.count(*) FROM public.activity_members WHERE activity_id = v_a.id AND status = 'approved'
    ) >= v_a.max_participants THEN
        PERFORM public.app_fail('ACTIVITY_FULL');
    END IF;
    UPDATE public.activity_members
    SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        decided_at = pg_catalog.now(), decided_by = 'host',
        rejection_reason = CASE WHEN p_approve THEN NULL ELSE 'host_rejected' END
    WHERE id = p_member_id;
    RETURN public.app_member_json(p_member_id);
END;
$function$;

CREATE FUNCTION public.reopen_request(p_member_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_activity_id uuid;
    v_a public.activities;
    v_m public.activity_members;
BEGIN
    SELECT activity_id INTO v_activity_id FROM public.activity_members WHERE id = p_member_id;
    SELECT * INTO v_a FROM public.activities WHERE id = v_activity_id AND host_user_id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_a.join_policy <> 'manual' THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    SELECT * INTO v_m FROM public.activity_members WHERE id = p_member_id FOR UPDATE;
    IF v_m.status <> 'rejected' OR v_a.status <> 'published' THEN
        PERFORM public.app_fail('CANNOT_REOPEN');
    END IF;
    IF v_a.starts_at <= pg_catalog.now() THEN
        PERFORM public.app_fail('ACTIVITY_STARTED');
    END IF;
    IF (
        SELECT pg_catalog.count(*) FROM public.activity_members WHERE activity_id = v_a.id AND status = 'approved'
    ) >= v_a.max_participants THEN
        PERFORM public.app_fail('ACTIVITY_FULL');
    END IF;
    UPDATE public.activity_members
    SET status = 'pending', requested_at = pg_catalog.now(), decided_at = NULL, decided_by = NULL,
        rejection_reason = NULL
    WHERE id = p_member_id;
    RETURN public.app_member_json(p_member_id);
END;
$function$;

-- Limited profile projection for people in the same activity (username and display name only).
CREATE FUNCTION public.get_activity_person(p_activity_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_result jsonb;
BEGIN
    SELECT pg_catalog.jsonb_build_object('id', p.id, 'username', COALESCE(p.username, ''),
        'displayName', COALESCE(p.display_name, 'VIBIN member'))
    INTO v_result
    FROM public.activities AS a
    JOIN public.profiles AS p ON p.id = p_user_id
    WHERE a.id = p_activity_id
      AND a.status <> 'draft'
      -- The caller must be the host or an approved member...
      AND (
          a.host_user_id = v_uid
          OR EXISTS (SELECT 1 FROM public.activity_members AS m
                     WHERE m.activity_id = a.id AND m.user_id = v_uid AND m.status = 'approved')
      )
      -- ...and the person must be the host or a member the caller may see (hosts also see applicants).
      AND (
          a.host_user_id = p_user_id
          OR EXISTS (SELECT 1 FROM public.activity_members AS m
                     WHERE m.activity_id = a.id AND m.user_id = p_user_id
                       AND (m.status = 'approved' OR a.host_user_id = v_uid))
      );
    IF v_result IS NULL THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    RETURN v_result;
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Group chat
-- ---------------------------------------------------------------------------------------------------------------

CREATE FUNCTION public.list_chats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_result jsonb;
BEGIN
    SELECT COALESCE(pg_catalog.jsonb_agg(row_json ORDER BY sort_at DESC), '[]'::jsonb) INTO v_result
    FROM (
        SELECT
            COALESCE(last_message.created_at, a.published_at) AS sort_at,
            pg_catalog.jsonb_build_object(
                'activityId', a.id,
                'name', a.title,
                'category', c.name,
                'activityStatus', a.status,
                'status', CASE
                    WHEN a.status = 'published' THEN 'open'
                    WHEN a.status = 'completed' AND a.completed_at + interval '7 days' > pg_catalog.now() THEN 'read_only'
                    ELSE 'closed' END,
                'readOnlyUntil', CASE WHEN a.status = 'completed' THEN a.completed_at + interval '7 days' END,
                'lastMessage', last_message.body,
                'lastMessageAt', last_message.created_at,
                'lastMessageByMe', last_message.sender_id = v_uid,
                'unread', (
                    SELECT pg_catalog.count(*)::integer FROM public.activity_messages AS msg
                    WHERE msg.activity_id = a.id
                      AND msg.sender_id IS DISTINCT FROM v_uid
                      AND msg.created_at > COALESCE(
                          (SELECT r.last_read_at FROM public.activity_chat_reads AS r
                           WHERE r.activity_id = a.id AND r.user_id = v_uid),
                          '-infinity'::timestamptz)
                )
            ) AS row_json
        FROM public.activities AS a
        JOIN public.activity_categories AS c ON c.slug = a.category_slug
        LEFT JOIN LATERAL (
            SELECT msg.body, msg.created_at, msg.sender_id
            FROM public.activity_messages AS msg
            WHERE msg.activity_id = a.id
            ORDER BY msg.created_at DESC, msg.id DESC
            LIMIT 1
        ) AS last_message ON true
        WHERE public.app_can_read_chat(a.id, v_uid)
    ) AS chats;
    RETURN v_result;
END;
$function$;

CREATE FUNCTION public.get_chat_messages(p_activity_id uuid, p_limit integer DEFAULT 200)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_limit integer := least(greatest(COALESCE(p_limit, 200), 1), 200);
    v_result jsonb;
BEGIN
    IF NOT public.app_can_read_chat(p_activity_id, v_uid) THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', t.id,
        'senderId', t.sender_id,
        'senderName', COALESCE(p.display_name, 'VIBIN member'),
        'mine', t.sender_id = v_uid,
        'text', t.body,
        'createdAt', t.created_at
    ) ORDER BY t.created_at, t.id), '[]'::jsonb)
    INTO v_result
    FROM (
        SELECT msg.* FROM public.activity_messages AS msg
        WHERE msg.activity_id = p_activity_id
        ORDER BY msg.created_at DESC, msg.id DESC
        LIMIT v_limit
    ) AS t
    LEFT JOIN public.profiles AS p ON p.id = t.sender_id;
    RETURN v_result;
END;
$function$;

CREATE FUNCTION public.send_message(p_id uuid, p_activity_id uuid, p_body text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_a public.activities;
    v_body text := public.app_clean_text(p_body);
    v_existing public.activity_messages;
BEGIN
    IF p_id IS NULL THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END IF;
    IF char_length(v_body) NOT BETWEEN 1 AND 1000 OR public.app_has_control_chars(v_body) THEN
        PERFORM public.app_fail('INVALID_MESSAGE');
    END IF;
    SELECT * INTO v_a FROM public.activities WHERE id = p_activity_id;
    IF NOT FOUND OR NOT public.app_can_read_chat(p_activity_id, v_uid) THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    -- Only a published activity has an open chat, and only the host and approved members may write.
    IF v_a.status <> 'published' OR NOT (
        v_a.host_user_id = v_uid OR EXISTS (
            SELECT 1 FROM public.activity_members AS m
            WHERE m.activity_id = p_activity_id AND m.user_id = v_uid AND m.status = 'approved'
        )
    ) THEN
        PERFORM public.app_fail('CHAT_CLOSED');
    END IF;

    SELECT * INTO v_existing FROM public.activity_messages WHERE id = p_id;
    IF FOUND THEN
        -- Retry of the same message: return it without inserting a duplicate.
        IF v_existing.sender_id IS DISTINCT FROM v_uid OR v_existing.activity_id <> p_activity_id THEN
            PERFORM public.app_fail('CONFLICT');
        END IF;
    ELSE
        IF (
            SELECT pg_catalog.count(*) FROM public.activity_messages
            WHERE sender_id = v_uid AND created_at > pg_catalog.now() - interval '1 minute'
        ) >= 20 THEN
            PERFORM public.app_fail('RATE_LIMITED');
        END IF;
        INSERT INTO public.activity_messages (id, activity_id, sender_id, body)
        VALUES (p_id, p_activity_id, v_uid, v_body)
        RETURNING * INTO v_existing;
    END IF;

    RETURN pg_catalog.jsonb_build_object(
        'id', v_existing.id, 'senderId', v_uid, 'mine', true, 'text', v_existing.body,
        'senderName', COALESCE((SELECT display_name FROM public.profiles WHERE id = v_uid), 'VIBIN member'),
        'createdAt', v_existing.created_at
    );
END;
$function$;

CREATE FUNCTION public.mark_chat_read(p_activity_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
BEGIN
    IF NOT public.app_can_read_chat(p_activity_id, v_uid) THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;
    INSERT INTO public.activity_chat_reads (activity_id, user_id, last_read_at)
    VALUES (p_activity_id, v_uid, pg_catalog.now())
    ON CONFLICT (activity_id, user_id) DO UPDATE SET last_read_at = EXCLUDED.last_read_at;
    RETURN pg_catalog.jsonb_build_object('read', true);
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Safety: blocks and reports (blocks do not change shared activities or chat; docs P-09)
-- ---------------------------------------------------------------------------------------------------------------

CREATE FUNCTION public.block_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
BEGIN
    IF p_user_id IS NULL OR p_user_id = v_uid OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END IF;
    INSERT INTO public.blocks (blocker_id, blocked_id) VALUES (v_uid, p_user_id) ON CONFLICT DO NOTHING;
    RETURN pg_catalog.jsonb_build_object('blocked', true);
END;
$function$;

CREATE FUNCTION public.unblock_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
BEGIN
    DELETE FROM public.blocks WHERE blocker_id = v_uid AND blocked_id = p_user_id;
    RETURN pg_catalog.jsonb_build_object('blocked', false);
END;
$function$;

CREATE FUNCTION public.list_blocked_users()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_result jsonb;
BEGIN
    SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', b.blocked_id,
        'username', COALESCE(p.username, ''),
        'displayName', COALESCE(p.display_name, 'VIBIN member')
    ) ORDER BY b.created_at DESC), '[]'::jsonb)
    INTO v_result
    FROM public.blocks AS b
    LEFT JOIN public.profiles AS p ON p.id = b.blocked_id
    WHERE b.blocker_id = v_uid;
    RETURN v_result;
END;
$function$;

CREATE FUNCTION public.submit_report(p_target_type text, p_target_id uuid, p_reason text, p_details text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
    v_uid uuid := public.app_actor();
    v_details text := public.app_clean_text(p_details);
    v_report public.reports;
    v_target_ok boolean;
BEGIN
    IF p_target_type IS NULL OR p_target_type NOT IN ('user', 'activity', 'message') OR p_target_id IS NULL THEN
        PERFORM public.app_fail('INVALID_REQUEST');
    END IF;
    IF p_reason IS NULL OR p_reason NOT IN (
        'inappropriate_behaviour', 'harassment', 'fake_profile', 'spam', 'unsafe_activity',
        'misleading_information', 'other'
    ) THEN
        PERFORM public.app_fail('INVALID_REASON');
    END IF;
    IF char_length(v_details) > 1000 OR public.app_has_control_chars(v_details) THEN
        PERFORM public.app_fail('INVALID_DETAILS');
    END IF;

    -- A report must point at something the reporter can actually see.
    v_target_ok := CASE p_target_type
        WHEN 'user' THEN p_target_id <> v_uid AND EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_id)
        WHEN 'activity' THEN EXISTS (
            SELECT 1 FROM public.activities WHERE id = p_target_id AND (status <> 'draft' OR host_user_id = v_uid))
        ELSE EXISTS (
            SELECT 1 FROM public.activity_messages AS msg
            WHERE msg.id = p_target_id AND public.app_can_read_chat(msg.activity_id, v_uid))
    END;
    IF NOT v_target_ok THEN
        PERFORM public.app_fail('NOT_FOUND');
    END IF;

    SELECT * INTO v_report FROM public.reports
    WHERE reporter_id = v_uid AND target_type = p_target_type AND target_id = p_target_id
      AND status IN ('submitted', 'reviewing');
    IF NOT FOUND THEN
        IF (
            SELECT pg_catalog.count(*) FROM public.reports
            WHERE reporter_id = v_uid AND created_at > pg_catalog.now() - interval '1 hour'
        ) >= 10 THEN
            PERFORM public.app_fail('RATE_LIMITED');
        END IF;
        INSERT INTO public.reports (reporter_id, target_type, target_id, reason, details)
        VALUES (v_uid, p_target_type, p_target_id, p_reason, v_details)
        RETURNING * INTO v_report;
    END IF;
    RETURN pg_catalog.jsonb_build_object(
        'id', v_report.id, 'targetType', v_report.target_type, 'targetId', v_report.target_id,
        'status', v_report.status, 'createdAt', v_report.created_at
    );
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Ownership and privileges
-- ---------------------------------------------------------------------------------------------------------------

DO $ownership$
DECLARE
    v_function record;
BEGIN
    FOR v_function IN
        SELECT p.oid::regprocedure AS signature
        FROM pg_catalog.pg_proc AS p
        WHERE p.pronamespace = 'public'::regnamespace
          AND (p.proname LIKE 'app\_%' ESCAPE '\' OR p.proname IN (
              'create_activity', 'update_draft', 'publish_activity', 'delete_draft', 'cancel_activity',
              'complete_activity', 'reschedule_activity', 'set_activity_capacity', 'list_activities',
              'get_activity', 'list_memberships', 'request_join', 'leave_activity', 'review_request',
              'reopen_request', 'get_activity_person', 'list_chats', 'get_chat_messages', 'send_message',
              'mark_chat_read', 'block_user', 'unblock_user', 'list_blocked_users', 'submit_report'))
    LOOP
        EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO vibin_activity_owner', v_function.signature);
        EXECUTE pg_catalog.format(
            'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', v_function.signature);
    END LOOP;
END;
$ownership$;

-- Only these RPCs are callable by signed-in users; the app_* helpers stay private to the function owner.
GRANT EXECUTE ON FUNCTION
    public.create_activity(uuid, text, text, text, text, text, text, timestamptz, timestamptz, integer, text, boolean),
    public.update_draft(uuid, jsonb),
    public.publish_activity(uuid),
    public.delete_draft(uuid),
    public.cancel_activity(uuid),
    public.complete_activity(uuid),
    public.reschedule_activity(uuid, timestamptz, timestamptz),
    public.set_activity_capacity(uuid, integer),
    public.list_activities(integer),
    public.get_activity(uuid),
    public.list_memberships(),
    public.request_join(uuid),
    public.leave_activity(uuid),
    public.review_request(uuid, boolean),
    public.reopen_request(uuid),
    public.get_activity_person(uuid, uuid),
    public.list_chats(),
    public.get_chat_messages(uuid, integer),
    public.send_message(uuid, uuid, text),
    public.mark_chat_read(uuid),
    public.block_user(uuid),
    public.unblock_user(uuid),
    public.list_blocked_users(),
    public.submit_report(text, uuid, text, text)
TO authenticated;

REVOKE CREATE ON SCHEMA public FROM vibin_activity_owner;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;

DO $postflight$
BEGIN
    IF pg_catalog.has_schema_privilege('vibin_activity_owner', 'public', 'CREATE')
       OR EXISTS (
           SELECT 1
           FROM pg_catalog.pg_roles AS application_role
           WHERE application_role.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
             AND pg_catalog.pg_has_role(application_role.oid, 'vibin_activity_owner', 'SET')
       )
       OR pg_catalog.has_table_privilege('authenticated', 'public.activities', 'SELECT')
       OR pg_catalog.has_table_privilege('authenticated', 'public.activity_locations', 'SELECT')
       OR pg_catalog.has_table_privilege('anon', 'public.activity_categories', 'SELECT')
    THEN
        RAISE EXCEPTION 'Activities migration postflight failed: unexpected privileges remain';
    END IF;
END;
$postflight$;
