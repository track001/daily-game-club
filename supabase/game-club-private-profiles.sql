-- Stable account invites, private profiles, mutuals, blocking and recipient-scoped shares.
begin;
alter table public.dgc_profiles add column if not exists show_mutuals boolean not null default true;
alter table public.dgc_profiles add column if not exists show_games boolean not null default true;
alter table public.dgc_profiles add column if not exists friend_short_code text not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
create unique index if not exists dgc_short_invite_unique on public.dgc_profiles(friend_short_code);
create table if not exists dgc_private.blocks(
 blocker uuid references public.dgc_profiles(user_id) on delete cascade,
 blocked uuid references public.dgc_profiles(user_id) on delete cascade,
 primary key(blocker,blocked),check(blocker<>blocked)
);
create table if not exists dgc_private.friend_score_shares(
 owner_id uuid references public.dgc_profiles(user_id) on delete cascade,
 recipient uuid references public.dgc_profiles(user_id) on delete cascade,
 result_id uuid references public.dgc_results(id) on delete cascade,
 primary key(owner_id,recipient,result_id),check(owner_id<>recipient)
);
alter table dgc_private.blocks enable row level security;
alter table dgc_private.friend_score_shares enable row level security;
revoke all on dgc_private.blocks,dgc_private.friend_score_shares from public,anon,authenticated;

create or replace function dgc_private.are_friends(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from dgc_private.friendships f where f.accepted and
 ((f.requester=a and f.recipient=b) or (f.requester=b and f.recipient=a)))
$$;
create or replace function dgc_private.is_blocked(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from dgc_private.blocks x where (x.blocker=a and x.blocked=b) or (x.blocker=b and x.blocked=a))
$$;
revoke all on function dgc_private.are_friends(uuid,uuid),dgc_private.is_blocked(uuid,uuid) from public,anon,authenticated;
create or replace function dgc_private.friend_action(p_action text,p_target uuid default null,p_code uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); other uuid;
begin
 if me is null or not exists(select 1 from public.dgc_profiles p where p.user_id=me) then raise exception 'Set up your profile first'; end if;
 if p_action='rotate' then
   update public.dgc_profiles set friend_code=gen_random_uuid(),friend_short_code=upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)) where user_id=me; return;
 elsif p_action='request' then
  if p_code is not null then select p.user_id into other from public.dgc_profiles p where p.friend_code=p_code;
  else select p.user_id into other from public.dgc_profiles p where p.user_id=p_target and p.discoverable; end if;
  if other is null or other=me or dgc_private.is_blocked(me,other) then raise exception 'This player is unavailable for a friend request'; end if;
  if (select count(*) from dgc_private.friendships f where f.requester=me and not f.accepted)>=50 then raise exception 'Too many pending requests'; end if;
  insert into dgc_private.friendships(requester,recipient) values(me,other) on conflict do nothing;
 elsif p_action='accept' then
  if dgc_private.is_blocked(me,p_target) then raise exception 'Request unavailable'; end if;
  update dgc_private.friendships set accepted=true where requester=p_target and recipient=me and not accepted;
  if not found then raise exception 'No incoming request found'; end if;
 elsif p_action='decline' then
  delete from dgc_private.friendships where requester=p_target and recipient=me and not accepted;
 elsif p_action='cancel' then
  delete from dgc_private.friendships where requester=me and recipient=p_target and not accepted;
 elsif p_action in ('remove','block') then
  if p_target is null or p_target=me then raise exception 'Choose another player'; end if;
  if p_action='block' then insert into dgc_private.blocks values(me,p_target) on conflict do nothing; end if;
  delete from dgc_private.friendships where (requester=me and recipient=p_target) or (requester=p_target and recipient=me);
  delete from dgc_private.friend_score_shares where (owner_id=me and recipient=p_target) or (owner_id=p_target and recipient=me);
 elsif p_action='unblock' then
  delete from dgc_private.blocks where blocker=me and blocked=p_target;
 else raise exception 'Unknown friend action';
 end if;
end $$;

