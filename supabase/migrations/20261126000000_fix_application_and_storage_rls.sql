-- ==============================================================================
-- FIX CAREERS APPLICATION & RESUME UPLOAD ROW-LEVEL SECURITY (RLS) POLICIES
-- Project: lxlkxbrtvnapqhoanarp
-- ==============================================================================

-- 1. Ensure storage buckets exist and are public for media
INSERT INTO storage.buckets (id, name, public)
VALUES ('public-media', 'public-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public)
VALUES ('application-documents', 'application-documents', false)
ON CONFLICT (id) DO NOTHING;

-- 2. Allow public/anonymous visitors to upload resumes into storage
DROP POLICY IF EXISTS "allow_anon_upload_public_media" ON storage.objects;
CREATE POLICY "allow_anon_upload_public_media"
ON storage.objects FOR INSERT
TO public
WITH CHECK (bucket_id = 'public-media');

DROP POLICY IF EXISTS "allow_anon_upload_application_documents" ON storage.objects;
CREATE POLICY "allow_anon_upload_application_documents"
ON storage.objects FOR INSERT
TO public
WITH CHECK (bucket_id = 'application-documents');

-- 3. Allow public to read public-media objects (images, videos, documents)
DROP POLICY IF EXISTS "allow_anon_select_public_media" ON storage.objects;
CREATE POLICY "allow_anon_select_public_media"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'public-media');

-- 4. Allow authenticated admins full access to application documents
DROP POLICY IF EXISTS "application_documents_admin_all" ON storage.objects;
CREATE POLICY "application_documents_admin_all"
ON storage.objects FOR ALL
TO authenticated
USING (bucket_id = 'application-documents')
WITH CHECK (bucket_id = 'application-documents');

-- 5. Allow candidates (public) to submit their applications into the Application table
DROP POLICY IF EXISTS "application_public_insert" ON "public"."Application";
CREATE POLICY "application_public_insert"
ON "public"."Application" FOR INSERT
TO public
WITH CHECK (true);

-- 6. Ensure admins have full access to read, update, and delete applications
DROP POLICY IF EXISTS "application_admin_all" ON "public"."Application";
CREATE POLICY "application_admin_all"
ON "public"."Application" FOR ALL
TO authenticated
USING (true)
WITH CHECK (true);
