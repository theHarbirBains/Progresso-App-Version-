-- Certified beta tester badge (Harbir's call, 2026-12-03): everyone who has Progresso before it's
-- released gets a Beta Tester badge on their profile, beside their name, seen by everyone who can
-- see who they are (a private profile too) -- kept for good once given.
--
-- * users.beta_tester -- every account there is now has it (the column's default as it's added,
--   which fires no update trigger), and every account made while the beta is open gets it too.
-- * app_flags 'beta_open' -- the switch: true until release. AT RELEASE, a migration sets it false
--   (`update public.app_flags set enabled = false where key = 'beta_open'`); accounts made after
--   that never get the badge, and nobody who has it loses it.
-- * Only the server ever sets it: a new account takes it from the switch, whatever the insert
--   says, and a person's own update of their row (users_update_own) keeps it as it was.

create table public.app_flags (
  key text primary key,
  enabled boolean not null
);

comment on table public.app_flags is
  'Switches the database itself reads (beta_open: new accounts get the Beta Tester badge). Server only.';

alter table public.app_flags enable row level security;
revoke all on public.app_flags from anon, authenticated;

insert into public.app_flags (key, enabled) values ('beta_open', true);

-- Everyone here now is a beta tester; from here on the trigger below decides.
alter table public.users add column beta_tester boolean not null default true;
alter table public.users alter column beta_tester set default false;

comment on column public.users.beta_tester is
  'The Beta Tester badge: had Progresso before it was released (app_flags beta_open). Set only by the server; kept for good.';

-- Whether the beta is open (for the trigger below, which runs as whoever writes the row).
create function public.beta_open()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select f.enabled from public.app_flags f where f.key = 'beta_open'), false);
$$;

revoke all on function public.beta_open() from public, anon, authenticated;

-- A new account gets the badge while the beta is open; a person's own update never changes it.
-- Not security definer, so current_user is whoever is writing: the app's 'authenticated' role
-- can't, the server (service role, a migration, the account-creating trigger) can.
create function public.trg_users_beta_tester()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.beta_tester := public.beta_open();
  elsif new.beta_tester is distinct from old.beta_tester
    and current_user in ('authenticated', 'anon') then
    new.beta_tester := old.beta_tester;
  end if;
  return new;
end;
$$;

create trigger users_beta_tester
before insert or update of beta_tester on public.users
for each row execute function public.trg_users_beta_tester();
