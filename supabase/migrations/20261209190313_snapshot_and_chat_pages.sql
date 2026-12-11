BEGIN;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO vibin_activity_owner;
CREATE FUNCTION public.get_app_snapshot() RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
 SELECT pg_catalog.jsonb_build_object('activities', public.list_activities(), 'memberships', public.list_memberships(), 'chats', public.list_chats(), 'blockedUsers', public.list_blocked_users());
$$;
CREATE FUNCTION public.get_chat_messages_page(p_activity_id uuid, p_before_at timestamptz, p_before_id uuid, p_limit integer DEFAULT 50)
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
          AND ((p_before_at IS NULL AND p_before_id IS NULL) OR (msg.created_at, msg.id) < (p_before_at, p_before_id))
        ORDER BY msg.created_at DESC, msg.id DESC
        LIMIT v_limit
    ) AS t
    LEFT JOIN public.profiles AS p ON p.id = t.sender_id;
    RETURN v_result;
END;
$function$;

ALTER FUNCTION public.get_app_snapshot() OWNER TO vibin_activity_owner;
ALTER FUNCTION public.get_chat_messages_page(uuid,timestamptz,uuid,integer) OWNER TO vibin_activity_owner;
REVOKE ALL ON FUNCTION public.get_app_snapshot(), public.get_chat_messages_page(uuid,timestamptz,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_app_snapshot(), public.get_chat_messages_page(uuid,timestamptz,uuid,integer) TO authenticated;
REVOKE CREATE ON SCHEMA public FROM vibin_activity_owner;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
