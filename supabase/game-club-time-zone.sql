-- NULL means use the current browser/device clock's IANA time zone.
-- An explicit override stays private under the existing profile-owner RLS.
alter table public.dgc_profiles add column if not exists time_zone text;
alter table public.dgc_profiles add constraint dgc_profiles_time_zone_length
  check (time_zone is null or (length(time_zone) between 1 and 100 and time_zone ~ '^[A-Za-z0-9_+/-]+$'));
comment on column public.dgc_profiles.time_zone is 'Private IANA time-zone preference; NULL follows the device.';
