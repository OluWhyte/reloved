-- Make donor_id nullable to allow guest listings (no account needed)
alter table public.listings alter column donor_id drop not null;
-- Allow anon role to insert listings (needed for guest listings)
grant insert on public.listings to anon;
