-- A trainer sets their client's workout split (Harbir's call, 2026-12-03).
--
-- A trainer can make a split for a client -- a Progresso member or a tracked
-- client with no account -- from scratch, as a copy of one of their own, or
-- from a preset, and make it the client's active split: it's then the client's
-- next workout exactly as a split they chose would be. It's the client's own
-- split, and both of them can edit it (his call); the client can still switch
-- to another, and their other splits stay. The trainer sees the client's next
-- split day in the Trainer Workspace.
--
-- 1. An active trainer reads and writes their client's splits -- the split, its
--    days, their muscle groups and their planned exercises -- through RLS, as
--    they already do the client's workouts (20261005200000_trainer_mode.sql).
--    Never deleting a whole split: only its owner does that. A day's planned
--    exercise is still only one the client can use (trg_set_split_day_exercise
--    _owner): the app copies a trainer's own exercise to the client first, as a
--    live session does.
-- 2. Every change a trainer makes to a client's split is recorded in
--    trainer_actions ('split.created', 'split_day.added', 'split_plan.removed',
--    ...), as their changes to a client's workouts are (20261018120000).
-- 3. set_client_active_split(client, split) -- an active trainer makes one of
--    their client's splits the active one (or none), recorded as
--    'split.activated'. users isn't the trainer's to write.
-- 4. A tracked client's splits go with them when they claim their history (his
--    call), the active one becoming theirs unless they already chose one. They
--    move before the workouts, so a workout keeps the split day it was. (Until
--    now only workouts moved, and the splits went with the stand-in account.)

-- ---------------------------------------------------------------------------
-- 1. Trainer access
-- ---------------------------------------------------------------------------

create policy "workout_splits_trainer_select"
on public.workout_splits for select
to authenticated
using (public.is_active_trainer_for(user_id));

create policy "workout_splits_trainer_insert"
on public.workout_splits for insert
to authenticated
with check (public.is_active_trainer_for(user_id));

create policy "workout_splits_trainer_update"
on public.workout_splits for update
to authenticated
using (public.is_active_trainer_for(user_id))
with check (public.is_active_trainer_for(user_id));

create policy "workout_split_days_trainer_select"
on public.workout_split_days for select
to authenticated
using (public.is_active_trainer_for(user_id));

create policy "workout_split_days_trainer_insert"
on public.workout_split_days for insert
to authenticated
with check (public.is_active_trainer_for(user_id));

create policy "workout_split_days_trainer_update"
on public.workout_split_days for update
to authenticated
using (public.is_active_trainer_for(user_id))
with check (public.is_active_trainer_for(user_id));

create policy "workout_split_days_trainer_delete"
on public.workout_split_days for delete
to authenticated
using (public.is_active_trainer_for(user_id));

create policy "workout_split_day_muscle_groups_trainer_select"
on public.workout_split_day_muscle_groups for select
to authenticated
using (public.is_active_trainer_for(user_id));

create policy "workout_split_day_muscle_groups_trainer_insert"
on public.workout_split_day_muscle_groups for insert
to authenticated
with check (public.is_active_trainer_for(user_id));

create policy "workout_split_day_muscle_groups_trainer_delete"
on public.workout_split_day_muscle_groups for delete
to authenticated
using (public.is_active_trainer_for(user_id));

create policy "workout_split_day_exercises_trainer"
on public.workout_split_day_exercises for all
to authenticated
using (public.is_active_trainer_for(user_id))
with check (public.is_active_trainer_for(user_id));

-- ---------------------------------------------------------------------------
-- 2. Every trainer change to a client's split, recorded
-- ---------------------------------------------------------------------------

create function public.trg_record_trainer_split_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_owner uuid := (v_row ->> 'user_id')::uuid;
  v_noun text;
  v_verb text;
  v_split uuid;
  v_shown jsonb;
  v_before jsonb;
