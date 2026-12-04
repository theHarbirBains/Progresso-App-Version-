-- The friends leaderboard's This Month boards never loaded (Harbir, 2026-12-03): the start of the
-- viewer's month was worked out again for every workout on the board -- the `since` CTE, used
-- once, was folded into the workouts scan, and with it achievement_zone, which reads
-- pg_timezone_names (about a quarter of a second each) -- so a board of real training ran for
-- minutes and the app gave up. All Time and Rank never work it out, so they loaded. Now the zone
-- is looked up once and the month's start worked out once (materialized CTEs). Nothing else
-- changes: the same signature, the same figures; nothing is stored.

create or replace function public.leaderboard_figures(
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
  -- Both worked out once, before any workout is looked at (materialized): inlined, the time zone
  -- was looked up again for every workout -- and for each time it's named -- each lookup a read of
  -- every zone Postgres knows. All Time never looks it up.
  with zone as materialized (
    select public.achievement_zone(p_zone) as name
  ),
  since as materialized (
    select case when p_this_month then (
      select date_trunc('month', now() at time zone z.name) at time zone z.name from zone z
    ) end as at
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
