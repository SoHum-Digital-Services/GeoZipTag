-- GeoZipTag paid Pro through Google Play (contract GEOZIPTAG_ENTITLEMENT_SHAPE 0.2, section 9).
--
-- FILE ONLY. Review it, apply it to a branch database first, and apply it to the live project only on the
-- owner's word. Nothing in this repository applies it. ADDITIVE: it creates two tables and their indexes in the
-- existing `geoziptag` schema (made by 0001) and changes nothing that exists. Rollback: ../rollbacks/0003_*.down.sql.
--
-- store_purchases: one row per Play purchase. The purchase token is a credential for Google's API: it is kept only
--   here, only encrypted (AES-GCM, key = function secret GEOZIPTAG_PURCHASE_KEY), only so the daily check can ask
--   Google again, and the column is set to null when the last install holding a place ends. It is never returned,
--   logged or shown. token_hash is a keyed hash (HMAC with GEOZIPTAG_CODE_PEPPER) used to find a purchase; the
--   console's purchase_ref is its first 12 hex characters.
-- store_places: the two places of a purchase, one 'phone' and one 'tablet'. A place is held while released_at is null.
--   The partial unique indexes make "at most one install per place" and "an install holds at most one place per
--   purchase" true in the database, not only in the code.
-- No account id, name, e-mail, card or Google account data is stored.

create table geoziptag.store_purchases (
  id                uuid primary key default gen_random_uuid(),
  platform          text not null check (platform in ('google')),
  product_id        text not null check (char_length(product_id) between 1 and 120),
  token_hash        text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  purchase_ref      text not null check (purchase_ref ~ '^[0-9a-f]{12}$'),
  token_enc         text check (char_length(token_enc) <= 16384),
  state             text not null check (state in ('purchased', 'voided')),
  checked_at        timestamptz not null,
  voided_at         timestamptz,
  token_deleted_at  timestamptz,
  created_at        timestamptz not null default now(),
  check ((state = 'voided') = (voided_at is not null)),
  check (token_enc is null or token_deleted_at is null)
);

create table geoziptag.store_places (
  id              uuid primary key default gen_random_uuid(),
  purchase_id     uuid not null references geoziptag.store_purchases (id),
  device_class    text not null check (device_class in ('phone', 'tablet')),
  install_id      text not null check (char_length(install_id) between 1 and 80),
  entitlement_id  uuid not null references geoziptag.entitlements (id),
  held_at         timestamptz not null,
  released_at     timestamptz,
  release_reason  text check (release_reason in ('moved', 'voided', 'revoked')),
  check ((released_at is null) = (release_reason is null))
);

create unique index store_places_slot_idx on geoziptag.store_places (purchase_id, device_class) where released_at is null;
create unique index store_places_install_idx on geoziptag.store_places (purchase_id, install_id) where released_at is null;
create index store_places_holder_idx on geoziptag.store_places (install_id) where released_at is null;
create index store_places_entitlement_idx on geoziptag.store_places (entitlement_id);
create index store_purchases_ref_idx on geoziptag.store_purchases (purchase_ref);

-- Same deny-all posture as 0001: RLS on, no policy, no privilege for public, anon or authenticated.
alter table geoziptag.store_purchases enable row level security;
alter table geoziptag.store_places    enable row level security;

revoke all on geoziptag.store_purchases from public;
revoke all on geoziptag.store_places from public;

do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on geoziptag.store_purchases from %I', r);
      execute format('revoke all on geoziptag.store_places from %I', r);
    end if;
  end loop;
end
$$;
