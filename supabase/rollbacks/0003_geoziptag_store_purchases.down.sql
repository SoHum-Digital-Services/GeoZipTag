-- Rollback of 0003_geoziptag_store_purchases.sql: drops the two purchase tables (purchase records, places and the
-- encrypted tokens are lost; entitlements with source 'store' stay but can no longer be re-checked with Google).
-- Kept outside supabase/migrations/ on purpose (see 0001's note).
drop table if exists geoziptag.store_places;
drop table if exists geoziptag.store_purchases;
