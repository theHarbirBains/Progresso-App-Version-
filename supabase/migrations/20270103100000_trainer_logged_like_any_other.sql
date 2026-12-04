-- A workout a trainer logged for someone is theirs like any other (Harbir's call, 2026-12-03):
-- it shows to everyone who can see their activity -- the Friends feed, their profile, its Stats
-- and exercises, likes and comments -- and counts on the friends leaderboard. The API stopped
-- leaving it out of what others see (it hands the profile functions p_include_trainer_logged
-- true); the leaderboard's figures left it out here, for everyone but the viewer, so they're
-- redefined without that. p_viewer stays in the signature, unused, so the API calling it needs no
-- change in step. Nothing is stored; nothing else changes.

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
