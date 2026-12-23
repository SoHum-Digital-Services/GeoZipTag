-- GeoZiptag team register: an organisation name on each team, and a PIN for each manager.
--
-- FILE ONLY. Try it on a branch or local database first; apply it to the live project only on the owner's word.
-- Rollback: supabase/rollbacks/0006_geoziptag_manager_pins.down.sql
-- (0005 is the property links migration, on its own branch. Neither needs the other.)
--
-- Only adds. No existing table, row or function is changed, so app versions already on phones keep calling
-- geoziptag_create_team / join / submit / list exactly as before. 0007 (at launch) then makes geoziptag_list, which
-- older apps use, keep the record too.
--
-- Who is who:
--   The OWNER is whoever started the team. The owner signs in with the team code and the team's own PIN
--   (geoziptag_teams.manager_pin_hash, the PIN that exists today) and an empty manager ID.
--   A MANAGER signs in with the team code, a manager ID and their own PIN. Only the owner adds or removes managers.
-- A refusal is answered as {"error": "..."} and not raised, so that wrong tries are counted (a raise would undo that).

-- Its own record, not a word on the team: several teams of one organisation can point at the same row later.
create table geoziptag.organisations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  created_at  timestamptz not null default now()
);

-- What is new about a team. A team without a row here (every team made before this) has no organisation name yet,
-- and its owner has not changed the PIN that others may know.
create table geoziptag.register_teams (
  team_id               uuid primary key references public.geoziptag_teams (id) on delete cascade,
  organisation_id       uuid references geoziptag.organisations (id),
  owner_pin_changed_at  timestamptz
);

create table geoziptag.register_managers (
  id              uuid primary key default gen_random_uuid(),
  team_id         uuid not null references public.geoziptag_teams (id) on delete cascade,
  manager_id      text not null check (manager_id ~ '^[A-Z0-9][A-Z0-9._-]{0,19}$' and manager_id <> 'OWNER'),
  name            text not null check (char_length(name) between 2 and 60),
  pin_hash        text,                  -- emptied when the manager is removed
  pin_changed_at  timestamptz,           -- when the manager last chose the PIN; empty while it is the one the owner gave
  failed_pins     integer not null default 0,
  failed_since    timestamptz,
  created_at      timestamptz not null default now(),
  removed_at      timestamptz,
  check ((pin_hash is null) = (removed_at is not null))
);
create unique index register_managers_active_idx on geoziptag.register_managers (team_id, manager_id) where removed_at is null;

-- The owner's record: who opened or exported the register, and changes to the managers. No PIN, no employee data.
create table geoziptag.register_record (
  id          bigint generated always as identity primary key,
  team_id     uuid not null references public.geoziptag_teams (id) on delete cascade,
  manager     uuid references geoziptag.register_managers (id) on delete cascade,   -- empty: the owner
  action      text not null check (action in ('open', 'export', 'add', 'remove', 'new_pin', 'change_pin', 'organisation')),
  about       text check (char_length(about) <= 100),   -- the manager added, removed or given a PIN; or the new name
  entries     integer,                                  -- how many entries were exported
  at          timestamptz not null default now()
);
create index register_record_team_idx on geoziptag.register_record (team_id, at desc);
create index register_record_at_idx on geoziptag.register_record (at);

-- Scrambles internet addresses, so wrong tries can be counted per connection without keeping the address.
create table geoziptag.register_key (
  one  boolean primary key default true check (one),
  key  bytea not null
);
insert into geoziptag.register_key (key) values (extensions.gen_random_bytes(32));

alter table geoziptag.organisations      enable row level security;
alter table geoziptag.register_teams     enable row level security;
alter table geoziptag.register_managers  enable row level security;
alter table geoziptag.register_record    enable row level security;
alter table geoziptag.register_key       enable row level security;
revoke all on geoziptag.organisations, geoziptag.register_teams, geoziptag.register_managers, geoziptag.register_record,
  geoziptag.register_key from public;

-- ---- inside pieces (the geoziptag schema is not reachable from outside) ----

-- The counter for one internet connection, or nothing when the address is not known. An IPv6 home or phone has a whole
-- /64 of addresses, so that counts as one.
create function geoziptag.register_network(p_address text) returns text
 language plpgsql stable set search_path to ''
as $function$
declare
  v_address inet;
