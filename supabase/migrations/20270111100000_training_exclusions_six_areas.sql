-- ---------------------------------------------------------------------------
-- Muscle groups someone doesn't care about: any of the six areas
-- ---------------------------------------------------------------------------
-- Find My Split asks what someone wants to prioritize and which muscle groups they don't care
-- about, from the same six areas (Harbir's call, 2026-12-04): Chest, Back, Shoulders, Arms, Quads
-- and Glutes & Hamstrings -- `legs` and `glutes` as saved (calves, abs and forearms are neither
-- prioritized nor left out). Until now only chest and glutes could be left out
-- (20261217100000_training_preferences.sql); this lets any of the six be.
--
-- Widening only: every answer saved before stays valid, nothing is rewritten, and an area is
-- still never both a priority and left out (users_training_preferences_agree_check, unchanged).

alter table public.users drop constraint users_training_exclusions_check;

alter table public.users add constraint users_training_exclusions_check
  check (
    training_exclusions <@ array['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes']::text[]
  );
