-- READ-OUT OF THE LIVE DATABASE, NOT A MIGRATION.
--
-- What this is: the definition of the GeoZiptag Team register as it exists on the live Supabase project `sohum`,
-- read on 2026-12-13 with read-only catalog queries (pg_get_functiondef, pg_attribute, pg_constraint, pg_indexes,
-- pg_policies, information_schema, storage.buckets). No rows (no team, attendance or photo data) were read.
--
-- Why it is here: the app calls these functions (web/camera.js, `teamCall`) but the repository had no source for
-- them. They were applied to the live project through migrations named geoziptag_shared_register (20261123011147),
-- geoziptag_list_order_fix, geoziptag_list_pin_attempts, geoziptag_week_off_entries and geoziptag_team_sections
-- (20261129115702). supabase/migrations/0002_geoziptag_team_sections.sql is the only one of those in the repository.
--
-- How to use it: as documentation, and as the starting point for a proper migration. Do NOT run it against the live
-- project (everything already exists there). The tables below are reconstructed from the catalog, so column order,
-- comments and the original statements may differ from the migrations that created them. The function bodies are
-- verbatim. Needs the pgcrypto extension (crypt, gen_salt); on Supabase it lives in the `extensions` schema.
--
-- Not covered here: the entitlement tables in schema `geoziptag` (see 0001_geoziptag_entitlements.sql) and the
-- `geoziptag-actions` edge function (see supabase/functions/geoziptag-actions/).

-- ---------------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------------
create table public.geoziptag_teams (
  id uuid not null default gen_random_uuid(),
  code text not null,
  name text not null,
  manager_pin_hash text not null,          -- crypt(pin, gen_salt('bf')); the PIN itself is never stored
  failed_pins integer not null default 0,  -- wrong-PIN counter, see geoziptag_list
  failed_since timestamptz,
  created_at timestamptz not null default now(),
  constraint geoziptag_teams_pkey primary key (id),
  constraint geoziptag_teams_code_key unique (code)
);

create table public.geoziptag_attendance (
  id uuid not null default gen_random_uuid(),
  team_id uuid not null,
  client_ref text not null,                -- the phone's id for the entry; makes a retried send harmless
  employee_id text not null,
  employee_name text,
  action text not null,
  taken_at timestamptz not null,
  local_date text,
  local_time text,
  place text,
  address text,
  lat double precision,
  lon double precision,
  file_name text,
  photo_path text,                         -- path inside the geoziptag-photos bucket: <team id>/<file>
  device text,
  created_at timestamptz not null default now(),
  shift text,
  status text,
  photo_kind text,
  section_name text,
  sub_name text,
  constraint geoziptag_attendance_pkey primary key (id),
  constraint geoziptag_attendance_action_check check (action = any (array['in', 'out', 'weekoff'])),
  constraint geoziptag_attendance_team_id_client_ref_key unique (team_id, client_ref),
  constraint geoziptag_attendance_team_id_fkey foreign key (team_id) references public.geoziptag_teams (id) on delete cascade
);
create index geoziptag_attendance_team_time on public.geoziptag_attendance using btree (team_id, taken_at desc);

-- Row-level security is on for both tables and there are NO policies: the phone cannot read or write the tables
-- directly. All access goes through the SECURITY DEFINER functions below. Table grants (as read): postgres and
-- service_role only (all privileges); anon and authenticated have none.
alter table public.geoziptag_teams enable row level security;
alter table public.geoziptag_attendance enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- Functions (verbatim). All five are SECURITY DEFINER with EXECUTE granted to postgres, anon, authenticated and
-- service_role: any phone with the project's publishable key can call them. The rules (team code, manager PIN,
-- 15-minute lockout after 10 wrong PINs, 200 entries per send) are enforced inside the functions.
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.geoziptag_create_team(p_name text, p_pin text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_name text := left(trim(coalesce(p_name, '')), 60);
  v_prefix text := upper(left(regexp_replace(coalesce(p_name, ''), '[^A-Za-z]', '', 'g') || 'TEAM', 4));
  v_code text;
begin
  if length(v_name) < 2 then raise exception 'Team name is too short'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'The manager PIN must be 6 digits'; end if;
  loop
    v_code := v_prefix || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from geoziptag_teams where code = v_code);
  end loop;
  insert into geoziptag_teams (code, name, manager_pin_hash) values (v_code, v_name, crypt(p_pin, gen_salt('bf')));
  return json_build_object('code', v_code, 'name', v_name, 'team', (select id from geoziptag_teams where code = v_code));
end $function$;

CREATE OR REPLACE FUNCTION public.geoziptag_join(p_code text)
 RETURNS json
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select json_build_object('code', code, 'name', name, 'team', id) from geoziptag_teams where code = upper(trim(p_code));
$function$;

