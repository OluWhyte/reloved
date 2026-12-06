-- origin_story should be optional — not every donor has a story to share
alter table public.listings
  alter column origin_story drop not null;

-- Default empty string so existing rows are unaffected
alter table public.listings
  alter column origin_story set default '';
