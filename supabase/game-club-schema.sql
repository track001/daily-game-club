-- Isolated Daily Game Club tables. Apply once to the APPROVED project.
begin;
create table public.dgc_profiles (user_id uuid primary key references auth.users(id) on delete cascade, display_name text not null check(length(display_name) between 1 and 60), first_name text not null default '' check(length(first_name)<=60), last_name text not null default '' check(length(last_name)<=60), avatar text not null default '' check(length(avatar)<=280000));
create table public.dgc_results (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, game_id text not null check(length(game_id)<=50), played_on date not null, result text not null check(length(result) between 1 and 2000), visibility text not null default 'private' check(visibility in ('private','profile','archived')), created_at timestamptz not null default now(), unique(user_id,game_id,played_on));
create index dgc_results_feed_idx on public.dgc_results(played_on,visibility);
create table public.dgc_shares (token uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, result_ids uuid[] not null check(cardinality(result_ids) between 1 and 50), created_at timestamptz not null default now());
create table public.dgc_requests (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, name text not null check(length(name) between 1 and 100), url text not null check(length(url)<=500 and url ~ '^https?://'), details text not null check(length(details)<=1000), created_at timestamptz not null default now());
alter table public.dgc_profiles enable row level security;
alter table public.dgc_results enable row level security;
alter table public.dgc_shares enable row level security;
alter table public.dgc_requests enable row level security;
revoke all on public.dgc_profiles,public.dgc_results,public.dgc_shares,public.dgc_requests from anon,authenticated;
grant select,insert,update,delete on public.dgc_profiles,public.dgc_results to authenticated;
grant select,insert,delete on public.dgc_shares to authenticated;
grant select,insert on public.dgc_requests to authenticated;
create policy dgc_own_profile on public.dgc_profiles for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy dgc_own_results on public.dgc_results for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy dgc_own_shares on public.dgc_shares for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy dgc_own_requests on public.dgc_requests for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
-- Private privileged helpers export only explicitly opted-in fields, never emails, names or avatars.
create schema if not exists dgc_private;
revoke all on schema dgc_private from public;
grant usage on schema dgc_private to anon,authenticated;
create function dgc_private.read_share(p_token uuid) returns table(id uuid, game_id text, played_on date, result text, display_name text) language sql stable security definer set search_path='' as $$
 select r.id,r.game_id,r.played_on,r.result,coalesce(p.display_name,'Club player') from public.dgc_shares s join public.dgc_results r on r.id=any(s.result_ids) and r.user_id=s.user_id left join public.dgc_profiles p on p.user_id=s.user_id where s.token=p_token and r.visibility <> 'archived' order by r.played_on desc,r.created_at;
$$;
revoke all on function dgc_private.read_share(uuid) from public;
grant execute on function dgc_private.read_share(uuid) to anon,authenticated;
create function public.dgc_read_share(p_token uuid) returns table(id uuid,game_id text,played_on date,result text,display_name text) language sql stable security invoker set search_path='' as $$ select * from dgc_private.read_share(p_token) $$;
revoke all on function public.dgc_read_share(uuid) from public;
grant execute on function public.dgc_read_share(uuid) to anon,authenticated;
create function dgc_private.daily_results(p_day date) returns table(id uuid,game_id text,played_on date,result text,display_name text) language sql stable security definer set search_path='' as $$
 select r.id,r.game_id,r.played_on,r.result,coalesce(p.display_name,'Club player') from public.dgc_results r left join public.dgc_profiles p on p.user_id=r.user_id where (select auth.uid()) is not null and r.played_on=p_day and r.visibility='profile' order by r.created_at desc;
$$;
revoke all on function dgc_private.daily_results(date) from public;
grant execute on function dgc_private.daily_results(date) to authenticated;
create function public.dgc_daily_results(p_day date) returns table(id uuid,game_id text,played_on date,result text,display_name text) language sql stable security invoker set search_path='' as $$ select * from dgc_private.daily_results(p_day) $$;
revoke all on function public.dgc_daily_results(date) from public;
grant execute on function public.dgc_daily_results(date) to authenticated;
create function public.dgc_create_share(p_ids uuid[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_token uuid; v_count integer; begin
 if auth.uid() is null or cardinality(p_ids) not between 1 and 50 then raise exception 'Choose 1 to 50 results'; end if;
 select count(*) into v_count from public.dgc_results where id=any(p_ids) and user_id=auth.uid() and visibility<>'archived';
 if v_count<>cardinality(p_ids) then raise exception 'Only your non-archived results may be shared'; end if;
 insert into public.dgc_shares(user_id,result_ids) values(auth.uid(),p_ids) returning token into v_token; return v_token;
end $$;
revoke all on function public.dgc_create_share(uuid[]) from public;
grant execute on function public.dgc_create_share(uuid[]) to authenticated;
commit;
