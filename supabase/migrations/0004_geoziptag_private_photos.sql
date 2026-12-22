-- GeoZipTag team register: photos are private.
--
-- FILE ONLY. Apply it to the live project only on the owner's word, and only AFTER
--   1. the edge function geoziptag-photos is deployed, and
--   2. the web update that asks it for photo links is live (older versions show entries without their photos).
-- Rollback: supabase/rollbacks/0004_geoziptag_private_photos.down.sql
--
-- What it does: the bucket stops answering public links. Existing photos stay where they are. Sending photos does
-- not change: that is allowed by the existing "add to a team folder" policy, which applies to private buckets too.
-- No read policy is added on purpose: photos are read only through links signed by geoziptag-photos.

update storage.buckets set public = false where id = 'geoziptag-photos';