-- Minimal profile preview. Code holders can resolve a link even before sign-in.
-- A regular user can look up only discoverable, related, or self profiles.
create or replace function dgc_private.player_profile(p_target uuid default null,p_code uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); target uuid; p public.dgc_profiles%rowtype; connected boolean; relation text; permitted boolean;
begin
 if p_code is not null then select * into p from public.dgc_profiles where friend_code=p_code;
 elsif me is not null and p_target is not null then select * into p from public.dgc_profiles where user_id=p_target;
 else return null; end if;
 target:=p.user_id;
 if target is null or dgc_private.is_blocked(me,target) then return null; end if;
 connected:=me=target or dgc_private.are_friends(me,target);
 select case when f.accepted then 'accepted' when f.recipient=me then 'incoming' else 'outgoing' end into relation from dgc_private.friendships f
 where (f.requester=me and f.recipient=target) or (f.recipient=me and f.requester=target) limit 1;
 permitted:=p_code is not null or (me is not null and (p.discoverable or connected or relation is not null));
 if not permitted then return null; end if;
 return jsonb_build_object(
  'id',case when me is not null then target else null end,
  'name',p.display_name,
  'avatar',case when p.avatar ~ '^data:image/(png|jpeg|webp);base64,' then p.avatar else '' end,
  'status',case when me=target then 'self' else coalesce(relation,'none') end,
  'games',case when p.show_games or me=target then coalesce((select to_jsonb(s.game_ids) from public.dgc_shelves s where s.user_id=target),'[]'::jsonb) else null end,
  'friend_count',case when me is not null then (select count(*) from dgc_private.friendships f where f.accepted and (f.requester=target or f.recipient=target)) else null end,
  'mutuals',case when me is not null and me<>target and p.show_mutuals then coalesce((
   select jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name) order by m.display_name)
   from public.dgc_profiles m where m.user_id not in (me,target) and m.show_mutuals and dgc_private.are_friends(me,m.user_id)
   and dgc_private.are_friends(target,m.user_id) and not dgc_private.is_blocked(me,m.user_id)
  ),'[]'::jsonb) else null end,
  'friends',case when connected and me is not null then coalesce((
   select jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name) order by m.display_name)
   from dgc_private.friendships f join public.dgc_profiles m on m.user_id=case when f.requester=target then f.recipient else f.requester end
   where f.accepted and (f.requester=target or f.recipient=target) and not dgc_private.is_blocked(me,m.user_id)
  ),'[]'::jsonb) else null end
 );
end $$;
create or replace function dgc_private.social_state(p_query text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'Sign in first'; end if;
 return jsonb_build_object(
 'code',(select p.friend_code from public.dgc_profiles p where p.user_id=me),
 'short_code',(select p.friend_short_code from public.dgc_profiles p where p.user_id=me),
 'discoverable',coalesce((select p.discoverable from public.dgc_profiles p where p.user_id=me),false),
 'friend_count',(select count(*) from dgc_private.friendships f where f.accepted and (f.requester=me or f.recipient=me)),
 'friends',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name,
 'status',case when f.accepted then 'accepted' when f.recipient=me then 'incoming' else 'outgoing' end) order by p.display_name)
 from dgc_private.friendships f join public.dgc_profiles p on p.user_id=case when f.requester=me then f.recipient else f.requester end
 where (f.requester=me or f.recipient=me) and not dgc_private.is_blocked(me,p.user_id)),'[]'::jsonb),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',x.user_id,'name',x.display_name)) from (
 select p.user_id,p.display_name from public.dgc_profiles p where p.discoverable and p.user_id<>me
 and length(btrim(p_query)) between 2 and 60 and strpos(lower(p.display_name),lower(btrim(p_query)))>0
 and not dgc_private.is_blocked(me,p.user_id)
 and not exists(select 1 from dgc_private.friendships f where (f.requester=me and f.recipient=p.user_id) or (f.recipient=me and f.requester=p.user_id))
 order by p.display_name limit 20) x),'[]'::jsonb),
 'blocked',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name))
 from dgc_private.blocks b join public.dgc_profiles p on p.user_id=b.blocked where b.blocker=me),'[]'::jsonb),
 'shared',coalesce((select jsonb_agg(jsonb_build_object('recipient',s.recipient,'name',p.display_name,'result_id',r.id,'game_id',r.game_id,'played_on',r.played_on))
 from dgc_private.friend_score_shares s join public.dgc_profiles p on p.user_id=s.recipient join public.dgc_results r on r.id=s.result_id
 where s.owner_id=me),'[]'::jsonb)
 );
end $$;

create or replace function dgc_private.share_with_friend(p_recipient uuid,p_ids uuid[],p_revoke boolean default false)
returns int language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); changed int;
begin
 if me is null or p_recipient is null or cardinality(p_ids) not between 1 and 50 then raise exception 'Choose a friend and 1 to 50 scores'; end if;
 if p_revoke then
  delete from dgc_private.friend_score_shares where owner_id=me and recipient=p_recipient and result_id=any(p_ids);
 else
  if not dgc_private.are_friends(me,p_recipient) or dgc_private.is_blocked(me,p_recipient) then raise exception 'Only accepted friends may receive scores'; end if;
  if (select count(*) from public.dgc_results where user_id=me and id=any(p_ids) and visibility<>'archived')<>cardinality(p_ids) then raise exception 'Only your own non-archived results may be shared'; end if;
  insert into dgc_private.friend_score_shares(owner_id,recipient,result_id) select me,p_recipient,r.id from public.dgc_results r where r.user_id=me and r.id=any(p_ids) on conflict do nothing;
 end if;
 get diagnostics changed=row_count;return changed;
