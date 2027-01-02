-- Admin queue sender attribution without broadening profile access.
begin;
create function dgc_private.inbox_senders(p_requests uuid[])
returns table(request_id uuid,player_name text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not dgc_private.is_admin() then raise exception 'Administrator access required' using errcode='42501';end if;
 return query select r.id,coalesce(nullif(p.display_name,''),'Player without a profile')
 from public.dgc_requests r left join public.dgc_profiles p on p.user_id=r.user_id
 where r.id=any(coalesce(p_requests[1:26],array[]::uuid[]));
end $$;
revoke all on function dgc_private.inbox_senders(uuid[]) from public,anon,authenticated;
grant execute on function dgc_private.inbox_senders(uuid[]) to authenticated;
create function public.dgc_admin_inbox_senders(p_requests uuid[])
returns table(request_id uuid,player_name text)
language sql stable security invoker set search_path='' as $$select * from dgc_private.inbox_senders(p_requests)$$;
revoke all on function public.dgc_admin_inbox_senders(uuid[]) from public,anon,authenticated;
grant execute on function public.dgc_admin_inbox_senders(uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
