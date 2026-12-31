-- Opt-in discovery, private invitation codes, bilateral friendships and scoped results.
begin;
alter table public.dgc_profiles add column if not exists discoverable boolean not null default false;
alter table public.dgc_profiles add column if not exists friend_code uuid not null default gen_random_uuid();
create unique index if not exists dgc_friend_code_unique on public.dgc_profiles(friend_code);
alter table public.dgc_results drop constraint if exists dgc_results_visibility_check;
alter table public.dgc_results add constraint dgc_results_visibility_check check(visibility in ('private','profile','friends','archived'));

create table if not exists dgc_private.friendships(
 requester uuid not null references public.dgc_profiles(user_id) on delete cascade,
 recipient uuid not null references public.dgc_profiles(user_id) on delete cascade,
 accepted boolean not null default false,
 created_at timestamptz not null default now(),
 check(requester<>recipient),
 primary key(requester,recipient)
);
create unique index if not exists dgc_friend_pair_unique on dgc_private.friendships(least(requester,recipient),greatest(requester,recipient));
create index if not exists dgc_friend_recipient_idx on dgc_private.friendships(recipient);
alter table dgc_private.friendships enable row level security;
revoke all on dgc_private.friendships from public,anon,authenticated;
-- No API role has direct access; each private function verifies its authenticated caller.
create or replace function dgc_private.social_state(p_query text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); output jsonb;
begin
 if me is null then raise exception 'Sign in first'; end if;
 select jsonb_build_object(
 'code',(select p.friend_code from public.dgc_profiles p where p.user_id=me),
 'discoverable',coalesce((select p.discoverable from public.dgc_profiles p where p.user_id=me),false),
 'friends',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name,
 'status',case when f.accepted then 'accepted' when f.recipient=me then 'incoming' else 'outgoing' end) order by p.display_name)
 from dgc_private.friendships f join public.dgc_profiles p on p.user_id=case when f.requester=me then f.recipient else f.requester end
 where f.requester=me or f.recipient=me),'[]'::jsonb),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',x.user_id,'name',x.display_name)) from (
 select p.user_id,p.display_name from public.dgc_profiles p where p.discoverable and p.user_id<>me
 and length(btrim(p_query)) between 2 and 60 and strpos(lower(p.display_name),lower(btrim(p_query)))>0
 and not exists(select 1 from dgc_private.friendships f where (f.requester=me and f.recipient=p.user_id) or (f.recipient=me and f.requester=p.user_id))
 order by p.display_name limit 20) x),'[]'::jsonb)
 ) into output;
 return output;
end $$;

create or replace function dgc_private.friend_action(p_action text,p_target uuid default null,p_code uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); other uuid;
begin
 if me is null or not exists(select 1 from public.dgc_profiles p where p.user_id=me) then raise exception 'Set up your profile first'; end if;
 if p_action='request' then
  if p_code is not null then select p.user_id into other from public.dgc_profiles p where p.friend_code=p_code;
  else select p.user_id into other from public.dgc_profiles p where p.user_id=p_target and (p.discoverable or exists(select 1 from public.dgc_results r where r.user_id=p.user_id and r.visibility='profile')); end if;
  if other is null or other=me then raise exception 'No eligible player found'; end if;
  if (select count(*) from dgc_private.friendships f where f.requester=me and not f.accepted)>=50 then raise exception 'Too many pending requests'; end if;
  insert into dgc_private.friendships(requester,recipient) values(me,other) on conflict do nothing;
 elsif p_action='accept' then
  update dgc_private.friendships set accepted=true where requester=p_target and recipient=me and not accepted;
  if not found then raise exception 'No incoming request found'; end if;
 elsif p_action='remove' then
  delete from dgc_private.friendships where (requester=me and recipient=p_target) or (requester=p_target and recipient=me);
 else raise exception 'Unknown friend action';
 end if;
end $$;

create or replace function dgc_private.social_results(p_day date,p_friends_only boolean default false)
returns table(id uuid,user_id uuid,game_id text,played_on date,result text,display_name text,previous_names text[],visibility text)
language sql stable security definer set search_path='' as $$
 select r.id,r.user_id,r.game_id,r.played_on,r.result,coalesce(p.display_name,'Club player'),
 coalesce((select array_agg(distinct a->>'name') from jsonb_array_elements(p.username_history) a where a->>'name' is distinct from p.display_name),array[]::text[]),r.visibility
 from public.dgc_results r left join public.dgc_profiles p on p.user_id=r.user_id
 where (select auth.uid()) is not null and r.played_on=p_day
 and case when not p_friends_only then r.visibility='profile'
 when r.user_id=(select auth.uid()) then r.visibility<>'archived'
 else r.visibility in ('profile','friends') and exists(
  select 1 from dgc_private.friendships f where f.accepted
  and ((f.requester=(select auth.uid()) and f.recipient=r.user_id)
       or (f.recipient=(select auth.uid()) and f.requester=r.user_id))
 ) end
 order by r.created_at desc
$$;

revoke all on function dgc_private.social_state(text),dgc_private.friend_action(text,uuid,uuid),dgc_private.social_results(date,boolean) from public,anon,authenticated;
grant execute on function dgc_private.social_state(text),dgc_private.friend_action(text,uuid,uuid),dgc_private.social_results(date,boolean) to authenticated;
create or replace function public.dgc_social_state(p_query text default '') returns jsonb language sql stable security invoker set search_path='' as $$select dgc_private.social_state(p_query)$$;
create or replace function public.dgc_friend_action(p_action text,p_target uuid default null,p_code uuid default null) returns void language sql security invoker set search_path='' as $$select dgc_private.friend_action(p_action,p_target,p_code)$$;
create or replace function public.dgc_social_results(p_day date,p_friends_only boolean default false)
returns table(id uuid,user_id uuid,game_id text,played_on date,result text,display_name text,previous_names text[],visibility text)
language sql stable security invoker set search_path='' as $$select * from dgc_private.social_results(p_day,p_friends_only)$$;
revoke all on function public.dgc_social_state(text),public.dgc_friend_action(text,uuid,uuid),public.dgc_social_results(date,boolean) from public,anon,authenticated;
grant execute on function public.dgc_social_state(text),public.dgc_friend_action(text,uuid,uuid),public.dgc_social_results(date,boolean) to authenticated;
commit;
