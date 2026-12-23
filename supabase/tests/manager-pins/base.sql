-- The shared register as it stood live before 0006, for a throwaway local database. Read from the live project's
-- definitions on 2026-12-23 (they are not in the migrations: the first ones were applied before this folder existed).
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
create extension pgcrypto with schema extensions;
grant usage, create on schema public to postgres; grant usage on schema extensions, public to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated, service_role;
grant anon, authenticated, service_role to postgres;
do $$ begin execute format('grant create on database %I to postgres', current_database()); end $$;
set role postgres;

create table public.geoziptag_teams (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, manager_pin_hash text not null,
  failed_pins integer not null default 0, failed_since timestamptz, created_at timestamptz not null default now());
create table public.geoziptag_attendance (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.geoziptag_teams (id) on delete cascade,
  client_ref text not null, employee_id text not null, employee_name text, action text not null check (action in ('in', 'out', 'weekoff')),
  taken_at timestamptz not null, local_date text, local_time text, place text, address text, lat double precision, lon double precision,
  file_name text, photo_path text, device text, created_at timestamptz not null default now(), shift text, status text, photo_kind text,
  unique (team_id, client_ref));
create index geoziptag_attendance_team_time on public.geoziptag_attendance (team_id, taken_at desc);
alter table public.geoziptag_teams enable row level security;
alter table public.geoziptag_attendance enable row level security;

create function public.geoziptag_join(p_code text) returns json language sql security definer set search_path to 'public' as $function$
  select json_build_object('code', code, 'name', name, 'team', id) from geoziptag_teams where code = upper(trim(p_code));
$function$;

create function public.geoziptag_create_team(p_name text, p_pin text) returns json
 language plpgsql security definer set search_path to 'public', 'extensions' as $function$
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
