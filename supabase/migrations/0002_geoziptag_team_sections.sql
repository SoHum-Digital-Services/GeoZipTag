-- GeoZipTag team register: sections and sub-sections on each entry (additive).
--
-- FILE ONLY. Review it, try it on a branch database first, and apply it to the live project only on the
-- owner's word. Nothing in this repository applies it.
--
-- What it does: two nullable text columns on public.geoziptag_attendance (the section and sub-section NAME
-- as the phone showed it when the photo was taken; ids are private to each phone), and the two functions the
-- app already calls, `geoziptag_submit` and `geoziptag_list`, extended to write and return them.
-- Old app versions keep working (they send and ignore the new fields); old rows have no section.
-- The bodies below are the live ones (read 2026-11-29) with only the section lines added.

alter table public.geoziptag_attendance
  add column if not exists section_name text,
  add column if not exists sub_name text;

create or replace function public.geoziptag_submit(p_code text, p_rows jsonb)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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

create or replace function public.geoziptag_list(p_code text, p_pin text, p_from timestamp with time zone default null::timestamp with time zone, p_to timestamp with time zone default null::timestamp with time zone, p_employee text default null::text, p_limit integer default 500)
 returns json
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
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
