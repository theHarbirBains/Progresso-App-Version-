-- A friend's Stats tab shows the same workout figures as your own (Harbir's call, 2026-12-03:
-- "friends' stats need to display in full -- only workout stats"): this week's workouts, sets and
-- volume, all-time sets and training time, and the most-trained muscle groups. The app works out
-- yours from your own history (ProfileScreen's YourTraining); someone else's sets never reach your
-- phone, so the API works theirs out here the same way -- only for someone canSeeActivity allows
-- (apps/api/src/social/relationship.ts), as their other figures are.
--
-- The app's rules: a week starts on Monday, in their own time zone; a set counts once finished,
-- holding what its exercise records, and never as a warm-up; a drop set is never a set of its own
-- but its weight x reps counts in volume; a muscle group's sets are its exercises' own (never a
-- muscle an exercise also works). Training time is each workout start to finish -- except one with
-- cardio, whose total (strength training and cardio together) the API works out from what this
-- hands it, with feed/workout-cardio.ts's totalMinutes, so that rule stays in one place there.
-- Nothing is stored.

create function public.person_training_figures(
  p_owner uuid,
  p_include_trainer_logged boolean,
  p_zone text
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with zone as (
    select public.achievement_zone(p_zone) as name
  ),
  visible as (
    select w.id, w.performed_at, w.completed_at
    from public.workouts w
    where w.user_id = p_owner
      and w.completed_at is not null
      and w.deleted_at is null
      and (p_include_trainer_logged or w.logged_by is null)
  ),
  -- Every finished set, warm-ups and drops too: a workout's lifting time is measured by them.
  finished as (
    select v.id as workout_id, s.completed_at, s.is_warmup, s.is_drop, we.measurement_type,
      e.muscle_group::text as muscle_group, s.weight_kg, s.reps, s.duration_seconds
    from visible v
    join public.workout_exercises we on we.workout_id = v.id and we.deleted_at is null
    join public.exercises e on e.id = we.exercise_id
    join public.sets s on s.workout_exercise_id = we.id and s.deleted_at is null
    where s.completed_at is not null
  ),
  -- What counts: holding what its exercise records, never a warm-up.
  logged as (
    select f.*
    from finished f
    where not f.is_warmup
      and case f.measurement_type
        when 'weight_reps' then f.weight_kg is not null and f.reps is not null
        when 'bodyweight' then f.reps is not null
        when 'timed' then f.duration_seconds is not null
        else false
      end
  ),
  this_week as (
    select v.id
    from visible v, zone z
    where date_trunc('week', v.performed_at at time zone z.name)
      = date_trunc('week', now() at time zone z.name)
  ),
  cardio as (
    select c.workout_id, sum(c.duration_seconds) as seconds
    from public.workout_cardio c
    join visible v on v.id = c.workout_id
    group by c.workout_id
  ),
  muscles as (
    select l.muscle_group, count(*) as sets
    from logged l
    where not l.is_drop
    group by l.muscle_group
    order by count(*) desc, l.muscle_group
    limit 5
  )
  select jsonb_build_object(
    'this_week_workouts', (select count(*) from this_week),
    'this_week_sets', (
      select count(*) from logged l join this_week t on t.id = l.workout_id where not l.is_drop
    ),
    'this_week_volume_kg', coalesce((
      select sum(l.weight_kg * l.reps)
      from logged l
      join this_week t on t.id = l.workout_id
      where l.measurement_type = 'weight_reps'
    ), 0),
    'total_sets', (select count(*) from logged where not is_drop),
    -- Workouts without cardio: start to finish, to the minute, as the app's
    -- computeDurationMinutes.
    'plain_minutes', coalesce((
      select sum(round(extract(epoch from v.completed_at - v.performed_at) / 60))
      from visible v
      where v.completed_at > v.performed_at
        and not exists (select 1 from cardio c where c.workout_id = v.id)
    ), 0),
    -- Workouts with cardio: what the API's totalMinutes needs for each.
    'cardio_workouts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'performed_at', v.performed_at,
        'completed_at', v.completed_at,
        'cardio_seconds', c.seconds,
        'has_strength', exists (
          select 1 from logged l where l.workout_id = v.id and not l.is_drop
        ),
        'set_times', coalesce((
          select jsonb_agg(f.completed_at) from finished f where f.workout_id = v.id
        ), '[]'::jsonb)
      ))
      from visible v
      join cardio c on c.workout_id = v.id
    ), '[]'::jsonb),
    'muscle_groups', coalesce((
      select jsonb_agg(
        jsonb_build_object('group', m.muscle_group, 'sets', m.sets)
        order by m.sets desc, m.muscle_group
      )
      from muscles m
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.person_training_figures(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.person_training_figures(uuid, boolean, text) to service_role;
