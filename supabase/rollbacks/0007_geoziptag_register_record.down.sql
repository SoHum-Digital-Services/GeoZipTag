-- Undoes 0007: geoziptag_list exactly as 0002 left it (read from the live project on 2026-12-23).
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
