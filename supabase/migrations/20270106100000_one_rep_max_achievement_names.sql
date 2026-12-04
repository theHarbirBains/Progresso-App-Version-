-- PRs are top sets now, and a true one-rep max is a 1 Rep Max (Harbir's call, 2026-12-03: "let's
-- just call 1 rep max, 1 rep max and PRs for everything else where a top set is"). The two
-- achievements that count true 1RMs are renamed for what they count. Their rule is unchanged --
-- the true 1RMs held (person_profile_totals' pr_count) -- so no level is awarded or taken back
-- and nobody's AP moves: only the words change, and the ids stay.

update public.achievement_definitions
set title = 'First 1 Rep Max',
  description = 'Set your first true 1 rep max',
  goal_label = '1 rep maxes held'
where id = 'first-pr';

update public.achievement_definitions
set description = 'Hold true 1 rep maxes',
  goal_label = '1 rep maxes held'
where id = 'record-breaker';