begin
  begin
    v_address := nullif(trim(p_address), '')::inet;
  exception when others then
    return null;
  end;
  if v_address is null then return null; end if;
  if pg_catalog.family(v_address) = 6 then v_address := pg_catalog.network(pg_catalog.set_masklen(v_address, 64)); end if;
  return 'register-network|' || (select encode(extensions.hmac(pg_catalog.host(v_address)::bytea, key, 'sha256'), 'hex') from geoziptag.register_key);
end $function$;

-- The address of whoever is calling, as the API gateway passes it on.
create function geoziptag.register_caller() returns text
 language sql stable set search_path to ''
as $function$
  select coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1))
  from (select nullif(current_setting('request.headers', true), '')::json as h) headers;
$function$;

-- The one place that checks a PIN. Answers {"error"} or who signed in.
-- Ten wrong tries in 15 minutes lock that manager ID (or the owner) only. Thirty from one connection, over all IDs and
-- teams, stop that connection for the rest of the 15 minutes.
create function geoziptag.register_signin(p_code text, p_manager text, p_pin text, p_address text) returns jsonb
 language plpgsql set search_path to ''
as $function$
declare
  v_team public.geoziptag_teams;
  v_manager geoziptag.register_managers;
  v_id text := upper(trim(coalesce(p_manager, '')));
  v_owner boolean := v_id = '';
  v_bucket text := geoziptag.register_network(p_address);
  v_window timestamptz := date_bin('15 minutes', now(), 'epoch'::timestamptz);
  v_hash text;
  v_failed integer;
  v_since timestamptz;
begin
  if (select count >= 30 from geoziptag.rate_counters where bucket = v_bucket and window_start = v_window) then
    return jsonb_build_object('error', 'Too many wrong PINs from this internet connection. Try again in 15 minutes.');
  end if;
  select * into v_team from public.geoziptag_teams where code = upper(trim(p_code));
  if v_team.id is null then return jsonb_build_object('error', 'Unknown team code'); end if;

  -- The row is held while the PIN is checked, so tries sent at the same moment are counted one by one.
  if v_owner then
    select * into v_team from public.geoziptag_teams where id = v_team.id for no key update;
    v_hash := v_team.manager_pin_hash; v_failed := v_team.failed_pins; v_since := v_team.failed_since;
  else
    select * into v_manager from geoziptag.register_managers
      where team_id = v_team.id and manager_id = v_id and removed_at is null for no key update;
    v_hash := v_manager.pin_hash; v_failed := v_manager.failed_pins; v_since := v_manager.failed_since;
  end if;

  if v_failed >= 10 and v_since > now() - interval '15 minutes' then
    return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.');
  end if;

  -- An unknown manager ID takes as long as a wrong PIN and gets the same answer.
  if extensions.crypt(coalesce(p_pin, ''), coalesce(v_hash, extensions.gen_salt('bf'))) is distinct from v_hash then
    if v_bucket is not null then
      delete from geoziptag.rate_counters where bucket like 'register-network|%' and window_start < now() - interval '1 day';
      insert into geoziptag.rate_counters as c (bucket, window_start, count) values (v_bucket, v_window, 1)
        on conflict (bucket, window_start) do update set count = c.count + 1;
    end if;
    if v_since > now() - interval '15 minutes' then v_failed := v_failed + 1; else v_failed := 1; v_since := now(); end if;
    if v_owner then
      update public.geoziptag_teams set failed_pins = v_failed, failed_since = v_since where id = v_team.id;
      return jsonb_build_object('error', 'Wrong PIN. If the owner gave you a manager ID, type it too.');
    end if;
    update geoziptag.register_managers set failed_pins = v_failed, failed_since = v_since where id = v_manager.id;
    return jsonb_build_object('error', 'Wrong manager ID or PIN');
  end if;

  if v_owner then
    update public.geoziptag_teams set failed_pins = 0, failed_since = null where id = v_team.id and failed_pins > 0;
  else
    update geoziptag.register_managers set failed_pins = 0, failed_since = null where id = v_manager.id and failed_pins > 0;
  end if;
  return jsonb_build_object('team', v_team.id, 'name', v_team.name, 'code', v_team.code,
    'manager', v_manager.id, 'owner', v_owner,
    'who', case when v_owner then 'Owner' else v_manager.name end, 'manager_id', v_manager.manager_id,
    'change_pin', case when v_owner then not exists (select 1 from geoziptag.register_teams where team_id = v_team.id and owner_pin_changed_at is not null)
                       else v_manager.pin_changed_at is null end);
end $function$;

