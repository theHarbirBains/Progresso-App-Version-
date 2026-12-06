-- Where each lift stands on the trophy case's podium (Harbir's call, 2026-12-06: "the 1 rep maxes
-- should not be organized by highest to lowest" -- the person chooses where each is shown, for the
-- one, two or three they fill in). 1 is the top step in the middle (gold), 2 the step on its left
-- (silver), 3 the one on its right (bronze). Null is no choice made: those lifts take the places
-- left, heaviest first, as every case did before -- so nothing already shown moves.
--
-- One lift a place for a person. The check is made at the end of each statement (deferrable,
-- initially immediate), so two lifts can swap places in one upsert.

alter table public.profile_trophy_lifts
  add column place smallint check (place between 1 and 3);

alter table public.profile_trophy_lifts
  add constraint profile_trophy_lifts_one_lift_a_place unique (user_id, place)
  deferrable initially immediate;

comment on column public.profile_trophy_lifts.place is
  'Where the person put it on the podium: 1 the top step (middle), 2 left, 3 right; null = by weight.';
