-- A personal invitation represents the owner’s consent; its recipient accepts it.
-- Username discovery still uses the separate request/accept workflow.
create or replace function dgc_private.accept_invite(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); owner_id uuid; token uuid; normalized text:=upper(regexp_replace(btrim(coalesce(p_token,'')),'[[:space:]-]','','g'));
begin
 if me is null or not exists(select 1 from public.dgc_profiles where user_id=me and length(trim(display_name))>0) then
  raise exception 'Set up your profile first';
 end if;
 if btrim(p_token) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  token:=btrim(p_token)::uuid;
  select user_id into owner_id from public.dgc_profiles where friend_code=token for share;
 elsif normalized ~ '^[0-9A-F]{12}$' then
  select user_id,friend_code into owner_id,token from public.dgc_profiles where friend_short_code=normalized for share;
 end if;
 if owner_id is null or owner_id=me or dgc_private.is_blocked(me,owner_id) then
  raise exception 'This invitation is unavailable';
 end if;
 insert into dgc_private.friendships(requester,recipient,accepted) values(owner_id,me,true)
 on conflict ((least(requester,recipient)),(greatest(requester,recipient))) do update set accepted=true;
 return dgc_private.player_profile(null,token);
end $$;
revoke all on function dgc_private.accept_invite(text) from public,anon,authenticated;
grant execute on function dgc_private.accept_invite(text) to authenticated;
create or replace function public.dgc_accept_invite(p_token text)
returns jsonb language sql security invoker set search_path='' as $$select dgc_private.accept_invite(p_token)$$;
revoke all on function public.dgc_accept_invite(text) from public,anon,authenticated;
grant execute on function public.dgc_accept_invite(text) to authenticated;
