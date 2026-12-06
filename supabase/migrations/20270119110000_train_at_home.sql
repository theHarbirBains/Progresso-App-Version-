-- Where do you train? is Full Gym or Home (Harbir's call, 2026-12-06), and Home goes on to what they
-- have at home (users.home_equipment, 20261220100000) -- so the splits he writes for home can be
-- recommended from it. 'home' joins the answers; the older 'dumbbells' and 'bodyweight' stay valid
-- for the accounts that gave them (nothing saved is changed), though they're no longer offered.

alter table public.users drop constraint users_equipment_access_check;
alter table public.users add constraint users_equipment_access_check
  check (equipment_access is null
    or equipment_access in ('full_gym', 'home', 'dumbbells', 'bodyweight'));
