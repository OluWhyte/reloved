-- ============================================================
-- Migration: Create listings image storage bucket
--
-- Public bucket — uploaded images are publicly readable via URL.
-- Write access is restricted to authenticated users via RLS.
-- File size and type validation happens on the client + API layer.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listings',
  'listings',
  true,
  3145728, -- 3 MB per file
  array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

-- Authenticated users can upload to their own folder (listings/{user_id}/*)
create policy "listings storage: auth upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'listings'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Anyone can read public listing images
create policy "listings storage: public read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'listings');

-- Users can delete their own uploads
create policy "listings storage: owner delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'listings'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