end $$;

-- Every historical feed endpoint routes through the same friend-only filter.
create or replace function dgc_private.social_results(p_day date,p_friends_only boolean default false)
returns table(id uuid,user_id uuid,game_id text,played_on date,result text,display_name text,previous_names text[],visibility text)
language sql stable security definer set search_path='' as $$
 select r.id,r.user_id,r.game_id,r.played_on,r.result,coalesce(p.display_name,'Club player'),
 coalesce((select array_agg(distinct a->>'name') from jsonb_array_elements(p.username_history) a where a->>'name' is distinct from p.display_name),array[]::text[]),r.visibility
 from public.dgc_results r left join public.dgc_profiles p on p.user_id=r.user_id
 where (select auth.uid()) is not null and r.played_on=p_day and r.visibility<>'archived' and (
  (r.user_id=(select auth.uid()) and (p_friends_only or r.visibility in ('profile','friends') or exists(select 1 from dgc_private.friend_score_shares s where s.owner_id=r.user_id and s.result_id=r.id)))
  or (dgc_private.are_friends((select auth.uid()),r.user_id) and not dgc_private.is_blocked((select auth.uid()),r.user_id)
   and (r.visibility in ('profile','friends') or exists(select 1 from dgc_private.friend_score_shares s where s.owner_id=r.user_id and s.recipient=(select auth.uid()) and s.result_id=r.id)))
 ) order by r.created_at desc
$$;
create or replace function dgc_private.daily_results(p_day date)
returns table(id uuid,game_id text,played_on date,result text,display_name text)
language sql stable security definer set search_path='' as $$
 select r.id,r.game_id,r.played_on,r.result,r.display_name from dgc_private.social_results(p_day,false) r
$$;
create or replace function dgc_private.daily_results_with_aliases(p_day date)
returns table(id uuid,game_id text,played_on date,result text,display_name text,previous_names text[])
language sql stable security definer set search_path='' as $$
 select r.id,r.game_id,r.played_on,r.result,r.display_name,r.previous_names from dgc_private.social_results(p_day,false) r
$$;
revoke all on function dgc_private.player_profile(uuid,uuid),dgc_private.share_with_friend(uuid,uuid[],boolean) from public,anon,authenticated;
grant execute on function dgc_private.player_profile(uuid,uuid) to anon,authenticated;
grant execute on function dgc_private.share_with_friend(uuid,uuid[],boolean) to authenticated;
create or replace function public.dgc_player_profile(p_target uuid default null,p_code uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$select dgc_private.player_profile(p_target,p_code)$$;
create or replace function public.dgc_share_with_friend(p_recipient uuid,p_ids uuid[],p_revoke boolean default false)
returns int language sql security invoker set search_path='' as $$select dgc_private.share_with_friend(p_recipient,p_ids,p_revoke)$$;
revoke all on function public.dgc_player_profile(uuid,uuid),public.dgc_share_with_friend(uuid,uuid[],boolean) from public,anon,authenticated;
grant usage on schema dgc_private to anon;
grant execute on function public.dgc_player_profile(uuid,uuid) to anon,authenticated;
grant execute on function public.dgc_share_with_friend(uuid,uuid[],boolean) to authenticated;
-- Short codes require sign-in and never disclose the longer link token.
create or replace function dgc_private.short_invite(p_short text,p_request boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare token uuid; me uuid:=auth.uid();
begin
 if me is null then raise exception 'Sign in first'; end if;
 select friend_code into token from public.dgc_profiles where friend_short_code=upper(regexp_replace(coalesce(p_short,''),'[^a-fA-F0-9]','','g'));
 if token is null then return null; end if;
 if p_request then perform dgc_private.friend_action('request',null,token); end if;
 return dgc_private.player_profile(null,token);
end $$;
revoke all on function dgc_private.short_invite(text,boolean) from public,anon,authenticated;
grant execute on function dgc_private.short_invite(text,boolean) to authenticated;
create or replace function public.dgc_short_invite(p_short text,p_request boolean default false) returns jsonb language sql security invoker set search_path='' as $$select dgc_private.short_invite(p_short,p_request)$$;
revoke all on function public.dgc_short_invite(text,boolean) from public,anon,authenticated;
grant execute on function public.dgc_short_invite(text,boolean) to authenticated;
commit;