-- Writes one line of the record. Changing the period or a filter opens the register again: within 10 minutes that is
-- one opening. Lines older than a year are dropped.
create function geoziptag.register_note(p_who jsonb, p_action text, p_about text default null, p_entries integer default null) returns void
 language plpgsql set search_path to ''
as $function$
declare
  v_team uuid := (p_who ->> 'team')::uuid;
  v_manager uuid := (p_who ->> 'manager')::uuid;
begin
  if p_action = 'open' and exists (select 1 from geoziptag.register_record
      where team_id = v_team and manager is not distinct from v_manager and action = 'open' and at > now() - interval '10 minutes') then
    return;
  end if;
  delete from geoziptag.register_record where at < now() - interval '1 year';
  insert into geoziptag.register_record (team_id, manager, action, about, entries)
    values (v_team, v_manager, p_action, left(p_about, 100), p_entries);
end $function$;

create function geoziptag.register_organisation(p_team uuid) returns text
 language sql stable set search_path to ''
as $function$
  select o.name from geoziptag.register_teams t join geoziptag.organisations o on o.id = t.organisation_id where t.team_id = p_team;
$function$;

-- The entries of one team, as geoziptag_list has always answered them.
create function geoziptag.register_rows(p_team uuid, p_from timestamptz, p_to timestamptz, p_employee text, p_limit integer) returns json
 language sql stable set search_path to ''
as $function$
  select coalesce(json_agg(row_to_json(a) order by a.time desc), '[]'::json) from (
    select employee_id as id, employee_name as name, action, taken_at as time, local_date as date, local_time as clock,
           place, address, lat, lon, file_name as file, photo_path as photo, device, shift, status, photo_kind as source,
           section_name as section, sub_name as sub
    from public.geoziptag_attendance
    where team_id = p_team
      and (p_from is null or taken_at >= p_from) and (p_to is null or taken_at < p_to)
      and (coalesce(p_employee, '') = '' or employee_id = upper(trim(p_employee)))
    order by taken_at desc
    limit least(greatest(coalesce(p_limit, 500), 1), 5000)
  ) a;
$function$;

-- What the owner's Managers page shows.
create function geoziptag.register_team_page(p_team uuid) returns json
 language sql stable set search_path to ''
as $function$
  select json_build_object(
    'organisation', geoziptag.register_organisation(p_team),
    'managers', (select coalesce(json_agg(json_build_object('id', m.manager_id, 'name', m.name, 'added', m.created_at,
          'own_pin', m.pin_changed_at is not null,
          'locked', m.failed_pins >= 10 and m.failed_since > now() - interval '15 minutes',
          'opened', (select max(r.at) from geoziptag.register_record r where r.manager = m.id and r.action = 'open')) order by m.name, m.manager_id), '[]'::json)
        from geoziptag.register_managers m where m.team_id = p_team and m.removed_at is null),
    'record', (select coalesce(json_agg(json_build_object('at', r.at, 'action', r.action, 'about', r.about, 'entries', r.entries,
          'who', coalesce(m.name, 'Owner'), 'id', m.manager_id) order by r.at desc, r.id desc), '[]'::json)
        from (select * from geoziptag.register_record where team_id = p_team order by at desc, id desc limit 200) r
        left join geoziptag.register_managers m on m.id = r.manager));
$function$;

-- ---- what the app calls ----

-- Before joining: which team is this? (geoziptag_join, with the organisation name.)
create function public.geoziptag_find_team(p_code text) returns json
 language sql stable security definer set search_path to ''
as $function$
  select json_build_object('code', code, 'name', name, 'team', id, 'organisation', geoziptag.register_organisation(id))
  from public.geoziptag_teams where code = upper(trim(p_code));
$function$;

create function public.geoziptag_start_team(p_organisation text, p_name text, p_pin text) returns json
 language plpgsql security definer set search_path to ''
as $function$
declare
  v_organisation text := left(trim(coalesce(p_organisation, '')), 80);
  v_made json;
  v_id uuid;
begin
  if char_length(v_organisation) < 2 then return json_build_object('error', 'Type the organisation''s name.'); end if;
  v_made := public.geoziptag_create_team(p_name, p_pin);
  insert into geoziptag.organisations (name) values (v_organisation) returning id into v_id;
  insert into geoziptag.register_teams (team_id, organisation_id, owner_pin_changed_at) values ((v_made ->> 'team')::uuid, v_id, now());
  return public.geoziptag_find_team(v_made ->> 'code');
end $function$;

