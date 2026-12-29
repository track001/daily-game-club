-- Planned schema for a dedicated Daily Game Club Supabase project.
-- Apply only after the project is selected and Google OAuth is configured.
create table public.game_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('game','feature','broken_link')),
 title text not null check (char_length(title) between 3 and 160),
 details text not null default '',
 status text not null default 'pending' check (status in ('pending','approved','declined','completed')),
 admin_reason text check (admin_reason in ('paid','paywall','duplicate','not_free','not_supported','other')),
 admin_message text,
 created_at timestamptz not null default now(),
 responded_at timestamptz
);
alter table public.game_requests enable row level security;
create policy "request owner can read" on public.game_requests for select to authenticated using ((select auth.uid())=user_id);
create policy "request owner can submit" on public.game_requests for insert to authenticated with check ((select auth.uid())=user_id and status='pending' and admin_reason is null and admin_message is null and responded_at is null);
-- No direct client update/delete policies: admin replies require a server-side
-- authenticated and authorized endpoint. Never use user_metadata for admin access.
create index game_requests_owner_created_idx on public.game_requests(user_id,created_at desc);
-- Example response reason labels: Paid game; Subscription/paywall; Duplicate;
-- Not free; Not currently supported; Other (custom explanation).