CREATE OR REPLACE FUNCTION public.geoziptag_list(p_code text, p_pin text, p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_employee text DEFAULT NULL::text, p_limit integer DEFAULT 500)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_team geoziptag_teams;
begin
  select * into v_team from geoziptag_teams where code = upper(trim(p_code));
  if v_team.id is null then return json_build_object('error', 'Unknown team code'); end if;
  if v_team.failed_pins >= 10 and v_team.failed_since > now() - interval '15 minutes' then
    return json_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.');
  end if;
  if v_team.manager_pin_hash <> crypt(coalesce(p_pin, ''), v_team.manager_pin_hash) then
    update geoziptag_teams set failed_pins = case when failed_since > now() - interval '15 minutes' then failed_pins + 1 else 1 end,
                               failed_since = case when failed_since > now() - interval '15 minutes' then failed_since else now() end
    where id = v_team.id;
    return json_build_object('error', 'Wrong manager PIN');
  end if;
  update geoziptag_teams set failed_pins = 0, failed_since = null where id = v_team.id and failed_pins > 0;
  return json_build_object('team', v_team.name, 'code', v_team.code, 'rows', coalesce((
    select json_agg(row_to_json(a) order by a.time desc) from (
      select employee_id as id, employee_name as name, action, taken_at as time, local_date as date, local_time as clock,
             place, address, lat, lon, file_name as file, photo_path as photo, device, shift, status, photo_kind as source,
             section_name as section, sub_name as sub
      from geoziptag_attendance
      where team_id = v_team.id
        and (p_from is null or taken_at >= p_from) and (p_to is null or taken_at < p_to)
        and (coalesce(p_employee, '') = '' or employee_id = upper(trim(p_employee)))
      order by taken_at desc
      limit least(greatest(coalesce(p_limit, 500), 1), 5000)
    ) a), '[]'::json));
end $function$;

CREATE OR REPLACE FUNCTION public.geoziptag_submit(p_code text, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_team uuid;
  v_count int;
begin
  select id into v_team from geoziptag_teams where code = upper(trim(p_code));
  if v_team is null then raise exception 'Unknown team code'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 200 then raise exception 'Send 1 to 200 entries'; end if;
  insert into geoziptag_attendance (team_id, client_ref, employee_id, employee_name, action, taken_at, local_date, local_time,
                                    place, address, lat, lon, file_name, photo_path, device, shift, status, photo_kind,
                                    section_name, sub_name)
  select v_team, left(r->>'ref', 64), left(upper(r->>'id'), 40), left(r->>'name', 80), r->>'action', (r->>'time')::timestamptz,
         left(r->>'date', 20), left(r->>'clock', 20),
         case when r->>'action' = 'weekoff' then null else left(r->>'place', 160) end,
         case when r->>'action' = 'weekoff' then null else left(r->>'address', 300) end,
         case when r->>'action' = 'weekoff' then null else (r->>'lat')::double precision end,
         case when r->>'action' = 'weekoff' then null else (r->>'lon')::double precision end,
         left(r->>'file', 120),
         case when r->>'photo' like v_team::text || '/%' then left(r->>'photo', 120) end, left(r->>'device', 80),
         left(r->>'shift', 20), left(r->>'status', 40), left(r->>'source', 20),
         nullif(left(trim(r->>'section_name'), 60), ''), nullif(left(trim(r->>'sub_name'), 60), '')
  from jsonb_array_elements(p_rows) r
  where coalesce(r->>'ref', '') <> '' and coalesce(r->>'id', '') <> '' and r->>'action' in ('in', 'out', 'weekoff')
  on conflict (team_id, client_ref) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $function$;

CREATE OR REPLACE FUNCTION public.geoziptag_team_folder(p_folder text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from geoziptag_teams where id::text = p_folder);
$function$;

-- ---------------------------------------------------------------------------------------------------------------
-- Photo storage (as read)
-- ---------------------------------------------------------------------------------------------------------------
-- Bucket `geoziptag-photos`: public = true, file size limit 1048576 bytes (1 MB), allowed type image/jpeg only.
-- NOTE for the owner: a PUBLIC bucket means anyone who has a photo's full URL can open it without a PIN. The file
-- paths contain the team's random id (<team id>/<file>), so they cannot be listed from the app, but they are not
-- protected by the manager PIN. Compare with the wording of web/privacy.html before relying on "only the manager".
--
-- The one policy on storage.objects that mentions GeoZiptag (anyone with the publishable key may upload into the
-- folder of an existing team; there is no read, update or delete policy for it):
--   create policy "geoziptag photos: add to a team folder" on storage.objects for insert to anon, authenticated
--     with check (bucket_id = 'geoziptag-photos' and public.geoziptag_team_folder((storage.foldername(name))[1]));