-- Opens the register for the owner (empty manager ID) or a manager, and keeps the record.
create function public.geoziptag_open_register(p_code text, p_manager text, p_pin text, p_from timestamptz default null,
  p_to timestamptz default null, p_employee text default null, p_limit integer default 500) returns json
 language plpgsql security definer set search_path to ''
as $function$
declare
  v_who jsonb := geoziptag.register_signin(p_code, p_manager, p_pin, geoziptag.register_caller());
begin
  if v_who ? 'error' then return v_who; end if;
  perform geoziptag.register_note(v_who, 'open');
  return json_build_object('team', v_who ->> 'name', 'code', v_who ->> 'code',
    'organisation', geoziptag.register_organisation((v_who ->> 'team')::uuid),
    'who', v_who ->> 'who', 'manager_id', v_who ->> 'manager_id', 'owner', (v_who ->> 'owner')::boolean, 'change_pin', (v_who ->> 'change_pin')::boolean,
    'rows', geoziptag.register_rows((v_who ->> 'team')::uuid, p_from, p_to, p_employee, p_limit));
end $function$;

-- The app says this just before it makes the CSV file.
create function public.geoziptag_note_export(p_code text, p_manager text, p_pin text, p_entries integer) returns json
 language plpgsql security definer set search_path to ''
as $function$
declare
  v_who jsonb := geoziptag.register_signin(p_code, p_manager, p_pin, geoziptag.register_caller());
begin
  if v_who ? 'error' then return v_who; end if;
  perform geoziptag.register_note(v_who, 'export', null, least(greatest(coalesce(p_entries, 0), 0), 5000));
  return json_build_object('noted', true);
end $function$;

-- Anyone changes their own PIN: a manager with their ID, the owner with an empty one.
create function public.geoziptag_change_pin(p_code text, p_manager text, p_pin text, p_new_pin text) returns json
 language plpgsql security definer set search_path to ''
as $function$
declare
  v_who jsonb := geoziptag.register_signin(p_code, p_manager, p_pin, geoziptag.register_caller());
  v_team uuid := (v_who ->> 'team')::uuid;
