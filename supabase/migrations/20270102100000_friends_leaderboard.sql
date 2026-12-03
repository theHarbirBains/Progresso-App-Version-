-- The friends leaderboard (Harbir's call, 2026-12-03): you and the people you follow, ranked by
-- Rank (lifetime AP), weight lifted, sets, workouts or one muscle group's sets -- the workout
-- boards this month or all time (his picks). The API decides who's on a board (you, and the
-- people whose follow you're accepted on -- never anyone blocked either way) and hands their ids
-- here; this works out each one's figure in one read, so no row limit is ever hit.
--
-- The profile's rules (person_training_figures, 20261229100000): a finished, undeleted workout;
-- a set once finished, holding what its exercise records, never a warm-up; a drop set never a set
-- of its own but its weight x reps in volume; a muscle group's sets are its exercises' own. Your own
-- workouts count as your profile counts them -- a trainer's logging for you included -- and
-- everyone else's as their profile shows them to you, without. "This month" is the viewer's
-- calendar month, in their own time zone, so everyone on the board is measured over the same days.
-- Each person comes back with whether they show their rank (users.show_rank): the API leaves
-- anyone hiding it off the Rank board. Nothing is stored.

create function public.leaderboard_figures(
  p_people uuid[],
  p_viewer uuid,
  p_metric text,
  p_this_month boolean,
  p_zone text,
  p_muscle text default null
)
returns table (user_id uuid, value numeric, shows_rank boolean)
language sql
stable
security definer
set search_path = public
as $$
  with zone as (
    select public.achievement_zone(p_zone) as name
  ),
  since as (
    select case
      when p_this_month then date_trunc('month', now() at time zone z.name) at time zone z.name
    end as at
    from zone z
  ),
  people as (
    select distinct unnest(p_people) as id
  ),
  visible as (
    select w.id, w.user_id
    from public.workouts w, since
    where w.user_id = any(p_people)
      and w.completed_at is not null
      and w.deleted_at is null
      and (w.user_id = p_viewer or w.logged_by is null)
      and (since.at is null or w.performed_at >= since.at)
  ),
  logged as (
    select v.user_id, s.is_drop, we.measurement_type, e.muscle_group::text as muscle_group,
      s.weight_kg, s.reps
    from visible v
    join public.workout_exercises we on we.workout_id = v.id and we.deleted_at is null
    join public.exercises e on e.id = we.exercise_id
    join public.sets s on s.workout_exercise_id = we.id and s.deleted_at is null
    where s.completed_at is not null
      and not s.is_warmup
      and case we.measurement_type
        when 'weight_reps' then s.weight_kg is not null and s.reps is not null
        when 'bodyweight' then s.reps is not null
        when 'timed' then s.duration_seconds is not null
        else false
      end
  )
  select p.id,
    coalesce(case p_metric
      when 'ap' then (
        select sum(a.ap) from public.achievement_awards a where a.user_id = p.id
      )
      when 'workouts' then (select count(*) from visible v where v.user_id = p.id)
      when 'sets' then (
        select count(*) from logged l where l.user_id = p.id and not l.is_drop
      )
      when 'volume' then (
        select sum(l.weight_kg * l.reps)
        from logged l
        where l.user_id = p.id and l.measurement_type = 'weight_reps'
      )
      when 'muscle' then (
        select count(*)
        from logged l
        where l.user_id = p.id and not l.is_drop and l.muscle_group = p_muscle
      )
    end, 0)::numeric,
    coalesce(u.show_rank, true)
  from people p
  join public.users u on u.id = p.id;
$$;

revoke all on function public.leaderboard_figures(uuid[], uuid, text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.leaderboard_figures(uuid[], uuid, text, boolean, text, text)
  to service_role;
