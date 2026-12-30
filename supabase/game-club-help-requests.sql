-- The existing private support inbox also accepts account and general help requests.
begin;
alter table public.dgc_requests drop constraint dgc_requests_kind_check;
alter table public.dgc_requests add constraint dgc_requests_kind_check
 check (kind in ('game','bug','help'));
commit;