begin
  -- Only a trainer writing a client's rows through the client API.
  if auth.role() is distinct from 'authenticated'
     or auth.uid() is null
     or auth.uid() = v_owner
     or not public.is_active_trainer_for(v_owner) then
    return null;
  end if;

  if tg_table_name = 'workout_splits' then
    v_noun := 'split';
    v_split := (v_row ->> 'id')::uuid;
  elsif tg_table_name = 'workout_split_days' then
    v_noun := 'split_day';
    v_split := (v_row ->> 'workout_split_id')::uuid;
  else
    v_noun := case when tg_table_name = 'workout_split_day_exercises' then 'split_plan' else 'split_day_muscle' end;
    -- Gone already where the day itself was removed (a cascade).
    select d.workout_split_id into v_split
    from public.workout_split_days d
    where d.id = (v_row ->> 'workout_split_day_id')::uuid;
  end if;

  -- What a person would call the row: never its bookkeeping columns.
  v_shown := v_row - 'user_id' - 'created_at' - 'updated_at';
  if tg_op = 'UPDATE' then
    v_before := to_jsonb(old) - 'user_id' - 'created_at' - 'updated_at';
    if v_before = v_shown then
      return null;
    end if;
  end if;

  v_verb := case tg_op
    when 'INSERT' then case when v_noun = 'split' then 'created' else 'added' end
    when 'UPDATE' then 'edited'
    else case when v_noun = 'split' then 'deleted' else 'removed' end
  end;

  insert into public.trainer_actions (trainer_id, client_id, action, target_table, target_id, details)
  values (
    auth.uid(),
    v_owner,
    v_noun || '.' || v_verb,
    tg_table_name,
    (v_row ->> 'id')::uuid,
    jsonb_strip_nulls(jsonb_build_object('split_id', v_split, 'values', v_shown, 'before', v_before))
  );
  return null;
end;
$$;

revoke all on function public.trg_record_trainer_split_write() from public, anon, authenticated;

create trigger workout_splits_record_trainer_write
after insert or update or delete on public.workout_splits
for each row execute function public.trg_record_trainer_split_write();

create trigger workout_split_days_record_trainer_write
after insert or update or delete on public.workout_split_days
for each row execute function public.trg_record_trainer_split_write();

create trigger workout_split_day_muscle_groups_record_trainer_write
after insert or update or delete on public.workout_split_day_muscle_groups
for each row execute function public.trg_record_trainer_split_write();

create trigger workout_split_day_exercises_record_trainer_write
after insert or update or delete on public.workout_split_day_exercises
for each row execute function public.trg_record_trainer_split_write();

-- ---------------------------------------------------------------------------
-- 3. A client's active split, set by their trainer
-- ---------------------------------------------------------------------------

