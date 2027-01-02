-- Participant-only, server-authored friend activity. No client inserts or updates.
-- An accepted legacy relationship's created_at is NOT necessarily its acceptance time.
begin;
lock table dgc_private.friendships in share row exclusive mode;
create table dgc_private.friend_activity (
 id uuid primary key default gen_random_uuid(),
 requester uuid not null references public.dgc_profiles(user_id) on delete cascade,
 recipient uuid not null references public.dgc_profiles(user_id) on delete cascade,
 actor_id uuid references public.dgc_profiles(user_id) on delete set null,
 event_type text not null check(event_type in ('request','accepted','invite_accepted','legacy_friend')),
 event_at timestamptz not null default clock_timestamp(),
 check(requester<>recipient),
 check(actor_id is null or actor_id in (requester,recipient))
);
create index dgc_friend_activity_requester_idx on dgc_private.friend_activity(requester,event_at desc,id desc);
create index dgc_friend_activity_recipient_idx on dgc_private.friend_activity(recipient,event_at desc,id desc);
create index dgc_friend_activity_actor_idx on dgc_private.friend_activity(actor_id) where actor_id is not null;
alter table dgc_private.friend_activity enable row level security;
revoke all on dgc_private.friend_activity from public,anon,authenticated;

insert into dgc_private.friend_activity(requester,recipient,actor_id,event_type,event_at)
select requester,recipient,case when accepted then null else requester end,
 case when accepted then 'legacy_friend' else 'request' end,created_at
from dgc_private.friendships;

create function dgc_private.record_friend_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); kind text;
begin
 if actor is not null and actor not in (new.requester,new.recipient) then actor:=null; end if;
 if tg_op='INSERT' then
  kind:=case when new.accepted then 'invite_accepted' else 'request' end;
  if not new.accepted then actor:=new.requester; end if;
 elsif tg_op='UPDATE' and not old.accepted and new.accepted then
  -- A requester can also consent via the other player's shareable invitation.
  kind:=case when actor=new.requester then 'invite_accepted' else 'accepted' end;
 else
  return new; -- Idempotent re-acceptance, unrelated updates and existing row do not add events.
 end if;
 insert into dgc_private.friend_activity(requester,recipient,actor_id,event_type)
 values(new.requester,new.recipient,actor,kind);
 return new;
end $$;
revoke all on function dgc_private.record_friend_activity() from public,anon,authenticated;
create trigger dgc_friend_activity_capture
after insert or update of accepted on dgc_private.friendships
for each row execute function dgc_private.record_friend_activity();

-- No target user argument. Even administrators receive only their OWN activity here.
-- Blocking suppresses both sides' history; private block/decline actions are not exposed.
create function dgc_private.friend_activity_page(p_limit integer default 26,p_offset integer default 0)
returns table(id uuid,event_type text,other_name text,is_requester boolean,actor_is_you boolean,event_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'Sign in first' using errcode='42501'; end if;
 return query
 select e.id,e.event_type,p.display_name,e.requester=me,e.actor_id=me,e.event_at
 from dgc_private.friend_activity e
 join public.dgc_profiles p on p.user_id=case when e.requester=me then e.recipient else e.requester end
 where (e.requester=me or e.recipient=me) and not dgc_private.is_blocked(me,p.user_id)
 order by e.event_at desc,e.id desc
 limit least(greatest(coalesce(p_limit,26),1),101)
 offset greatest(coalesce(p_offset,0),0);
end $$;
revoke all on function dgc_private.friend_activity_page(integer,integer) from public,anon,authenticated;
grant execute on function dgc_private.friend_activity_page(integer,integer) to authenticated;
create function public.dgc_friend_activity(p_limit integer default 26,p_offset integer default 0)
returns table(id uuid,event_type text,other_name text,is_requester boolean,actor_is_you boolean,event_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select * from dgc_private.friend_activity_page(p_limit,p_offset)
$$;
revoke all on function public.dgc_friend_activity(integer,integer) from public,anon,authenticated;
grant execute on function public.dgc_friend_activity(integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
