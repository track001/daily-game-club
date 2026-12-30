begin;
create table if not exists dgc_private.admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table dgc_private.admins enable row level security;
revoke all on dgc_private.admins from public,anon,authenticated;
create or replace function dgc_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from dgc_private.admins a where a.user_id=auth.uid());
$$;
revoke all on function dgc_private.is_admin() from public,anon;
grant execute on function dgc_private.is_admin() to authenticated;
create or replace function public.dgc_is_admin() returns boolean language sql stable security invoker set search_path='' as $$ select dgc_private.is_admin() $$;
revoke all on function public.dgc_is_admin() from public,anon;
grant execute on function public.dgc_is_admin() to authenticated;
alter table public.dgc_requests add column if not exists kind text not null default 'game' check(kind in ('game','bug'));
alter table public.dgc_requests add column if not exists status text not null default 'open' check(status in ('open','replied','closed'));
-- Owner can submit new requests, but only the admin may choose their status.
revoke insert on public.dgc_requests from authenticated;
grant insert(user_id,name,url,details,kind) on public.dgc_requests to authenticated;
grant update(status) on public.dgc_requests to authenticated;
create policy dgc_admin_request_select on public.dgc_requests for select to authenticated using ((select dgc_private.is_admin()));
create policy dgc_admin_request_status on public.dgc_requests for update to authenticated using ((select dgc_private.is_admin())) with check ((select dgc_private.is_admin()));
-- The pre-existing FOR ALL owner policy must not permit owner status edits.
drop policy dgc_own_requests on public.dgc_requests;
create policy dgc_owner_request_select on public.dgc_requests for select to authenticated using (user_id=(select auth.uid()));
create policy dgc_owner_request_insert on public.dgc_requests for insert to authenticated with check (user_id=(select auth.uid()) and status='open');
create table public.dgc_request_replies(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.dgc_requests(id) on delete cascade,author_id uuid not null default auth.uid() references auth.users(id),body text not null check(length(trim(body)) between 1 and 3000),created_at timestamptz not null default now());
create index dgc_reply_request_idx on public.dgc_request_replies(request_id,created_at);
alter table public.dgc_request_replies enable row level security;
revoke all on public.dgc_request_replies from public,anon,authenticated;
grant select on public.dgc_request_replies to authenticated;
grant insert(request_id,body) on public.dgc_request_replies to authenticated;
create policy dgc_reply_reader on public.dgc_request_replies for select to authenticated using ((select dgc_private.is_admin()) or exists(select 1 from public.dgc_requests r where r.id=request_id and r.user_id=(select auth.uid())));
create policy dgc_reply_admin on public.dgc_request_replies for insert to authenticated with check ((select dgc_private.is_admin()) and author_id=(select auth.uid()));
create table public.dgc_audit_events(id bigint generated always as identity primary key,user_id uuid not null,event_type text not null,event_at timestamptz not null default now(),session_id text,object_id text);
create index dgc_audit_recent_idx on public.dgc_audit_events(event_at desc);
create unique index dgc_audit_session_once on public.dgc_audit_events(user_id,session_id) where event_type='Game Club session observed' and session_id is not null;
alter table public.dgc_audit_events enable row level security;
revoke all on public.dgc_audit_events from public,anon,authenticated;
grant select on public.dgc_audit_events to authenticated;
create policy dgc_admin_audit_read on public.dgc_audit_events for select to authenticated using ((select dgc_private.is_admin()));
create or replace function dgc_private.log_change() returns trigger language plpgsql security definer set search_path='' as $$
 declare uid uuid:=auth.uid(); obj text;
 begin
 if uid is null then return null;end if;
 obj:=coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id');
 insert into public.dgc_audit_events(user_id,event_type,object_id) values(uid,tg_table_name||' '||lower(tg_op),obj);
 return null;end $$;
revoke all on function dgc_private.log_change() from public,anon,authenticated;
create trigger dgc_audit_profile after insert or update or delete on public.dgc_profiles for each row execute function dgc_private.log_change();
create trigger dgc_audit_results after insert or update or delete on public.dgc_results for each row execute function dgc_private.log_change();
create trigger dgc_audit_shares after insert or delete on public.dgc_shares for each row execute function dgc_private.log_change();
create trigger dgc_audit_requests after insert or update on public.dgc_requests for each row execute function dgc_private.log_change();
create trigger dgc_audit_replies after insert on public.dgc_request_replies for each row execute function dgc_private.log_change();
create or replace function dgc_private.observe_session() returns void language plpgsql security definer set search_path='' as $$
 begin
 if auth.uid() is null or auth.jwt()->>'session_id' is null then return;end if;
 insert into public.dgc_audit_events(user_id,event_type,session_id) values(auth.uid(),'Game Club session observed',auth.jwt()->>'session_id') on conflict do nothing;
 end $$;
revoke all on function dgc_private.observe_session() from public,anon;
grant execute on function dgc_private.observe_session() to authenticated;
create or replace function public.dgc_observe_session() returns void language sql security invoker set search_path='' as $$ select dgc_private.observe_session() $$;
revoke all on function public.dgc_observe_session() from public,anon;
grant execute on function public.dgc_observe_session() to authenticated;
create or replace function dgc_private.request_email(p_request uuid) returns text language sql stable security definer set search_path='' as $$
 select u.email from public.dgc_requests r join auth.users u on u.id=r.user_id where r.id=p_request and dgc_private.is_admin();
$$;
revoke all on function dgc_private.request_email(uuid) from public,anon;
grant execute on function dgc_private.request_email(uuid) to authenticated;
create or replace function public.dgc_request_email(p_request uuid) returns text language sql stable security invoker set search_path='' as $$ select dgc_private.request_email(p_request) $$;
revoke all on function public.dgc_request_email(uuid) from public,anon;
grant execute on function public.dgc_request_email(uuid) to authenticated;
commit;
