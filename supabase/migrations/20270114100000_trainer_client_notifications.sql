-- The Trainer Workspace redesign (Harbir's asks, 2026-12-05): "your client since...", and the
-- push notifications a trainer gets about their clients.
--
-- 1. trainer_clients.activated_at: when a link became active -- a managed or tracked client as
--    they're made, a person with an account as they accept. Kept by trigger, never by hand. Links
--    already active take their last change (when they were accepted, for nearly all) -- the
--    nearest there is.
-- 2. Three more kinds of notification, recorded and pushed only by the server, like the social
--    ones (record_social_notification): a client finished a workout (client_workout), someone
--    accepted your trainer request (client_accepted), a client you tracked joined Progresso and
--    claimed their history (client_joined).
-- 3. users.notify_clients: Settings > Notifications' Client Activity, on unless turned off.

-- ---------------------------------------------------------------------------------------------
-- 1. When a link became active

alter table public.trainer_clients add column activated_at timestamptz;

update public.trainer_clients
set activated_at = coalesce(updated_at, created_at)
where status = 'active';

create or replace function public.trainer_clients_set_activated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'active'
     and (tg_op = 'INSERT' or old.status is distinct from 'active' or new.activated_at is null) then
    new.activated_at := coalesce(
      case when tg_op = 'UPDATE' and old.status = 'active' then old.activated_at end,
      now()
    );
  elsif new.status <> 'active' then
    -- Ended or waiting: no longer theirs; a link made active again starts again.
    new.activated_at := null;
  end if;
  return new;
end;
$$;

create trigger trainer_clients_activated_at
before insert or update on public.trainer_clients
for each row execute function public.trainer_clients_set_activated_at();

-- ---------------------------------------------------------------------------------------------
-- 2. Notifications about clients

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in (
    'follow_request',
    'follow_accepted',
    'new_follower',
    'workout_invite',
    'invite_answer',
    'workout_like',
    'workout_comment',
    'client_workout',
    'client_accepted',
    'client_joined'
  )
);

-- ---------------------------------------------------------------------------------------------
-- 3. Client Activity

alter table public.users add column notify_clients boolean not null default true;

comment on column public.users.notify_clients is
  'Pushes a trainer gets about their clients: a workout finished, a request accepted, history claimed.';
