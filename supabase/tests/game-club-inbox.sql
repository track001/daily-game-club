-- Transactional production-schema regression: no synthetic data persisted. Run with database owner in a test or authorized environment.
begin;
select set_config('dgc.qa.a',gen_random_uuid()::text,true),set_config('dgc.qa.b',gen_random_uuid()::text,true),set_config('dgc.qa.c',gen_random_uuid()::text,true);
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
select v::uuid,'authenticated','authenticated',v||'@example.invalid','{}'::jsonb,'{}'::jsonb,now(),now() from unnest(array[current_setting('dgc.qa.a'),current_setting('dgc.qa.b'),current_setting('dgc.qa.c')]) v;
insert into public.dgc_profiles(user_id,display_name,discoverable) values (current_setting('dgc.qa.a')::uuid,'Inbox QA A',true),(current_setting('dgc.qa.b')::uuid,'Inbox QA B',true),(current_setting('dgc.qa.c')::uuid,'Inbox QA C',true);
insert into dgc_private.admins(user_id) values(current_setting('dgc.qa.c')::uuid);
select set_config('dgc.qa.code',(select friend_code::text from public.dgc_profiles where user_id=current_setting('dgc.qa.a')::uuid),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('dgc.qa.a'),true);
select public.dgc_friend_action('request',current_setting('dgc.qa.b')::uuid,null);
insert into public.dgc_requests(user_id,name,url,details,kind) values(auth.uid(),'Inbox QA private thread','https://example.invalid','Private QA message','help');
select set_config('dgc.qa.thread',(select id::text from public.dgc_requests where user_id=auth.uid() and name='Inbox QA private thread'),true);
do $$begin
 if (select count(*) from public.dgc_friend_activity() where event_type='request' and is_requester and actor_is_you)<>1 then raise exception 'Sender activity failed';end if;
 if (select count(*) from public.dgc_requests where id=current_setting('dgc.qa.thread')::uuid)<>1 then raise exception 'Owner inbox failed';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('dgc.qa.b'),true);
do $$begin
 if (select count(*) from public.dgc_friend_activity() where event_type='request' and not is_requester and not actor_is_you)<>1 then raise exception 'Recipient activity failed';end if;
 if exists(select 1 from public.dgc_requests where id=current_setting('dgc.qa.thread')::uuid) then raise exception 'Request leaked';end if;
 begin
  perform public.dgc_admin_inbox_senders(array[current_setting('dgc.qa.thread')::uuid]);
  raise exception 'Non-admin sender label visible';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.dgc_request_replies(request_id,body) values(current_setting('dgc.qa.thread')::uuid,'Unauthorized QA reply');
  raise exception 'Non-admin reply was allowed';
 exception when insufficient_privilege then null;end;
end$$;
select public.dgc_friend_action('accept',current_setting('dgc.qa.a')::uuid,null);
do $$begin
 if (select count(*) from public.dgc_friend_activity() where event_type='accepted' and actor_is_you)<>1 then raise exception 'Recipient acceptance activity failed';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('dgc.qa.a'),true);
do $$begin
 if (select count(*) from public.dgc_friend_activity() where event_type='accepted' and not actor_is_you)<>1 then raise exception 'Sender acceptance activity failed';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('dgc.qa.c'),true);
do $$begin
 if exists(select 1 from public.dgc_friend_activity()) then raise exception 'Activity leaked to unrelated account/admin';end if;
 if (select count(*) from public.dgc_requests where id=current_setting('dgc.qa.thread')::uuid)<>1 then raise exception 'Admin inbox cannot see thread';end if;
 if not exists(select 1 from public.dgc_admin_inbox_senders(array[current_setting('dgc.qa.thread')::uuid]) where player_name='Inbox QA A') then raise exception 'Admin sender label missing';end if;
end$$;
insert into public.dgc_request_replies(request_id,body) values(current_setting('dgc.qa.thread')::uuid,'Authorized QA reply');
update public.dgc_requests set status='replied' where id=current_setting('dgc.qa.thread')::uuid;
select public.dgc_accept_invite(current_setting('dgc.qa.code'));
select public.dgc_accept_invite(current_setting('dgc.qa.code'));
do $$begin
 if (select count(*) from public.dgc_friend_activity() where event_type='invite_accepted' and actor_is_you)<>1 then raise exception 'Invite duplicate or missing';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('dgc.qa.a'),true);
do $$begin
 if not exists(select 1 from public.dgc_request_replies where request_id=current_setting('dgc.qa.thread')::uuid and created_at is not null and body='Authorized QA reply') then raise exception 'Owner cannot see reply';end if;
 if (select count(*) from public.dgc_friend_activity() where event_type='invite_accepted' and not actor_is_you)<>1 then raise exception 'Inviter activity failed'; end if;
end$$;
select public.dgc_friend_action('block',current_setting('dgc.qa.b')::uuid,null);
do $$begin
 if exists(select 1 from public.dgc_friend_activity() where other_name='Inbox QA B') then raise exception 'Blocked player history visible';end if;
end$$;
select set_config('request.jwt.claim.sub',current_setting('dgc.qa.b'),true);
do $$begin
 if exists(select 1 from public.dgc_friend_activity()) then raise exception 'Blocked party sees activity';end if;
 if exists(select 1 from public.dgc_request_replies where request_id=current_setting('dgc.qa.thread')::uuid) then raise exception 'Reply leaked'; end if;
end$$;
rollback;
