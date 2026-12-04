import { useCallback, useEffect, useState } from 'react';
import { getClientRepRanges, setClientExerciseRange, setClientRepRange } from '../lib/api';
import type { ExerciseProgressionSetting } from '../workouts/exerciseSettingsQueries';
import type { ExerciseRecordWithExercise, RepPRWithExercise } from '../workouts/prSummaryQueries';
import type { RepRange } from '../workouts/progression';

/** What a client's live workout reads for progression: theirs, never their trainer's. */
export interface ClientProgression {
  /** Their one rep range; null with none set (the default applies). */
  range: RepRange | null;
  repPRs: RepPRWithExercise[];
  exerciseRecords: ExerciseRecordWithExercise[];
  /** Each exercise's own range -- their exceptions. */
  exceptions: Map<string, ExerciseProgressionSetting>;
}

const EMPTY: ClientProgression = {
  range: null,
  repPRs: [],
  exerciseRecords: [],
  exceptions: new Map(),
};

/**
 * A client's rep range, exceptions and records, for the live workout their trainer runs
 * (useLiveProgression with a `clientId`): the range and exceptions through the trainer API (an
 * active link, audited when changed -- the same rows the client sees and changes), the records
 * straight from Supabase under the trainer's RLS. Read once as the workout opens; nothing breaks
 * without any of it -- each part that can't be read is left empty. Changes go to the client's own
 * settings, as a change from their page does. The record queries load only when there's a client
 * (as topSetRanges.ts's do), so the person's own live workout never needs them.
 */
export function useClientProgression(clientId: string | null, accessToken: string | undefined) {
  const [data, setData] = useState<ClientProgression>(EMPTY);

  useEffect(() => {
    if (!clientId || !accessToken) return;
    let cancelled = false;
    const records = import('../workouts/prSummaryQueries');
    void Promise.all([
      getClientRepRanges(accessToken, clientId).catch(() => null),
      records
        .then((queries) => queries.fetchAllRepPRs(clientId))
        .catch(() => [] as RepPRWithExercise[]),
      records
        .then((queries) => queries.fetchAllExerciseRecords(clientId))
        .catch(() => [] as ExerciseRecordWithExercise[]),
    ]).then(([ranges, repPRs, exerciseRecords]) => {
      if (cancelled) return;
      setData({
        range: ranges?.range ?? null,
        repPRs,
        exerciseRecords,
        exceptions: new Map((ranges?.exceptions ?? []).map((row) => [row.exerciseId, row])),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [clientId, accessToken]);

  /** Sets the client's one rep range. */
  const saveRange = useCallback(
    async (range: RepRange) => {
      if (!clientId || !accessToken) throw new Error('You are signed out');
      const saved = await setClientRepRange(accessToken, clientId, range);
      setData((prev) => ({ ...prev, range: saved }));
    },
    [clientId, accessToken],
  );

  /** Sets (or, with neither a range nor a step, removes) one exercise's own range. */
  const saveException = useCallback(
    async (
      exerciseId: string,
      setting: { range: RepRange | null; incrementKg: number | null },
    ): Promise<ExerciseProgressionSetting | null> => {
      if (!clientId || !accessToken) throw new Error('You are signed out');
      const saved = await setClientExerciseRange(accessToken, clientId, exerciseId, setting);
      setData((prev) => {
        const exceptions = new Map(prev.exceptions);
        if (saved) exceptions.set(exerciseId, saved);
        else exceptions.delete(exerciseId);
        return { ...prev, exceptions };
      });
      return saved;
    },
    [clientId, accessToken],
  );

  return { data, saveRange, saveException };
}
