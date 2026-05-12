-- ----------------------------------------------------------------------------
-- STORAGE: logos públicos por workspace (path: "{workspace_id}/nome.ext")
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, "public", file_size_limit, allowed_mime_types)
VALUES (
  'workspace-logos',
  'workspace-logos',
  TRUE,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "workspace_logos_select_public" ON storage.objects;
DROP POLICY IF EXISTS "workspace_logos_insert_admins" ON storage.objects;
DROP POLICY IF EXISTS "workspace_logos_update_admins" ON storage.objects;
DROP POLICY IF EXISTS "workspace_logos_delete_admins" ON storage.objects;

CREATE POLICY "workspace_logos_select_public"
ON storage.objects FOR SELECT
TO PUBLIC
USING (bucket_id = 'workspace-logos');

CREATE POLICY "workspace_logos_insert_admins"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'workspace-logos'
  AND auth.uid() IS NOT NULL
  AND split_part(name, '/', 2) <> ''
  AND split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  AND public.is_workspace_admin((split_part(name, '/', 1))::uuid)
);

CREATE POLICY "workspace_logos_update_admins"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'workspace-logos'
  AND split_part(name, '/', 2) <> ''
  AND split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  AND public.is_workspace_admin((split_part(name, '/', 1))::uuid)
)
WITH CHECK (
  bucket_id = 'workspace-logos'
);

CREATE POLICY "workspace_logos_delete_admins"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'workspace-logos'
  AND split_part(name, '/', 2) <> ''
  AND split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  AND public.is_workspace_admin((split_part(name, '/', 1))::uuid)
);
