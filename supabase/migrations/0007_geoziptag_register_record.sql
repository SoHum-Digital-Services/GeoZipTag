-- GeoZiptag team register: openings from older app versions go in the owner's record too.
--
-- FILE ONLY, for the launch: apply it to the live project only on the owner's word, after 0006, and after the updated
-- geoziptag-photos function is deployed. Rollback: supabase/rollbacks/0007_geoziptag_register_record.down.sql
--
-- Replaces the inside of geoziptag_list, which app versions from before manager PINs call with the team code and PIN.
-- They still sign in as the owner and get the same answer. New: the opening is recorded, wrong tries count for the
-- connection too, and a wrong PIN tells managers to update the app.
create or replace function public.geoziptag_list(p_code text, p_pin text, p_from timestamp with time zone default null::timestamp with time zone, p_to timestamp with time zone default null::timestamp with time zone, p_employee text default null::text, p_limit integer default 500)
 returns json
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_server boolean := current_setting('role', true) = 'service_role';   -- the photo function, not a person opening the register
  v_who jsonb := geoziptag.register_signin(p_code, null, p_pin, case when v_server then null else geoziptag.register_caller() end);
begin
  if v_who ->> 'error' like 'Wrong PIN%' then
    return json_build_object('error', 'Wrong manager PIN. If you have a manager ID, update the app first.');
  end if;
  if v_who ? 'error' then return v_who; end if;
  if not v_server then perform geoziptag.register_note(v_who, 'open'); end if;
  return json_build_object('team', v_who ->> 'name', 'code', v_who ->> 'code',
    'rows', geoziptag.register_rows((v_who ->> 'team')::uuid, p_from, p_to, p_employee, p_limit));
end $function$;
