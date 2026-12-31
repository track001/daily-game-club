begin;
-- Date/account/action-scoped reporting. No new personal data is stored.
create or replace function dgc_private.admin_audit_report(p_days integer,p_actor uuid,p_category text,p_offset integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not dgc_private.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_days is null or p_days not in (1,7,30,90) or coalesce(p_offset,0)<0 then raise exception 'Invalid audit window'; end if;
 with window_events as materialized (
  select e.*,case 
    when e.event_type='Game Club session observed' then 'Session'
    when e.event_type in ('dgc_profiles insert','dgc_profiles update','dgc_profiles delete') then 'Profile'
    when e.event_type in ('dgc_results insert','dgc_results update','dgc_results delete') then 'Results'
    when e.event_type in ('dgc_shares insert','dgc_shares delete') then 'Sharing'
    when e.event_type in ('dgc_requests insert','dgc_requests update','dgc_request_replies insert') then 'Support'
    else 'Other' end as category
  from public.dgc_audit_events e where e.event_at>=now()-make_interval(days=>p_days)
 ), scoped as materialized (select * from window_events where p_actor is null or user_id=p_actor),
 filtered as materialized (select * from scoped where p_category is null or category=p_category),
 page as (select * from filtered order by event_at desc,id desc limit 100 offset coalesce(p_offset,0)),
 details as (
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
  from page e
   left join public.dgc_profiles p on p.user_id=e.user_id
   left join auth.users u on u.id=e.user_id
   left join auth.sessions s on s.id::text=e.session_id and s.user_id=e.user_id
   left join public.dgc_results r on e.event_type like 'dgc_results %' and r.id::text=e.object_id and r.user_id=e.user_id
 ), accounts as (
  select e.user_id,coalesce(p.display_name,max(e.actor_name),'Account without a profile') as name,u.email,count(*) as events
  from window_events e left join public.dgc_profiles p on e.user_id=p.user_id left join auth.users u on e.user_id=u.id
  group by e.user_id,p.display_name,u.email
 ), activity as (
  select (event_at at time zone 'UTC')::date as day,count(*) as events,count(distinct user_id) as accounts,
    count(*) filter(where event_type='dgc_results insert') as saves
  from scoped group by 1
 ), top_games as (
  select coalesce(e.game_id,r.game_id) as game_id,count(*) as saves from scoped e
  left join public.dgc_results r on r.id::text=e.object_id and r.user_id=e.user_id
  where e.event_type='dgc_results insert' group by 1
  order by 2 desc,1 limit 10
 )
 select jsonb_build_object(
   'events',(select coalesce(jsonb_agg(to_jsonb(d) order by d.event_at desc,d.id desc),'[]'::jsonb) from details d),
   'total',(select count(*) from filtered),
   'accounts',(select coalesce(jsonb_agg(to_jsonb(a) order by a.name,a.user_id),'[]'::jsonb) from accounts a),
   'summary',(select jsonb_build_object('events',count(*),'accounts',count(distinct user_id),
    'sessions',count(*) filter(where event_type='Game Club session observed'),
    'profiles',count(*) filter(where event_type='dgc_profiles insert'),
    'saves',count(*) filter(where event_type='dgc_results insert'),
    'shares',count(*) filter(where event_type='dgc_shares insert'),
    'requests',count(*) filter(where event_type='dgc_requests insert'),
    'bugs',count(*) filter(where event_type='dgc_requests insert' and action_detail='Bug report')) from scoped),
   'activity',(select coalesce(jsonb_agg(to_jsonb(a) order by a.day),'[]'::jsonb) from activity a),
   'games',(select coalesce(jsonb_agg(to_jsonb(g) order by g.saves desc,g.game_id),'[]'::jsonb) from top_games g)
 ) into result;
 return result;
end $$;
revoke all on function dgc_private.admin_audit_report(integer,uuid,text,integer) from public,anon,authenticated;
grant execute on function dgc_private.admin_audit_report(integer,uuid,text,integer) to authenticated;
create or replace function public.dgc_admin_audit_report(p_days integer default 30,p_actor uuid default null,p_category text default null,p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$
 select dgc_private.admin_audit_report(p_days,p_actor,p_category,p_offset)
$$;
revoke all on function public.dgc_admin_audit_report(integer,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.dgc_admin_audit_report(integer,uuid,text,integer) to authenticated;
commit;
