-- The trophy case (Harbir's call, 2026-12-03): a person's one-rep maxes on the squat, bench press
-- and deadlift, as they type them in Edit Profile -- never filled in from what's logged -- shown on
-- their profile under the montage (or under followers and following) to whoever can see their
-- activity. It replaces the display case read from logged true 1RMs (8052393): nothing here is a
-- record, and nothing logged changes it or is changed by it.
--
-- Each is optional: a lift left empty has no row, and only the lifts with one show. Weights are in
-- kilograms, as every weight is (shown in the person's unit). Only the owner writes their own,
-- straight from the app under own-row RLS; the API reads them for a profile (service role) where
-- canSeeActivity allows. Deleting an account deletes them with it (the cascade).

create table public.profile_trophy_lifts (
  user_id uuid not null references auth.users (id) on delete cascade,
  lift text not null check (lift in ('squat', 'bench', 'deadlift')),
  weight_kg numeric(6, 2) not null check (weight_kg > 0 and weight_kg <= 700),
  updated_at timestamptz not null default now(),
  primary key (user_id, lift)
);

comment on table public.profile_trophy_lifts is
  'The trophy case: one-rep maxes a person typed in Edit Profile (squat, bench, deadlift), shown on their profile to whoever can see their activity. Typed, never worked out from what''s logged.';

alter table public.profile_trophy_lifts enable row level security;

create policy profile_trophy_lifts_select_own on public.profile_trophy_lifts
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_trophy_lifts_insert_own on public.profile_trophy_lifts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy profile_trophy_lifts_update_own on public.profile_trophy_lifts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy profile_trophy_lifts_delete_own on public.profile_trophy_lifts
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.profile_trophy_lifts from anon;
grant select, insert, update, delete on public.profile_trophy_lifts to authenticated;

-- When each was last changed, kept by the database.
create function public.trg_profile_trophy_lifts_touched()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profile_trophy_lifts_touched
before update on public.profile_trophy_lifts
for each row execute function public.trg_profile_trophy_lifts_touched();
