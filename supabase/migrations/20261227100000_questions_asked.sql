-- Onboarding questions asked of an account after it signed up (Harbir's call, 2026-12-03): an
-- account made before a question was in onboarding is asked it once, before the app, and may skip
-- it (apps/mobile/src/onboarding/catchUpQuestions.ts). questions_asked is every such question it
-- has been asked -- answered or skipped -- by the question's key in the app, so none is ever asked
-- twice; a question with an answer on the profile is never asked at all.
--
-- Own-row like the rest of the profile (users_select_own, users_update_own): the app adds to it
-- through mark_questions_asked, which merges in one statement, and nobody changes anyone else's.

alter table public.users
  add column questions_asked text[] not null default '{}';

alter table public.users add constraint users_questions_asked_check
  check (cardinality(questions_asked) <= 64);

create function public.mark_questions_asked(p_questions text[])
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to answer questions';
  end if;
  if p_questions is null or cardinality(p_questions) = 0 then
    return;
  end if;
  -- A question's key in the app: a short camelCase word.
  if cardinality(p_questions) > 16 or exists (
    select 1 from unnest(p_questions) as q where q is null or q !~ '^[a-z][a-zA-Z]{1,39}$'
  ) then
    raise exception 'Unknown question' using errcode = '22023';
  end if;
  update public.users
  set questions_asked = (
    select coalesce(array_agg(asked.q order by asked.q), '{}')
    from (select distinct unnest(questions_asked || p_questions) as q) as asked
  )
  where id = auth.uid();
end;
$$;

revoke all on function public.mark_questions_asked(text[]) from public, anon;
grant execute on function public.mark_questions_asked(text[]) to authenticated;
