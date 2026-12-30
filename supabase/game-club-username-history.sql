-- Allow one display-name change every 30 days, across every device and API path.
-- Existing profiles have no trustworthy historical rename timestamp, so their first
-- change after this migration is allowed. New profiles start the clock when created.
begin;
alter table public.dgc_profiles
 add column if not exists username_changed_at timestamptz,
 add column if not exists username_history jsonb not null default '[]'::jsonb;

create or replace function dgc_private.guard_username_change()
returns trigger language plpgsql set search_path = '' as $$
declare changed_at timestamptz := pg_catalog.clock_timestamp();
begin
 if tg_op = 'INSERT' then
   new.display_name := pg_catalog.btrim(new.display_name);
   new.username_history := '[]'::jsonb;
   new.username_changed_at := changed_at;
 else
   -- Clients cannot forge a reset date or edit the historical names.
   new.username_changed_at := old.username_changed_at;
   new.username_history := old.username_history;
   if new.display_name is distinct from old.display_name then
     new.display_name := pg_catalog.btrim(new.display_name);
     if new.display_name is distinct from old.display_name then
       if old.username_changed_at is not null and changed_at < old.username_changed_at + interval '30 days' then
         raise exception 'You can change your username once every 30 days. Next change: %.', old.username_changed_at + interval '30 days'
           using errcode = 'P0001';
       end if;
       new.username_history := old.username_history || pg_catalog.jsonb_build_array(
         pg_catalog.jsonb_build_object('name',old.display_name,'retired_at',changed_at)
       );
       new.username_changed_at := changed_at;
     end if;
   end if;
 end if;
 if pg_catalog.length(pg_catalog.btrim(new.display_name)) = 0 then
   raise exception 'Enter a nonblank username.' using errcode = '22023';
 end if;
 return new;
end $$;
revoke all on function dgc_private.guard_username_change() from public, anon, authenticated;
drop trigger if exists dgc_guard_username_change on public.dgc_profiles;
create trigger dgc_guard_username_change before insert or update on public.dgc_profiles
 for each row execute function dgc_private.guard_username_change();
-- Do not allow someone to delete and recreate only their profile to reset the clock.
-- Actual account deletion can still cascade from auth.users.
revoke delete on public.dgc_profiles from authenticated, anon, public;

-- Only aliases associated with explicitly displayed results are visible to authenticated
-- club members. The anonymous share endpoint is unchanged.
create or replace function dgc_private.daily_results_with_aliases(p_day date)
returns table(id uuid, game_id text, played_on date, result text, display_name text, previous_names text[])
language sql stable security definer set search_path='' as $$
 select r.id,r.game_id,r.played_on,r.result,coalesce(p.display_name,'Club player'),
 coalesce((select array_agg(distinct a->>'name') from pg_catalog.jsonb_array_elements(p.username_history) a where a->>'name' is distinct from p.display_name),array[]::text[])
 from public.dgc_results r left join public.dgc_profiles p on p.user_id=r.user_id
 where (select auth.uid()) is not null and r.played_on=p_day and r.visibility='profile'
 order by r.created_at desc
$$;
revoke all on function dgc_private.daily_results_with_aliases(date) from public, anon, authenticated;
grant execute on function dgc_private.daily_results_with_aliases(date) to authenticated;
create or replace function public.dgc_daily_results_with_aliases(p_day date)
returns table(id uuid, game_id text, played_on date, result text, display_name text, previous_names text[])
language sql stable security invoker set search_path='' as $$
 select * from dgc_private.daily_results_with_aliases(p_day)
$$;
revoke all on function public.dgc_daily_results_with_aliases(date) from public, anon, authenticated;
grant execute on function public.dgc_daily_results_with_aliases(date) to authenticated;
commit;
