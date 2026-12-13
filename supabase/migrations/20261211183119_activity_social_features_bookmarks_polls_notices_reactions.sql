
-- Activity social features: no existing data is modified.
-- Base tables stay inaccessible directly to anon / authenticated.
CREATE TABLE IF NOT EXISTS public.saved_activities (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
 saved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,activity_id));
CREATE TABLE IF NOT EXISTS public.activity_polls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 question text NOT NULL CHECK(length(question) BETWEEN 3 AND 180),
 options jsonb NOT NULL CHECK(jsonb_typeof(options)='array' AND jsonb_array_length(options) BETWEEN 2 AND 5),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.activity_poll_votes (
 poll_id uuid NOT NULL REFERENCES public.activity_polls(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 choice smallint NOT NULL CHECK(choice BETWEEN 0 AND 4),
 voted_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(poll_id,user_id));
CREATE TABLE IF NOT EXISTS public.activity_announcements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
 host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 body text NOT NULL CHECK(length(body) BETWEEN 3 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now());
-- activity_messages REFERENCES permission intentionally not granted to postgres.
-- The RPC checks message existence + membership and stores only opaque UUIDs.
CREATE TABLE IF NOT EXISTS public.message_reactions (
 message_id uuid NOT NULL,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 emoji text NOT NULL CHECK(emoji IN ('👍','❤️','😂','🎉','👏')),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(message_id,user_id));
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['saved_activities','activity_polls','activity_poll_votes','activity_announcements','message_reactions'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
END LOOP; END $$;
CREATE OR REPLACE FUNCTION public.social_actor() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid;
BEGIN
 u:=public.request_user_id();
 IF u IS NULL OR NOT public.is_eligible_active_user() THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 RETURN u;
END $$;
CREATE OR REPLACE FUNCTION public.social_allowed(aid uuid,uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
SELECT EXISTS(SELECT 1 FROM public.activities a WHERE a.id=aid AND a.status='published' AND
 (a.host_user_id=uid OR EXISTS(SELECT 1 FROM public.activity_members m WHERE m.activity_id=a.id AND m.user_id=uid AND m.status='approved' AND NOT m.left_activity)));
$$;
CREATE OR REPLACE FUNCTION public.set_saved_activity(aid uuid,save_it boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor();
BEGIN
 IF aid IS NULL OR save_it IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 IF save_it THEN
  IF NOT EXISTS(SELECT 1 FROM public.activities WHERE id=aid AND status='published') THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  INSERT INTO public.saved_activities VALUES(u,aid,now()) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM public.saved_activities WHERE user_id=u AND activity_id=aid; END IF;
 RETURN save_it;
END $$;
CREATE OR REPLACE FUNCTION public.list_saved_activity_ids() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(array_agg(s.activity_id ORDER BY s.saved_at DESC),'{}'::uuid[]) FROM public.saved_activities s
 WHERE s.user_id=public.social_actor() AND EXISTS(SELECT 1 FROM public.activities a WHERE a.id=s.activity_id AND a.status='published');
$$;
CREATE OR REPLACE FUNCTION public.create_activity_poll(aid uuid,question text,choices text[]) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor(); created uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.activities a WHERE a.id=aid AND a.host_user_id=u AND a.status='published') THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 IF length(trim(coalesce(question,''))) NOT BETWEEN 3 AND 180 OR coalesce(array_length(choices,1),0) NOT BETWEEN 2 AND 5
 OR EXISTS(SELECT 1 FROM unnest(choices) AS c WHERE c IS NULL OR length(trim(c)) NOT BETWEEN 1 AND 80)
 THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 INSERT INTO public.activity_polls(activity_id,author_id,question,options) VALUES(aid,u,trim(question),to_jsonb(choices)) RETURNING id INTO created;
 RETURN created;
END $$;
CREATE OR REPLACE FUNCTION public.vote_activity_poll(poll uuid,choice_index int) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor(); v public.activity_polls%ROWTYPE;
BEGIN
 SELECT * INTO v FROM public.activity_polls WHERE id=poll;
 IF v.id IS NULL OR NOT public.social_allowed(v.activity_id,u) THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 IF choice_index IS NULL OR choice_index<0 OR choice_index>=jsonb_array_length(v.options) THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 INSERT INTO public.activity_poll_votes(poll_id,user_id,choice) VALUES(poll,u,choice_index)
 ON CONFLICT(poll_id,user_id) DO UPDATE SET choice=excluded.choice,voted_at=now();
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.post_activity_announcement(aid uuid,message text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor(); created uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.activities WHERE id=aid AND host_user_id=u AND status='published') THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 IF length(trim(coalesce(message,''))) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 INSERT INTO public.activity_announcements(activity_id,host_id,body) VALUES(aid,u,trim(message)) RETURNING id INTO created;
 RETURN created;
END $$;
CREATE OR REPLACE FUNCTION public.list_activity_social(aid uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor();
BEGIN
 IF NOT public.social_allowed(aid,u) THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 RETURN jsonb_build_object(
 'polls',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'question',p.question,'options',p.options,'myChoice',
 (SELECT v.choice FROM public.activity_poll_votes v WHERE v.poll_id=p.id AND v.user_id=u),
 'counts',(SELECT coalesce(jsonb_agg((SELECT count(*) FROM public.activity_poll_votes v WHERE v.poll_id=p.id AND v.choice=i) ORDER BY i),'[]'::jsonb) FROM generate_series(0,jsonb_array_length(p.options)-1) i)) ORDER BY p.created_at DESC)
 FROM public.activity_polls p WHERE p.activity_id=aid),'[]'::jsonb),
 'announcements',coalesce((SELECT jsonb_agg(jsonb_build_object('id',n.id,'body',n.body,'createdAt',n.created_at) ORDER BY n.created_at DESC) FROM public.activity_announcements n WHERE n.activity_id=aid),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.set_message_reaction(mid uuid,reaction text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor(); aid uuid;
BEGIN
 SELECT activity_id INTO aid FROM public.activity_messages WHERE id=mid;
 IF aid IS NULL OR NOT public.social_allowed(aid,u) THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 IF reaction IS NULL THEN DELETE FROM public.message_reactions WHERE message_id=mid AND user_id=u;
 ELSIF reaction NOT IN ('👍','❤️','😂','🎉','👏') THEN RAISE EXCEPTION 'INVALID_REQUEST';
 ELSE INSERT INTO public.message_reactions VALUES(mid,u,reaction,now()) ON CONFLICT(message_id,user_id) DO UPDATE SET emoji=excluded.emoji,created_at=now();
 END IF;
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.list_message_reactions(aid uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=public.social_actor();
BEGIN
 IF NOT public.social_allowed(aid,u) THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('messageId',x.message_id,'emoji',x.emoji,'count',x.total,'mine',x.mine))
 FROM (SELECT r.message_id,r.emoji,count(*) total,bool_or(r.user_id=u) mine FROM public.message_reactions r JOIN public.activity_messages m ON m.id=r.message_id
 WHERE m.activity_id=aid GROUP BY r.message_id,r.emoji) x),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.social_actor(),public.social_allowed(uuid,uuid),public.set_saved_activity(uuid,boolean),public.list_saved_activity_ids(),public.create_activity_poll(uuid,text,text[]),public.vote_activity_poll(uuid,integer),public.post_activity_announcement(uuid,text),public.list_activity_social(uuid),public.set_message_reaction(uuid,text),public.list_message_reactions(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_saved_activity(uuid,boolean),public.list_saved_activity_ids(),public.create_activity_poll(uuid,text,text[]),public.vote_activity_poll(uuid,integer),public.post_activity_announcement(uuid,text),public.list_activity_social(uuid),public.set_message_reaction(uuid,text),public.list_message_reactions(uuid) TO authenticated;

