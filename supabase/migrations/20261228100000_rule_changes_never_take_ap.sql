-- Rule changes never take AP (Harbir's call, 2026-12-03): a level earned under an achievement's
-- old rule stays while that rule still reaches it. Only what's logged takes AP back -- a workout
-- deleted, a set or a cardio activity corrected -- never a change to how a figure is counted.
--
-- Why: a PR became a true 1RM alone (20261226100000), so the "prs" figure behind First PR and
-- Record Breaker stopped counting the heaviest at each other rep count. Every award run since took
-- back levels people had earned, and their AP with them -- lowering ranks while they kept
-- training. This keeps those levels, gives back the ones already taken, and leaves the rule for a
-- level not yet earned as it is: that needs true 1RMs.
--
-- achievement_rule_changes is one row per change to how an achievement's figure is worked out:
-- when, and the figure as it was (a key of achievement_old_metrics, which award_achievements adds
-- to the figures it reads). A level awarded before the change is taken back only once neither the
-- old figure nor today's reaches it -- so deleting the workout behind it still does.

create table public.achievement_rule_changes (
  achievement_id text not null references public.achievement_definitions (id) on delete cascade,
  changed_at timestamptz not null,
  old_metric text not null,
  primary key (achievement_id, changed_at)
);

comment on table public.achievement_rule_changes is
  'Each change to how an achievement''s figure is worked out: a level awarded before it stays while the old figure (achievement_old_metrics) still reaches it. Server only.';

alter table public.achievement_rule_changes enable row level security;
revoke all on public.achievement_rule_changes from anon, authenticated;

-- The figures as they were before a rule changed, by the key achievement_rule_changes names. With
-- p_before, only what was logged before then counts (giving back what a change took).
create function public.achievement_old_metrics(p_user uuid, p_before timestamptz default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    -- Until 20261226100000: every rep-count PR and true 1RM held, from a workout that counts --
    -- person_profile_totals' pr_count as it was (20261207100000).
    'prs_with_rep_records', (
      select count(*)
      from (
        select r.source_set_id from public.rep_prs r where r.user_id = p_user
        union all
        select o.source_set_id from public.one_rep_maxes o where o.user_id = p_user
      ) records
      join public.sets s on s.id = records.source_set_id
      join public.workout_exercises we on we.id = s.workout_exercise_id
      join public.workouts w on w.id = we.workout_id
      where w.user_id = p_user
        and w.completed_at is not null
        and w.deleted_at is null
        and (p_before is null or s.completed_at < p_before)
    )
  );
$$;

revoke all on function public.achievement_old_metrics(uuid, timestamptz) from public, anon, authenticated;

-- 20261210100000's, with the take-back sparing a level its old rule still reaches.
create or replace function public.award_achievements(p_user uuid, p_zone text)
returns table (achievement_id text, level smallint, ap integer, awarded_at timestamptz)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_zone text := public.achievement_zone(p_zone);
  v_metrics jsonb;
  -- Nutrition achievements come only with Nutrition in the membership.
  v_nutrition boolean := coalesce(
    (select u.membership_tier from public.users u where u.id = p_user),
    'everything'
  ) <> 'workouts';
begin
  -- Two runs for the same person at once take turns; the unique key does the rest.
  perform pg_advisory_xact_lock(hashtextextended('achievements:' || p_user::text, 0));

  -- Today's figures, and the old ones a rule change keeps earlier levels by.
  v_metrics := public.achievement_metrics(p_user, v_zone) || public.achievement_old_metrics(p_user);

  -- What's no longer reached goes first: a level of an achievement worked out from the person's
  -- own logging whose figure has fallen below its goal. Social ones stay; nutrition ones aren't
  -- worked out (or taken back) without Nutrition in the membership; and a level awarded before its
  -- achievement's rule changed stays while the old rule still reaches it.
  delete from public.achievement_awards a
  using public.achievement_levels l, public.achievement_definitions d
  where a.user_id = p_user
    and l.achievement_id = a.achievement_id
    and l.level = a.level
    and d.id = a.achievement_id
    and d.category <> 'social'
    and (d.category <> 'nutrition' or v_nutrition)
    and coalesce((v_metrics ->> d.metric)::numeric, 0) < l.goal
    and not exists (
      select 1
      from public.achievement_rule_changes c
      where c.achievement_id = a.achievement_id
        and a.awarded_at < c.changed_at
        and coalesce((v_metrics ->> c.old_metric)::numeric, 0) >= l.goal
    );

  -- What this run newly awards is what it returns.
  return query
  with inserted as (
    insert into public.achievement_awards (user_id, achievement_id, level, ap)
    select p_user, l.achievement_id, l.level, l.ap
    from public.achievement_levels l
    join public.achievement_definitions d on d.id = l.achievement_id
    where coalesce((v_metrics ->> d.metric)::numeric, 0) >= l.goal
      and (d.category <> 'nutrition' or v_nutrition)
    on conflict on constraint achievement_awards_user_id_achievement_id_level_key do nothing
    returning achievement_awards.achievement_id, achievement_awards.level,
      achievement_awards.ap, achievement_awards.awarded_at
  )
  select i.achievement_id, i.level, i.ap, i.awarded_at from inserted i;

  -- Then where each stands (a later statement, so it sees those awards): the figure now, and
  -- the level it holds.
  insert into public.achievement_progress (user_id, achievement_id, value, level, updated_at)
  select p_user, d.id, coalesce((v_metrics ->> d.metric)::numeric, 0),
    coalesce((
      select max(a.level) from public.achievement_awards a
      where a.user_id = p_user and a.achievement_id = d.id
    ), 0),
    now()
  from public.achievement_definitions d
  on conflict on constraint achievement_progress_pkey do update
    set value = excluded.value, level = excluded.level, updated_at = excluded.updated_at;
end;
$$;

-- Support's audit says a level kept by its old rule is still reached, as the award run does.
create or replace function public.audit_achievements(p_user uuid)
returns table (
  achievement_id text,
  level smallint,
  ap integer,
  awarded_at timestamptz,
  still_reached boolean,
  running_points integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_metrics jsonb := public.achievement_metrics(
    p_user,
    (select u.time_zone from public.users u where u.id = p_user)
  ) || public.achievement_old_metrics(p_user);
begin
  return query
  select a.achievement_id, a.level, a.ap, a.awarded_at,
    coalesce((v_metrics ->> d.metric)::numeric, 0) >= l.goal
      or exists (
        select 1
        from public.achievement_rule_changes c
        where c.achievement_id = a.achievement_id
          and a.awarded_at < c.changed_at
          and coalesce((v_metrics ->> c.old_metric)::numeric, 0) >= l.goal
      ),
    (sum(a.ap) over (order by a.awarded_at, a.achievement_id, a.level))::integer
  from public.achievement_awards a
  join public.achievement_levels l on l.achievement_id = a.achievement_id and l.level = a.level
  join public.achievement_definitions d on d.id = a.achievement_id
  where a.user_id = p_user
  order by a.awarded_at, a.achievement_id, a.level;
end;
$$;

-- Gives back the levels a rule change took: for each change, every person's levels the old figure
-- reached with what they'd logged before p_reached_before, that they no longer hold. Each is dated
-- just before the change (so it's kept as earned under the old rule) and never after the person
-- last saw their unlocks (so no unlock card shows for it again). Never a tracked client's
-- placeholder, which earns nothing until claimed. Returns how many were given back.
create function public.restore_levels_lost_to_rule_changes(p_reached_before timestamptz)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_restored integer;
begin
  insert into public.achievement_awards (user_id, achievement_id, level, ap, awarded_at)
  select u.id, l.achievement_id, l.level, l.ap,
    least(c.changed_at, p_reached_before, coalesce(u.achievements_seen_at, p_reached_before))
      - interval '1 second'
  from public.users u
  cross join lateral (
    select public.achievement_old_metrics(u.id, p_reached_before) as figures
  ) old
  join public.achievement_rule_changes c on true
  join public.achievement_levels l on l.achievement_id = c.achievement_id
  where coalesce((old.figures ->> c.old_metric)::numeric, 0) >= l.goal
    and not exists (
      select 1 from public.trainer_placeholder_clients p
      where p.placeholder_user_id = u.id and p.claimed_at is null
    )
  on conflict on constraint achievement_awards_user_id_achievement_id_level_key do nothing;
  get diagnostics v_restored = row_count;

  -- Each progress row notes the level held again (the next run would too).
  update public.achievement_progress p
  set level = held.level, updated_at = now()
  from (
    select a.user_id, a.achievement_id, max(a.level) as level
    from public.achievement_awards a
    where a.achievement_id in (select c.achievement_id from public.achievement_rule_changes c)
    group by a.user_id, a.achievement_id
  ) held
  where p.user_id = held.user_id
    and p.achievement_id = held.achievement_id
    and p.level < held.level;

  return v_restored;
end;
$$;

revoke all on function public.restore_levels_lost_to_rule_changes(timestamptz)
  from public, anon, authenticated;

-- The 1RM-only PR rule (20261226100000): First PR and Record Breaker were counted from every
-- rep-count PR and true 1RM until now.
insert into public.achievement_rule_changes (achievement_id, changed_at, old_metric)
select d.id, now(), 'prs_with_rep_records'
from public.achievement_definitions d
where d.metric = 'prs';

-- And what it took already: levels reached with what was logged before it was written
-- (2026-12-03 18:16 UTC, before it reached the database).
select public.restore_levels_lost_to_rule_changes('2026-12-03T18:16:31Z');