create function public.set_client_active_split(p_client_id uuid, p_split_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_active_trainer_for(p_client_id) then
    raise exception 'not your client' using errcode = '42501';
  end if;

  if p_split_id is not null and not exists (
    select 1 from public.workout_splits s
    where s.id = p_split_id and s.user_id = p_client_id
  ) then
    raise exception 'no such split of theirs' using errcode = 'P0002';
  end if;

  update public.users
  set active_workout_split_id = p_split_id
  where id = p_client_id
    and active_workout_split_id is distinct from p_split_id;

  if found then
    insert into public.trainer_actions (trainer_id, client_id, action, target_table, target_id, details)
    values (
      auth.uid(),
      p_client_id,
      'split.activated',
      'users',
      p_client_id,
      jsonb_build_object('split_id', p_split_id)
    );
  end if;
end;
$$;

revoke all on function public.set_client_active_split(uuid, uuid) from public, anon;
grant execute on function public.set_client_active_split(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Claiming takes the splits too
-- ---------------------------------------------------------------------------

create or replace function public.claim_placeholder_history(p_placeholder uuid, p_client uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.trainer_placeholder_clients%rowtype;
  v_moved integer;
  v_exercise_id uuid;
begin
  if p_placeholder = p_client then
    raise exception 'a placeholder cannot claim itself' using errcode = '22023';
  end if;

  select * into v_row
  from public.trainer_placeholder_clients
  where placeholder_user_id = p_placeholder and claimed_at is null;
  if not found then
    raise exception 'no unclaimed placeholder client' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.workouts w
    where w.user_id = p_placeholder and w.completed_at is null and w.deleted_at is null
  ) and exists (
    select 1 from public.workouts w
    where w.user_id = p_client and w.completed_at is null and w.deleted_at is null
  ) then
    raise exception 'finish or cancel the open workout on your account first'
      using errcode = '23505';
  end if;

  -- Which of the placeholder's custom exercises already exist on the client's
  -- account by name. Those are merged into the client's copy; the rest move.
  create temp table _exercise_map on commit drop as
  select e.id as old_id,
         coalesce(
           (select r.id from public.exercises r
            where r.created_by = p_client
              and public.exercise_machine_key(r.name, r.gym, r.grip, r.attachment, r.photo_url, r.load_type, r.pulley, r.pulley_position, r.equipment) = public.exercise_machine_key(e.name, e.gym, e.grip, e.attachment, e.photo_url, e.load_type, e.pulley, e.pulley_position, e.equipment)
            order by r.is_active desc, r.created_at
            limit 1),
           e.id
         ) as new_id
  from public.exercises e
  where e.created_by = p_placeholder;

  -- The rep ranges the trainer set for the tracked client are theirs, not the
  -- client's: they go with the placeholder.
  delete from public.exercise_progression_settings where user_id = p_placeholder;

  -- The splits move first -- the split, then its days and their muscle groups
  -- (whose owner triggers take it from the parent) -- so a workout moved below
  -- keeps the split day it was. Their planned exercises follow the exercises.
  update public.workout_splits set user_id = p_client where user_id = p_placeholder;
  update public.workout_split_days set user_id = p_client where user_id = p_placeholder;
  update public.workout_split_day_muscle_groups set user_id = p_client where user_id = p_placeholder;

  -- The split the trainer made active is the client's active split, unless
  -- they already chose one.
  update public.users c
  set active_workout_split_id = p.active_workout_split_id
  from public.users p
  where c.id = p_client
    and p.id = p_placeholder
    and c.active_workout_split_id is null
    and p.active_workout_split_id is not null;

  create temp table _moved_workouts on commit drop as
  select id from public.workouts where user_id = p_placeholder;

  -- Workouts next: the owner triggers on workout_exercises and sets derive
  -- their user_id from the parent, so they follow automatically.
  update public.workouts set user_id = p_client where user_id = p_placeholder;
  get diagnostics v_moved = row_count;

  -- Their place in each group workout goes with the workout. Where the client
  -- already has a place in the same group, theirs stays -- joined if either
  -- was -- and the placeholder's goes.
  update public.workout_group_members mine
  set status = 'joined'
  from public.workout_group_members theirs
  where theirs.user_id = p_placeholder
    and theirs.status = 'joined'
    and mine.user_id = p_client
    and mine.group_id = theirs.group_id
    and mine.status <> 'joined';

  delete from public.workout_group_members theirs
  where theirs.user_id = p_placeholder
    and exists (
      select 1 from public.workout_group_members mine
      where mine.group_id = theirs.group_id and mine.user_id = p_client
    );

  update public.workout_group_members set user_id = p_client where user_id = p_placeholder;

  -- Point merged exercises at the client's copy before anything refers to them.
  update public.workout_exercises we
  set exercise_id = m.new_id
  from _exercise_map m
  where we.exercise_id = m.old_id and m.new_id <> m.old_id;

  update public.workout_split_day_exercises sde
  set exercise_id = m.new_id
  from _exercise_map m
  where sde.exercise_id = m.old_id and m.new_id <> m.old_id;

  -- Machine photos for merged exercises move to the client's copy.
  update public.equipment_profiles ep
  set exercise_id = m.new_id, created_by = p_client
  from _exercise_map m
  where ep.exercise_id = m.old_id and m.new_id <> m.old_id;

  -- Rep PRs reference exercises with ON DELETE RESTRICT, so the placeholder's
  -- own PR rows go first. They are recomputed for the client below.
  delete from public.rep_prs where user_id = p_placeholder;
  delete from public.one_rep_maxes where user_id = p_placeholder;

  delete from public.exercises e
  using _exercise_map m
  where e.id = m.old_id and m.new_id <> m.old_id;

  update public.exercises set created_by = p_client where created_by = p_placeholder;

  update public.workout_exercises set user_id = p_client where user_id = p_placeholder;
  update public.sets set user_id = p_client where user_id = p_placeholder;
  -- Now every exercise they plan is the client's to use.
  update public.workout_split_day_exercises set user_id = p_client where user_id = p_placeholder;

  -- Rebuild the client's PRs for every exercise in the moved history. Exercise
  -- reassignment does not fire the PR triggers, so this step is required.
  for v_exercise_id in
    select distinct we.exercise_id
    from public.workout_exercises we
    join _moved_workouts mw on mw.id = we.workout_id
  loop
    perform public.recompute_prs_for_exercise(p_client, v_exercise_id);
  end loop;

  -- The client's profile is exactly what they made it: nothing the trainer
  -- entered for the tracked client (name, birthday, height, weight) is copied.

  -- The trainer's link moves to the client, active: entering the trainer's own
  -- code is the client saying yes to them, so the trainer keeps seeing the
  -- history they logged. It is now linked, not managed. A link the client
  -- already had with that trainer (asked, or ended) becomes the active one.
  update public.trainer_clients existing
  set status = 'active', source = 'linked', ended_at = null
  where existing.client_id = p_client
    and exists (
      select 1 from public.trainer_clients tc
      where tc.client_id = p_placeholder and tc.trainer_id = existing.trainer_id
    );

  delete from public.trainer_clients tc
  where tc.client_id = p_placeholder
    and exists (
      select 1 from public.trainer_clients existing
      where existing.trainer_id = tc.trainer_id and existing.client_id = p_client
    );

  update public.trainer_clients
  set client_id = p_client, status = 'active', source = 'linked', ended_at = null
  where client_id = p_placeholder;

  update public.trainer_placeholder_clients
  set claimed_by = p_client, claimed_at = now()
  where id = v_row.id;

  return v_moved;
end;
$$;
