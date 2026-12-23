-- GeoZipTag property links: all the photos of one property open from one link.
--
-- FILE ONLY. Apply it to the live project only on the owner's word, before the edge function geoziptag-property is
-- deployed and before the web update that uses it goes live.
-- Rollback: supabase/rollbacks/0005_geoziptag_property_links.down.sql
--
-- What it adds, all new and apart from the attendance register (geoziptag_teams, geoziptag_attendance and the bucket
-- geoziptag-photos are not touched):
--   * a PRIVATE bucket geoziptag-properties: no storage policy at all, so only the edge function can add, read or delete
--   * geoziptag.properties and geoziptag.property_photos: row security on, no policy
--   * public.geoziptag_property_*: the only way in, callable by the server key alone (not by the app's public key)
--
-- A property is a row of its own, so an area, a map view or a "sold / rented out" status can be added later as columns
-- without changing the links already sent. None of that is here.
-- Only hashes of the link and of the owner's key are kept: reading these tables does not give anyone a working link.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('geoziptag-properties', 'geoziptag-properties', false, 1572864, array['image/jpeg']);

create table geoziptag.properties (
  id            uuid primary key default gen_random_uuid(),
  link_hash     text not null unique check (link_hash ~ '^[0-9a-f]{64}$'),   -- sha256 of the secret in the link
  owner_hash    text not null check (owner_hash ~ '^[0-9a-f]{64}$'),         -- sha256 of the key kept on the maker's phone
  title         text not null default '' check (char_length(title) <= 90),
  place         text not null default '' check (char_length(place) <= 240),
  lat           double precision check (lat between -90 and 90),
  lon           double precision check (lon between -180 and 180),
  created_at    timestamptz not null default now(),
  published_at  timestamptz,                                                 -- null while the photos are still being sent
  expires_at    timestamptz not null default now() + interval '90 days',
  check ((lat is null) = (lon is null))
);
create index properties_expires_idx on geoziptag.properties (expires_at);
create index properties_drafts_idx on geoziptag.properties (created_at) where published_at is null;

create table geoziptag.property_photos (
  id           uuid primary key default gen_random_uuid(),                   -- also the file name
  property_id  uuid not null references geoziptag.properties (id) on delete cascade,
  position     smallint not null check (position between 0 and 11),          -- at most 12 photos
  bytes        integer not null check (bytes between 1 and 1572864),
  width        integer not null check (width between 1 and 8000),
  height       integer not null check (height between 1 and 8000),
  taken_at     timestamptz,
  stored       boolean not null default false,
  unique (property_id, position)
);

alter table geoziptag.properties      enable row level security;
alter table geoziptag.property_photos enable row level security;
revoke all on geoziptag.properties, geoziptag.property_photos from public;

-- Starts a property. Limits: 20 a day from one phone, 100 a day from one network (Indian mobile networks share addresses
-- between many phones). p_phone and p_network are keyed hashes made by the edge function; no address is stored.
create function public.geoziptag_property_create(
  p_link text, p_owner text, p_title text, p_place text, p_lat double precision, p_lon double precision,
  p_phone text, p_network text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today timestamptz := date_trunc('day', now());
  used integer;
  made geoziptag.properties;
begin
  insert into geoziptag.rate_counters as c (bucket, window_start, count) values ('property-network|' || p_network, today, 1)
    on conflict (bucket, window_start) do update set count = c.count + 1 returning count into used;
  if used > 100 then return jsonb_build_object('error', 'Too many links were made from this network today. Try again tomorrow.'); end if;
  insert into geoziptag.rate_counters as c (bucket, window_start, count) values ('property-phone|' || p_phone, today, 1)
    on conflict (bucket, window_start) do update set count = c.count + 1 returning count into used;
  if used > 20 then return jsonb_build_object('error', 'You have made 20 links today. Try again tomorrow.'); end if;

  insert into geoziptag.properties (link_hash, owner_hash, title, place, lat, lon)
    values (p_link, p_owner, coalesce(p_title, ''), coalesce(p_place, ''), p_lat, p_lon) returning * into made;
  return jsonb_build_object('id', made.id, 'expires_at', made.expires_at);
end $$;

-- Keeps a place for one photo and says where its file goes. Asking again for the same position (a retry) gives the same place.
-- All property photos together may use 500 MB, half of the free plan's file space.
create function public.geoziptag_property_photo(
  p_link text, p_owner text, p_position integer, p_bytes integer, p_width integer, p_height integer, p_taken timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  home geoziptag.properties;
  photo geoziptag.property_photos;
begin
  select * into home from geoziptag.properties
    where link_hash = p_link and owner_hash = p_owner and published_at is null and expires_at > now();
  if home.id is null then return jsonb_build_object('error', 'This link is not open for photos.'); end if;
  if p_position not between 0 and 11 then return jsonb_build_object('error', 'A link holds at most 12 photos.'); end if;
  perform pg_advisory_xact_lock(hashtext('geoziptag-property-space'));
  if (select coalesce(sum(bytes), 0) from geoziptag.property_photos
      where not (property_id = home.id and position = p_position)) + p_bytes > 500 * 1024 * 1024 then
    return jsonb_build_object('error', 'The online photo space is full right now. Please try again another day.');
  end if;
  insert into geoziptag.property_photos as p (property_id, position, bytes, width, height, taken_at)
    values (home.id, p_position, p_bytes, p_width, p_height, p_taken)
    on conflict (property_id, position) do update
      set bytes = excluded.bytes, width = excluded.width, height = excluded.height, taken_at = excluded.taken_at, stored = false
    returning * into photo;
  return jsonb_build_object('photo', photo.id, 'path', home.id || '/' || photo.id || '.jpg');
end $$;

-- The file is in the bucket.
create function public.geoziptag_property_stored(p_photo uuid) returns jsonb
language sql security definer set search_path = '' as $$
  with done as (update geoziptag.property_photos set stored = true where id = p_photo returning 1)
  select jsonb_build_object('stored', count(*)) from done;
$$;

-- Opens the link, only when every photo the phone meant to send has arrived.
create function public.geoziptag_property_publish(p_link text, p_owner text, p_photos integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  home geoziptag.properties;
  arrived integer;
begin
  select * into home from geoziptag.properties
    where link_hash = p_link and owner_hash = p_owner and expires_at > now() for update;
  if home.id is null then return jsonb_build_object('error', 'This link no longer exists.'); end if;
  select count(*) into arrived from geoziptag.property_photos where property_id = home.id and stored;
  if arrived < 1 or arrived <> p_photos then return jsonb_build_object('error', 'Some photos have not arrived. Try again.'); end if;
  update geoziptag.properties set published_at = coalesce(published_at, now()) where id = home.id;
  return jsonb_build_object('photos', arrived, 'expires_at', home.expires_at);
end $$;

-- What someone with the link sees. Unknown, unfinished, deleted and expired links all answer null.
create function public.geoziptag_property_view(p_link text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', h.title, 'place', h.place, 'lat', h.lat, 'lon', h.lon, 'expires_at', h.expires_at,
    'photos', (select jsonb_agg(jsonb_build_object('path', h.id || '/' || p.id || '.jpg', 'width', p.width, 'height', p.height,
                                                   'taken_at', p.taken_at) order by p.position)
               from geoziptag.property_photos p where p.property_id = h.id and p.stored))
  from geoziptag.properties h
  where h.link_hash = p_link and h.published_at is not null and h.expires_at > now();
$$;

-- The maker deletes the link: it stops working at once; its files go in the clean-up that follows.
create function public.geoziptag_property_delete(p_link text, p_owner text) returns jsonb
language sql security definer set search_path = '' as $$
  with gone as (update geoziptag.properties set expires_at = now(), published_at = null
                where link_hash = p_link and owner_hash = p_owner returning id)
  select jsonb_build_object('deleted', count(*)) from gone;
$$;

-- Clean-up in two steps, so a file is never forgotten: first list what is over (expired, deleted, or never finished
-- within a day), then, once the files are gone from the bucket, forget the rows.
create function public.geoziptag_property_over(p_limit integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id,
    'paths', (select coalesce(jsonb_agg(o.id || '/' || p.id || '.jpg'), '[]'::jsonb) from geoziptag.property_photos p where p.property_id = o.id))), '[]'::jsonb)
  from (select id from geoziptag.properties
        where expires_at <= now() or (published_at is null and created_at < now() - interval '1 day')
        order by expires_at limit least(p_limit, 50)) o;
$$;
create function public.geoziptag_property_forget(p_ids uuid[]) returns jsonb
language sql security definer set search_path = '' as $$
  with gone as (delete from geoziptag.properties
                where id = any (p_ids) and (expires_at <= now() or (published_at is null and created_at < now() - interval '1 day'))
                returning 1)
  select jsonb_build_object('forgotten', count(*)) from gone;
$$;

-- Server key only. The app's public key (anon) and signed-in users cannot call any of these.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('geoziptag_property_create', 'geoziptag_property_photo',
             'geoziptag_property_stored', 'geoziptag_property_publish', 'geoziptag_property_view',
             'geoziptag_property_delete', 'geoziptag_property_over', 'geoziptag_property_forget')
  loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon, authenticated', f);
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;
end $$;
