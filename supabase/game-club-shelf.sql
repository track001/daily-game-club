begin;
create table public.dgc_shelves (
 user_id uuid primary key references auth.users(id) on delete cascade,
 game_ids text[] not null check(cardinality(game_ids)<=200),
 updated_at timestamptz not null default now()
);
alter table public.dgc_shelves enable row level security;
revoke all on public.dgc_shelves from public,anon,authenticated;
grant select,insert,update on public.dgc_shelves to authenticated;
create policy dgc_shelf_owner_select on public.dgc_shelves for select to authenticated using (user_id=(select auth.uid()));
create policy dgc_shelf_owner_insert on public.dgc_shelves for insert to authenticated with check (user_id=(select auth.uid()));
create policy dgc_shelf_owner_update on public.dgc_shelves for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
commit;
