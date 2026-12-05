-- The oldest build of the app each platform may still use (Harbir's call, 2026-12-05: "I want users
-- to have to update to the latest build in order to use the app").
--
-- The app reads its row as it opens and whenever it comes back to the front -- signed in or not,
-- so it's readable by anyone -- and a build older than `build` shows only Update Progresso, which
-- opens `update_url`. Nothing else in the app works on an older build. A read that fails lets the
-- app open as usual: a phone offline, or this table out of reach, never locks anyone out.
--
-- Only the server changes it, in a migration: when a new build is out and can be installed (on
-- TestFlight now, the App Store later), `update public.app_minimum_builds set build = <it>,
-- updated_at = now() where platform = 'ios'`. Never before it can be installed -- that would lock
-- everyone out with nothing to update to. Builds made before this (56 and older) don't check, so
-- they can't be made to update; 57 is the first that can.

create table public.app_minimum_builds (
  platform text primary key check (platform in ('ios', 'android')),
  build integer not null check (build >= 0),
  update_url text not null check (update_url ~ '^(https|itms-beta|itms-apps)://'),
  updated_at timestamptz not null default now()
);

comment on table public.app_minimum_builds is
  'The oldest app build each platform may still use, and where to update. Read by anyone; changed only by migrations.';

alter table public.app_minimum_builds enable row level security;
revoke all on public.app_minimum_builds from anon, authenticated;
grant select on public.app_minimum_builds to anon, authenticated;

create policy "Anyone can read the minimum builds"
  on public.app_minimum_builds for select
  to anon, authenticated
  using (true);

-- Build 57 is the first that checks, so requiring it holds back no one; TestFlight is where it
-- comes from until the App Store release (then update_url becomes the App Store's).
insert into public.app_minimum_builds (platform, build, update_url)
values ('ios', 57, 'itms-beta://beta.itunes.apple.com/v1/app/6814102541');
