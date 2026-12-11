-- Owner-only images until public profile avatar access is approved by product/privacy owners.
BEGIN;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('vibin-avatars','vibin-avatars',false,1000000,ARRAY['image/jpeg'])
ON CONFLICT(id) DO NOTHING;
CREATE POLICY vibin_avatar_owner_read ON storage.objects FOR SELECT TO authenticated
USING(bucket_id='vibin-avatars' AND name=(select auth.uid())::text||'/avatar.jpg' AND public.is_eligible_active_user());
CREATE POLICY vibin_avatar_owner_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK(bucket_id='vibin-avatars' AND name=(select auth.uid())::text||'/avatar.jpg' AND public.is_eligible_active_user());
CREATE POLICY vibin_avatar_owner_update ON storage.objects FOR UPDATE TO authenticated
USING(bucket_id='vibin-avatars' AND name=(select auth.uid())::text||'/avatar.jpg' AND public.is_eligible_active_user())
WITH CHECK(bucket_id='vibin-avatars' AND name=(select auth.uid())::text||'/avatar.jpg' AND public.is_eligible_active_user());
CREATE POLICY vibin_avatar_owner_delete ON storage.objects FOR DELETE TO authenticated
USING(bucket_id='vibin-avatars' AND name=(select auth.uid())::text||'/avatar.jpg' AND public.is_eligible_active_user());
COMMIT;