begin
  if v_who ? 'error' then return v_who; end if;
  if coalesce(p_new_pin, '') !~ '^[0-9]{6}$' then return json_build_object('error', 'The new PIN must be 6 digits.'); end if;
  if p_new_pin = p_pin then return json_build_object('error', 'That is the PIN you have now. Choose a different one.'); end if;
  if (v_who ->> 'owner')::boolean then
    -- With the same PIN, that manager would get in as the owner by leaving the ID empty.
    -- (Managers are not told when they pick the owner's PIN: the refusal would give it away.)
    if exists (select 1 from geoziptag.register_managers where team_id = v_team and removed_at is null
               and pin_hash = extensions.crypt(p_new_pin, pin_hash)) then
      return json_build_object('error', 'Choose a different PIN: a manager has this one.');
    end if;
    update public.geoziptag_teams set manager_pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf')) where id = v_team;
    insert into geoziptag.register_teams (team_id, owner_pin_changed_at) values (v_team, now())
      on conflict (team_id) do update set owner_pin_changed_at = now();
  else
    update geoziptag.register_managers set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf')), pin_changed_at = now()
      where id = (v_who ->> 'manager')::uuid;
  end if;
  perform geoziptag.register_note(v_who, 'change_pin');
  return json_build_object('changed', true);
end $function$;

-- The owner's page: the managers and the record, and the four things only the owner can do. There is no manager ID to
-- give here, so a manager's PIN is simply a wrong PIN. Each change answers with the page as it now stands.
create function public.geoziptag_owner(p_code text, p_pin text, p_do text default 'show', p_id text default null,
  p_name text default null, p_new_pin text default null) returns json
 language plpgsql security definer set search_path to ''
as $function$
declare
  v_who jsonb := geoziptag.register_signin(p_code, null, p_pin, geoziptag.register_caller());
  v_team uuid := (v_who ->> 'team')::uuid;
  v_id text := upper(trim(coalesce(p_id, '')));
  v_name text := left(trim(coalesce(p_name, '')), 80);
  v_organisation uuid;
  v_manager geoziptag.register_managers;
begin
  if v_who ? 'error' then return v_who; end if;
  if p_do in ('add', 'new_pin') then
    if coalesce(p_new_pin, '') !~ '^[0-9]{6}$' then return json_build_object('error', 'The manager''s PIN must be 6 digits.'); end if;
    if p_new_pin = p_pin then return json_build_object('error', 'Choose a different PIN: this one is yours.'); end if;
  end if;
  if p_do in ('new_pin', 'remove') then
    select * into v_manager from geoziptag.register_managers where team_id = v_team and manager_id = v_id and removed_at is null for update;
    if v_manager.id is null then return json_build_object('error', 'No manager has that ID.'); end if;
  end if;

  if p_do = 'organisation' then
    if char_length(v_name) < 2 then return json_build_object('error', 'Type the organisation''s name.'); end if;
    select organisation_id into v_organisation from geoziptag.register_teams where team_id = v_team;
    if v_organisation is null then
      insert into geoziptag.organisations (name) values (v_name) returning id into v_organisation;
      insert into geoziptag.register_teams (team_id, organisation_id) values (v_team, v_organisation)
        on conflict (team_id) do update set organisation_id = excluded.organisation_id;
    else
      update geoziptag.organisations set name = v_name where id = v_organisation;
    end if;
    perform geoziptag.register_note(v_who, 'organisation', v_name);

  elsif p_do = 'add' then
    if v_id !~ '^[A-Z0-9][A-Z0-9._-]{0,19}$' or v_id = 'OWNER' then
      return json_build_object('error', 'The manager ID can have letters, numbers, dots and dashes, up to 20.');
    end if;
    if char_length(v_name) not between 2 and 60 then return json_build_object('error', 'Type the manager''s name.'); end if;
    if (select count(*) from geoziptag.register_managers where team_id = v_team and removed_at is null) >= 50 then
      return json_build_object('error', 'A team can have 50 managers.');
    end if;
    insert into geoziptag.register_managers (team_id, manager_id, name, pin_hash)
      values (v_team, v_id, v_name, extensions.crypt(p_new_pin, extensions.gen_salt('bf')))
      on conflict (team_id, manager_id) where removed_at is null do nothing returning * into v_manager;
    if v_manager.id is null then return json_build_object('error', 'A manager already has that ID.'); end if;
    perform geoziptag.register_note(v_who, 'add', v_name || ' (' || v_id || ')');

  elsif p_do = 'new_pin' then   -- also ends a lock
    update geoziptag.register_managers set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf')), pin_changed_at = null,
      failed_pins = 0, failed_since = null where id = v_manager.id;
    perform geoziptag.register_note(v_who, 'new_pin', v_manager.name || ' (' || v_id || ')');

  elsif p_do = 'remove' then   -- the row stays without a PIN, so the record still says who it was
    update geoziptag.register_managers set removed_at = now(), pin_hash = null where id = v_manager.id;
    perform geoziptag.register_note(v_who, 'remove', v_manager.name || ' (' || v_id || ')');

  elsif p_do is distinct from 'show' then
    return json_build_object('error', 'Update the app and try again.');
  end if;
  return geoziptag.register_team_page(v_team);
end $function$;

-- For the edge function geoziptag-photos only (server key): who is asking, and which team's folder they may see.
create function public.geoziptag_register_check(p_code text, p_manager text, p_pin text, p_address text) returns jsonb
 language plpgsql security definer set search_path to ''
as $function$
declare
  v_who jsonb := geoziptag.register_signin(p_code, p_manager, p_pin, p_address);
begin
  if v_who ? 'error' then return v_who; end if;
  return jsonb_build_object('team', v_who -> 'team');
end $function$;

revoke all on function geoziptag.register_network(text), geoziptag.register_caller(), geoziptag.register_signin(text, text, text, text),
  geoziptag.register_note(jsonb, text, text, integer), geoziptag.register_organisation(uuid),
  geoziptag.register_rows(uuid, timestamptz, timestamptz, text, integer), geoziptag.register_team_page(uuid) from public;
revoke all on function public.geoziptag_find_team(text), public.geoziptag_start_team(text, text, text),
  public.geoziptag_open_register(text, text, text, timestamptz, timestamptz, text, integer),
  public.geoziptag_note_export(text, text, text, integer), public.geoziptag_change_pin(text, text, text, text),
  public.geoziptag_owner(text, text, text, text, text, text), public.geoziptag_register_check(text, text, text, text) from public, anon, authenticated;
grant execute on function public.geoziptag_find_team(text), public.geoziptag_start_team(text, text, text),
  public.geoziptag_open_register(text, text, text, timestamptz, timestamptz, text, integer),
  public.geoziptag_note_export(text, text, text, integer), public.geoziptag_change_pin(text, text, text, text),
  public.geoziptag_owner(text, text, text, text, text, text) to anon, authenticated, service_role;
grant execute on function public.geoziptag_register_check(text, text, text, text) to service_role;
