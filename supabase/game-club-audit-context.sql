begin;
-- Preserve old audit rows. Record identifiers and non-content metadata only.
-- Never duplicate IP addresses, emails, auth tokens, scores or request bodies into audit history.
alter table public.dgc_audit_events add column if not exists actor_name text;
alter table public.dgc_audit_events add column if not exists game_id text;
alter table public.dgc_audit_events add column if not exists puzzle_date date;
alter table public.dgc_audit_events add column if not exists action_detail text;

create or replace function dgc_private.log_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id';
 a jsonb:=coalesce(to_jsonb(new),'{}'::jsonb); b jsonb:=coalesce(to_jsonb(old),'{}'::jsonb);
 row_data jsonb; obj text; actor text; game text; puzzle date; detail text; changes text[];
begin
 if uid is null then return null; end if;
 row_data:=case when tg_op='DELETE' then b else a end;
 obj:=row_data->>'id';
 select p.display_name into actor from public.dgc_profiles p where p.user_id=uid;
 if tg_table_name='dgc_profiles' then
   if tg_op='DELETE' and row_data->>'user_id'=uid::text then actor:=row_data->>'display_name'; end if;
   if tg_op='UPDATE' then
     changes:=array_remove(array[
       case when a->'display_name' is distinct from b->'display_name' then 'Username' end,
       case when a->'avatar' is distinct from b->'avatar' then 'Photo' end,
       case when a->'first_name' is distinct from b->'first_name' or a->'last_name' is distinct from b->'last_name' then 'Name details' end,
       case when a->'time_zone' is distinct from b->'time_zone' then 'Time zone' end,
       case when a->'discoverable' is distinct from b->'discoverable' or a->'show_mutuals' is distinct from b->'show_mutuals' or a->'show_games' is distinct from b->'show_games' then 'Privacy settings' end,
       case when a->'friend_code' is distinct from b->'friend_code' or a->'friend_short_code' is distinct from b->'friend_short_code' then 'Invite code reset' end
     ],null);
     detail:=nullif(array_to_string(changes,', '),'');
   end if;
 elsif tg_table_name='dgc_results' then
   game:=row_data->>'game_id'; puzzle:=(row_data->>'played_on')::date;
   if tg_op='UPDATE' and a->'visibility' is distinct from b->'visibility' then detail:='Visibility changed';
   elsif tg_op='UPDATE' then detail:='Result updated'; end if;
 elsif tg_table_name='dgc_requests' then
   detail:=case row_data->>'kind' when 'game' then 'Game request' when 'bug' then 'Bug report' when 'help' then 'Help request' end;
   if tg_op='UPDATE' then detail:=concat_ws(' · ',detail,case a->>'status' when 'closed' then 'Closed' when 'open' then 'Opened' when 'replied' then 'Replied' end); end if;
 end if;
 insert into public.dgc_audit_events(user_id,event_type,session_id,object_id,actor_name,game_id,puzzle_date,action_detail)
 values(uid,tg_table_name||' '||lower(tg_op),sid,obj,actor,game,puzzle,detail);
 return null;
end $$;
revoke all on function dgc_private.log_change() from public,anon,authenticated;

-- Admin-only, even if a caller tries the RPC outside the UI. Join only the
-- session belonging to the exact actor and session_id, never a user's latest IP.
-- An expired/missing session is unknown; no IP geolocation service is called.
create or replace function dgc_private.admin_audit_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if auth.uid() is null or not dgc_private.is_admin() then
   raise exception 'Administrator access required' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.event_at desc,x.id desc),'[]'::jsonb) into output
 from (
   select e.id,e.user_id,e.event_type,e.event_at,e.actor_name,e.action_detail,
     p.display_name as username,u.email as email,p.time_zone,
     coalesce(e.game_id,r.game_id) as game_id,coalesce(e.puzzle_date,r.played_on) as puzzle_date,
     case when s.ip is not null then host(s.ip) end as session_ip,
     case when s.user_agent is null or s.user_agent='' then null
       when s.user_agent ~* 'iPhone|iPod' then 'iPhone'
       when s.user_agent ~* 'iPad' then 'iPad'
       when s.user_agent ~* 'Android' then 'Android'
       when s.user_agent ~* 'Windows' then 'Windows'
       when s.user_agent ~* 'Macintosh|Mac OS X' then 'macOS'
       when s.user_agent ~* 'Linux' then 'Linux' else 'Other device' end as device,
     case when s.user_agent is null or s.user_agent='' then null
       when s.user_agent ~* 'Edg|EdgiOS|EdgA' then 'Edge'
       when s.user_agent ~* 'Firefox|FxiOS' then 'Firefox'
       when s.user_agent ~* 'Chrome|CriOS|Chromium' then 'Chrome'
       when s.user_agent ~* 'Safari' then 'Safari' else 'Other browser' end as browser,
     s.updated_at as session_updated_at
   from (select * from public.dgc_audit_events order by event_at desc,id desc limit 100) e
   left join public.dgc_profiles p on p.user_id=e.user_id
   left join auth.users u on u.id=e.user_id
   left join auth.sessions s on s.id::text=e.session_id and s.user_id=e.user_id
   left join public.dgc_results r on e.event_type like 'dgc_results %' and r.id::text=e.object_id and r.user_id=e.user_id
 ) x;
 return output;
end $$;
revoke all on function dgc_private.admin_audit_context() from public,anon,authenticated;
grant execute on function dgc_private.admin_audit_context() to authenticated;
create or replace function public.dgc_admin_audit_context() returns jsonb
language sql stable security invoker set search_path='' as $$
 select dgc_private.admin_audit_context()
$$;
revoke all on function public.dgc_admin_audit_context() from public,anon,authenticated;
grant execute on function public.dgc_admin_audit_context() to authenticated;
commit;
