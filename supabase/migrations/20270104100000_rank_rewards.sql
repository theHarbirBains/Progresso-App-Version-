-- Rewards for ranks and achievements (Harbir's picks, 2026-12-03 -- the Rank Frames preview, "i
-- like all the designs"): an original frame round the profile picture for each rank, a colour
-- theme unlocked at each rank from Platinum up, and any achievement earned unlocking its name as
-- a title shown under theirs.
--
-- * rank_peaks -- the most lifetime AP each person has ever had. Rewards follow the highest rank
--   ever reached, so a level taken back (a workout deleted, a set corrected) never takes a frame
--   or a theme with it. Raised as awards are made, never lowered, written only here. Its own
--   table, read by its owner alone (never a column on users, which an active trainer reads): the
--   API hands it out with the rank, to whoever may see that. It starts at what each person has
--   now -- a higher figure before isn't recorded anywhere, and is never made up.
-- * users.profile_title -- the achievement whose name they show under theirs (Edit Profile), or
--   none: only one they've earned, and only a public one (a nutrition achievement is only ever
--   theirs to see). It goes by itself if every level of that achievement is taken back.

create table public.rank_peaks (
  user_id uuid primary key references public.users (id) on delete cascade,
  peak_ap integer not null check (peak_ap >= 0),
  reached_at timestamptz not null default now()
);

comment on table public.rank_peaks is
  'The most lifetime AP each person has had: rewards follow the highest rank ever reached. Raised by achievement_awards_raise_peak only; read by its owner.';

alter table public.rank_peaks enable row level security;
revoke all on public.rank_peaks from anon, authenticated;
grant select on public.rank_peaks to authenticated;

create policy rank_peaks_select_own on public.rank_peaks
  for select to authenticated
  using (user_id = (select auth.uid()));

insert into public.rank_peaks (user_id, peak_ap)
select a.user_id, sum(a.ap)::integer
from public.achievement_awards a
group by a.user_id;

-- Each statement that awards raises the peak of everyone it awarded to, to their new sum where
-- that's higher. Security definer: awards are made by the award functions, whoever asked.
create function public.trg_achievement_awards_raise_peak()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.rank_peaks as p (user_id, peak_ap)
  select a.user_id, sum(a.ap)::integer
  from public.achievement_awards a
  where a.user_id in (select distinct n.user_id from new_awards n)
  group by a.user_id
  on conflict (user_id) do update
    set peak_ap = excluded.peak_ap, reached_at = now()
    where p.peak_ap < excluded.peak_ap;
  return null;
end;
$$;

revoke all on function public.trg_achievement_awards_raise_peak() from public, anon, authenticated;

create trigger achievement_awards_raise_peak
after insert on public.achievement_awards
referencing new table as new_awards
for each statement execute function public.trg_achievement_awards_raise_peak();

alter table public.users
  add column profile_title text references public.achievement_definitions (id) on delete set null;

comment on column public.users.profile_title is
  'The achievement whose name shows under theirs as a title (Edit Profile): one they''ve earned, public only. Cleared when it''s taken back.';

-- A title is an achievement they've earned, and a public one.
create function public.trg_users_profile_title()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.profile_title is not null and not exists (
    select 1
    from public.achievement_definitions d
    join public.achievement_awards a on a.achievement_id = d.id
    where d.id = new.profile_title
      and d.visibility = 'public'
      and a.user_id = new.id
  ) then
    raise exception 'A title is an achievement you have earned'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.trg_users_profile_title() from public, anon, authenticated;

create trigger users_profile_title
before insert or update of profile_title on public.users
for each row execute function public.trg_users_profile_title();

-- An achievement taken back entirely takes its title with it.
create function public.trg_achievement_awards_clear_title()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.users u
  set profile_title = null
  from (select distinct o.user_id, o.achievement_id from old_awards o) gone
  where u.id = gone.user_id
    and u.profile_title = gone.achievement_id
    and not exists (
      select 1
      from public.achievement_awards a
      where a.user_id = gone.user_id and a.achievement_id = gone.achievement_id
    );
  return null;
end;
$$;

revoke all on function public.trg_achievement_awards_clear_title() from public, anon, authenticated;

create trigger achievement_awards_clear_title
after delete on public.achievement_awards
referencing old table as old_awards
for each statement execute function public.trg_achievement_awards_clear_title();
