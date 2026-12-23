-- Undoes 0006. Run the rollback of 0007 first if 0007 was applied, and put back the older geoziptag-photos function
-- and web app, which do not call these.
-- Lost: the managers and their PINs, the organisation names and the record. Kept: every team, every entry, every photo,
-- and the owner's PIN as it stands (a PIN the owner changed stays changed).
drop function if exists public.geoziptag_register_check(text, text, text, text);
drop function if exists public.geoziptag_owner(text, text, text, text, text, text);
drop function if exists public.geoziptag_change_pin(text, text, text, text);
drop function if exists public.geoziptag_note_export(text, text, text, integer);
drop function if exists public.geoziptag_open_register(text, text, text, timestamptz, timestamptz, text, integer);
drop function if exists public.geoziptag_start_team(text, text, text);
drop function if exists public.geoziptag_find_team(text);
drop function if exists geoziptag.register_team_page(uuid);
drop function if exists geoziptag.register_rows(uuid, timestamptz, timestamptz, text, integer);
drop function if exists geoziptag.register_organisation(uuid);
drop function if exists geoziptag.register_note(jsonb, text, text, integer);
drop function if exists geoziptag.register_signin(text, text, text, text);
drop function if exists geoziptag.register_caller();
drop function if exists geoziptag.register_network(text);
drop table if exists geoziptag.register_record;
drop table if exists geoziptag.register_managers;
drop table if exists geoziptag.register_teams;
drop table if exists geoziptag.organisations;
drop table if exists geoziptag.register_key;
delete from geoziptag.rate_counters where bucket like 'register-network|%';
