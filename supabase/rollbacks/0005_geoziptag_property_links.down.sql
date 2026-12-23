-- Undoes 0005: every property link stops working and its rows are gone.
-- Empty the bucket geoziptag-properties first (Dashboard, Storage): Supabase refuses to drop files by SQL, and the last
-- statement fails while the bucket still holds any. The attendance register is not touched.
drop function if exists public.geoziptag_property_create(text, text, text, text, double precision, double precision, text, text);
drop function if exists public.geoziptag_property_photo(text, text, integer, integer, integer, integer, timestamptz);
drop function if exists public.geoziptag_property_stored(uuid);
drop function if exists public.geoziptag_property_publish(text, text, integer);
drop function if exists public.geoziptag_property_view(text);
drop function if exists public.geoziptag_property_delete(text, text);
drop function if exists public.geoziptag_property_over(integer);
drop function if exists public.geoziptag_property_forget(uuid[]);
drop table if exists geoziptag.property_photos;
drop table if exists geoziptag.properties;
delete from geoziptag.rate_counters where bucket like 'property-%';
delete from storage.buckets where id = 'geoziptag-properties';
