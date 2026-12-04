-- ---------------------------------------------------------------------------
-- A trainer logs their client's cardio
-- ---------------------------------------------------------------------------
-- The live workout a trainer runs for a client is now the live workout itself, Cardio page and
-- all (Harbir's call, 2026-12-04: "the same as what it would be like for the user themselves").
-- Until now an active trainer could only read a client's cardio (20261208100000_workout_cardio.sql);
-- these policies let them add, change and remove it too, exactly as they already can the client's
-- sets -- only while the link is active and they have the Trainer entitlement
-- (is_active_trainer_for). The row is still always the workout owner's (trg_workout_cardio_owner
-- sets user_id from the workout before the policy is checked), so it's the client's, and a
-- trainer can't move it to another workout (the same trigger refuses that).
--
-- Every such change is recorded in trainer_actions, as a trainer's set changes are
-- (20261018120000_record_trainer_writes.sql): cardio.added with its figures, cardio.edited with
-- each figure's before and after (a change to nothing a person would see records nothing), and
-- cardio.removed with what it was -- a cardio activity is deleted, never soft-deleted. Only a
-- signed-in trainer's own writes are recorded, never the client's, the API's or an admin's.
--
-- Additive only: no existing policy, row or function changes.

create policy "workout_cardio_trainer_insert"
on public.workout_cardio for insert
to authenticated
with check (public.is_active_trainer_for(user_id));

create policy "workout_cardio_trainer_update"
on public.workout_cardio for update
to authenticated
using (public.is_active_trainer_for(user_id))
with check (public.is_active_trainer_for(user_id));

create policy "workout_cardio_trainer_delete"
on public.workout_cardio for delete
to authenticated
using (public.is_active_trainer_for(user_id));

create function public.trg_record_trainer_cardio_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_owner uuid := (v_row ->> 'user_id')::uuid;
  -- What a cardio activity is described by; bookkeeping (ids, timestamps, the unused calories
  -- and after_strength) never counts as a change.
  v_columns text[] := array[
    'activity', 'name', 'duration_seconds', 'distance_m', 'speed_kmh', 'speed_setting',
    'incline_percent', 'resistance_level', 'floors', 'steps', 'stroke_rate', 'pool_length_m',
    'laps', 'notes'
  ];
  v_column text;
  v_old jsonb;
  v_changes jsonb := '{}'::jsonb;
  v_action text;
  v_details jsonb;
begin
  -- Only a trainer writing a client's rows through the client API.
  if auth.role() is distinct from 'authenticated'
     or auth.uid() is null
     or auth.uid() = v_owner
     or not public.is_active_trainer_for(v_owner) then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    foreach v_column in array v_columns loop
      if (v_old -> v_column) is distinct from (v_row -> v_column) then
        v_changes := v_changes || jsonb_build_object(
          v_column,
          jsonb_build_object('from', v_old -> v_column, 'to', v_row -> v_column)
        );
      end if;
    end loop;
    if v_changes = '{}'::jsonb then
      return null;
    end if;
    v_action := 'cardio.edited';
    v_details := jsonb_build_object('workout_id', v_row -> 'workout_id', 'changes', v_changes);
  else
    foreach v_column in array v_columns loop
      if v_row ? v_column and jsonb_typeof(v_row -> v_column) <> 'null' then
        v_changes := v_changes || jsonb_build_object(v_column, v_row -> v_column);
      end if;
    end loop;
    v_action := case when tg_op = 'INSERT' then 'cardio.added' else 'cardio.removed' end;
    v_details := jsonb_build_object('workout_id', v_row -> 'workout_id', 'values', v_changes);
  end if;

  insert into public.trainer_actions (trainer_id, client_id, action, target_table, target_id, details)
  values (auth.uid(), v_owner, v_action, 'workout_cardio', (v_row ->> 'id')::uuid, v_details);

  return null;
end;
$$;

revoke all on function public.trg_record_trainer_cardio_write() from public, anon, authenticated;

create trigger workout_cardio_record_trainer_write
after insert or update or delete on public.workout_cardio
for each row execute function public.trg_record_trainer_cardio_write();
