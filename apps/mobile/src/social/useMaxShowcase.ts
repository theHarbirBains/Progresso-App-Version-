import { useEffect, useRef, useState } from 'react';
import { builtinExtrasIfRead, loadBuiltinExtras } from '../exercises/builtinExtras';
import { getPersonExercise, type ExerciseBest } from '../lib/api';
import { showcaseCandidates, showcaseEntries, type ShowcaseEntry } from './oneRepMaxShowcase';

export type ShowcaseState =
  /** Nothing to show: no squat, bench or deadlift done, none with a single, or not known yet. */
  | { status: 'none' }
  /** Being read, with a placeholder for each lift they've done. */
  | { status: 'loading'; count: number }
  | { status: 'ready'; entries: ShowcaseEntry[] }
  | { status: 'error' };

const NONE: ShowcaseState = { status: 'none' };

function candidatesFor(
  exercises: readonly ExerciseBest[],
  extras: ReadonlyMap<string, { slug: string }>,
) {
  return showcaseCandidates(exercises, (exerciseId) => extras.get(exerciseId)?.slug);
}

/**
 * The 1RM display case's lifts on someone's profile (yours too): read when its tab is open, again
 * after each read of the profile (`exercises` is the profile's own list, so a new read is a new
 * list) and on Try Again -- never cached, like every social page. Each lift they've done is read
 * through their exercise's page (`GET /people/:id/exercises/:exerciseId`), which says whether it
 * holds a true 1RM, so it's exactly what that page shows. While a profile is read again, the case
 * it showed stays up.
 */
export function useMaxShowcase({
  accessToken,
  personId,
  exercises,
  active,
}: {
  accessToken: string | undefined;
  personId: string;
  /** The profile's exercises; null while it can't be seen. */
  exercises: readonly ExerciseBest[] | null;
  /** Whether the case is in view (its tab). */
  active: boolean;
}): { state: ShowcaseState; retry: () => void } {
  const [result, setResult] = useState<{
    exercises: readonly ExerciseBest[];
    attempt: number;
    state: ShowcaseState;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Bumped once the built-ins' slugs are in, so a placeholder can show for what's being read.
  const [, setExtrasIn] = useState(0);
  const asked = useRef<{ exercises: readonly ExerciseBest[]; attempt: number } | null>(null);
  const latest = useRef(0);

  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (!active || !accessToken || !exercises) return;
    if (asked.current?.exercises === exercises && asked.current.attempt === attempt) return;
    asked.current = { exercises, attempt };
    const read = ++latest.current;
    void (async () => {
      let extras = builtinExtrasIfRead();
      if (!extras) {
        extras = await loadBuiltinExtras();
        if (read !== latest.current) return;
        setExtrasIn((n) => n + 1);
      }
      const candidates = candidatesFor(exercises, extras);
      if (candidates.length === 0) {
        setResult({ exercises, attempt, state: NONE });
        return;
      }
      try {
        const ids = candidates.flatMap((lift) => lift.exercises.map((e) => e.exerciseId));
        const pages = await Promise.all(
          ids.map((exerciseId) => getPersonExercise(accessToken, personId, exerciseId)),
        );
        if (read !== latest.current) return;
        const records = new Map(
          ids.map((exerciseId, index) => [
            exerciseId,
            {
              exerciseName: pages[index]!.exercise.exerciseName,
              oneRepMax: pages[index]!.oneRepMax,
            },
          ]),
        );
        const entries = showcaseEntries(candidates, records);
        setResult({
          exercises,
          attempt,
          state: entries.length > 0 ? { status: 'ready', entries } : NONE,
        });
      } catch {
        if (read !== latest.current) return;
        setResult({ exercises, attempt, state: { status: 'error' } });
      }
    })();
  }, [active, accessToken, personId, exercises, attempt]);

  return { state: shownState(), retry: () => setAttempt((n) => n + 1) };

  function shownState(): ShowcaseState {
    if (!exercises) return NONE;
    if (result?.exercises === exercises && result.attempt === attempt) return result.state;
    // Being read: the case it showed stays up; otherwise a placeholder for each lift they've done.
    if (result?.state.status === 'ready') return result.state;
    const extras = builtinExtrasIfRead();
    if (!extras) return NONE;
    const count = candidatesFor(exercises, extras).length;
    return count > 0 ? { status: 'loading', count } : NONE;
  }
}
