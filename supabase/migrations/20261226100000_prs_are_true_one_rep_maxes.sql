-- A PR is a true 1RM (Harbir's call, 2026-12-03 -- "PR should be one rep max").
--
-- person_profile_totals.pr_count -- a profile's PRs figure, and through achievement_metrics the
-- "prs" figure behind First PR and Record Breaker -- counted every rep-count PR (rep_prs) as well
-- as every true 1RM (one_rep_maxes). It now counts the true 1RMs alone. Nothing is deleted:
-- rep_prs is still kept by the same triggers. Since achievements follow what's logged
-- (20261210100000), the next award run takes back First PR and Record Breaker levels that a
-- person's true 1RMs no longer reach, with their AP -- Harbir approved that knowingly.
--
-- Only the PR count changes: the function is otherwise exactly 20261207100000's.

create or replace function public.person_profile_totals(p_owner uuid, p_include_trainer_logged boolean)
returns table (
  total_volume_kg numeric,
  pr_count integer,
  best_month_workouts integer,
  total_sets integer,
  total_reps integer,
  training_minutes integer,
  one_rep_max_count integer,
  exercise_count integer,
  best_session_volume_kg numeric,
  bodyweight_reps integer,
  timed_seconds integer,
  group_workouts integer,
  committed_months integer,
  strong_weeks integer,
  likes_received integer,
  likes_given integer
)
language sql
stable
security definer
set search_path = public
as $$
  with visible as (
    select w.id, w.performed_at, w.completed_at, w.group_id
    from public.workouts w
    where w.user_id = p_owner
      and w.completed_at is not null
      and w.deleted_at is null
      and (p_include_trainer_logged or w.logged_by is null)
  ),
  -- Every finished set that holds what its exercise records.
  done as (
    select v.id as workout_id, we.exercise_id, we.measurement_type, s.weight_kg, s.reps,
      s.duration_seconds, s.is_drop
    from visible v
    join public.workout_exercises we on we.workout_id = v.id and we.deleted_at is null
    join public.sets s on s.workout_exercise_id = we.id and s.deleted_at is null
    where s.completed_at is not null
      and not s.is_warmup
      and case we.measurement_type
        when 'weight_reps' then s.weight_kg is not null and s.reps is not null and s.reps > 0
        when 'bodyweight' then s.reps is not null and s.reps > 0
        when 'timed' then s.duration_seconds is not null
      end
  ),
  lifted as (
    select workout_id, weight_kg * reps as volume
    from done
    where measurement_type = 'weight_reps'
  ),
  -- Every PR they hold now, from a workout that counts: a weighted exercise's PR is its true 1RM
  -- (Harbir's call, 2026-12-03). The heaviest at another rep count (rep_prs) is still kept, for
  -- the app's reading of singles, but is never counted as a PR.
  held as (
    select 'max' as kind
    from public.one_rep_maxes o
    join public.sets s on s.id = o.source_set_id
    join public.workout_exercises we on we.id = s.workout_exercise_id
    join visible v on v.id = we.workout_id
    where o.user_id = p_owner
  ),
  months as (
    select count(*) as n from visible group by date_trunc('month', performed_at)
  ),
  weeks as (
    select count(*) as n from visible group by date_trunc('week', performed_at)
  )
  select
    coalesce((select sum(volume) from lifted), 0) as total_volume_kg,
    (select count(*)::integer from held) as pr_count,
    coalesce((select max(n)::integer from months), 0) as best_month_workouts,
    (select count(*)::integer from done where not is_drop) as total_sets,
    coalesce((
      select sum(reps)::integer from done where measurement_type in ('weight_reps', 'bodyweight')
    ), 0) as total_reps,
    -- From start to finish, at most six hours a workout, so one left open overnight never counts
    -- as a night's training.
    coalesce((
      select sum(least(extract(epoch from (completed_at - performed_at)) / 60, 360))::integer
      from visible
      where completed_at > performed_at
    ), 0) as training_minutes,
    (select count(*)::integer from held where kind = 'max') as one_rep_max_count,
    (select count(distinct exercise_id)::integer from done) as exercise_count,
    coalesce((
      select max(total) from (select sum(volume) as total from lifted group by workout_id) sessions
    ), 0) as best_session_volume_kg,
    coalesce((
      select sum(reps)::integer from done where measurement_type = 'bodyweight'
    ), 0) as bodyweight_reps,
    coalesce((
      select sum(duration_seconds)::integer from done where measurement_type = 'timed'
    ), 0) as timed_seconds,
    (select count(*)::integer from visible where group_id is not null) as group_workouts,
    (select count(*)::integer from months where n >= 12) as committed_months,
    (select count(*)::integer from weeks where n >= 3) as strong_weeks,
    (
      select count(*)::integer
      from public.workout_likes l
      join visible v on v.id = l.workout_id
      where l.user_id <> p_owner
    ) as likes_received,
    (
      select count(*)::integer
      from public.workout_likes l
      join public.workouts w on w.id = l.workout_id
      where l.user_id = p_owner and w.user_id <> p_owner
    ) as likes_given;
$$;
