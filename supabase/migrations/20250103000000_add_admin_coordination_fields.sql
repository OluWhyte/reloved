-- ============================================================
-- Migration: add admin coordination fields to claims
--
-- Adds columns to support the manual admin coordination flow:
-- - arranged_date: when donor + recipient agreed to handover
-- - admin_notes: free-form notes from admin calls/coordination
-- - recipient_phone: recipient's phone (for quick access without join)
-- ============================================================

alter table public.claims
  add column if not exists arranged_date date,
  add column if not exists admin_notes text,
  add column if not exists recipient_phone text;

-- Index for filtering by arranged date (admin needs to find overdue claims)
create index if not exists claims_arranged_date_idx on public.claims(arranged_date)
  where arranged_date is not null;
