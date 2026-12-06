-- The Creator badge (Harbir's ask, 2026-12-05: "since I am the creator of Progresso ... a cool title
-- on my profile that states that in place of beta tester"): "Creator of Progresso" under his name,
-- in place of the Beta Tester badge, seen by everyone who can see who he is -- as Beta Tester is.
--
-- * users.creator -- only ever the server's to set (this migration sets it on his account, by the
--   email he named); a person's own update of their row never changes it, and a new account never
--   has it. Nothing else reads it: it's a badge, no permission.

alter table public.users add column creator boolean not null default false;

comment on column public.users.creator is
  'The Creator of Progresso badge, shown in place of Beta Tester. Set only by the server.';

-- Not security definer, so current_user is whoever is writing: the app's 'authenticated' role can
-- never give or take it, the server (a migration, the service role) can.
create function public.trg_users_creator()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.creator := false;
    elsif new.creator is distinct from old.creator then
      new.creator := old.creator;
    end if;
  end if;
  return new;
end;
$$;

create trigger users_creator
before insert or update of creator on public.users
for each row execute function public.trg_users_creator();

-- His account: the one he signs in to with this email.
update public.users
set creator = true
where id in (select id from auth.users where lower(email) = 'harbir.bs@gmail.com');
