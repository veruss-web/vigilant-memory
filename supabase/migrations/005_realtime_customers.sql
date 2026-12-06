-- Migration 005 — realtime for customers (OPTIONAL).
-- A customer order ("Pesanan Pelanggan" in Kasir) is the menu + quantity written in the customer's notes, so a customer added or edited
-- on another device should reach the cashier's screen without a reload. Supabase Realtime only streams tables that are in the
-- `supabase_realtime` publication; this adds `customers`.
-- Without this migration nothing breaks: the app re-reads the customers whenever the tab regains focus (same as the catalog).
-- Row-level security is NOT touched: a client still only receives rows its policies allow (owner_id = auth.uid()).
-- Idempotent: safe to run more than once. No data and no policy is changed.

do $$
begin
 if not exists (
  select 1 from pg_publication_tables
  where pubname='supabase_realtime' and schemaname='public' and tablename='customers'
 ) then
  alter publication supabase_realtime add table public.customers;
 end if;
end $$;
