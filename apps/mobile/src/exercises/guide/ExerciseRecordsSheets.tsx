import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Badge } from '../../design/Badge';
import { BottomSheet, SheetScrollView } from '../../design/BottomSheet';
import { EmptyState } from '../../design/EmptyState';
import { ErrorState } from '../../design/ErrorState';
import { SkeletonRows } from '../../design/Skeleton';
import { Text } from '../../design/Text';
import { colors, spacing, typeScale } from '../../design/theme';
import { formatDuration } from '../../lib/duration';
import { formatWeightKg } from '../../lib/units';
import { useProfileIfAny } from '../../profile/profileContext';
import { useAppTheme } from '../../theme/appThemeContext';
import { useRangeFor } from '../../workouts/topSetRanges';
import type { ExerciseLog, SetRecord } from '../../workouts/workoutQueries';
import type { MeasurementType } from '../movementTypes';
import { exerciseRecords, logEntries } from './exerciseLogs';

type Unit = 'kg' | 'lb';
type WorkoutQueries = typeof import('../../workouts/workoutQueries');

/** A set as its kind records it: "60kg × 10", "12 reps", "1:30". */
export function setFigure(set: SetRecord, type: MeasurementType, unit: Unit): string {
  switch (type) {
    case 'weight_reps':
      return `${formatWeightKg(set.weightKg ?? 0, unit)}${unit} × ${set.reps ?? 0}`;
    case 'bodyweight':
      return `${set.reps ?? 0} ${set.reps === 1 ? 'rep' : 'reps'}`;
    case 'timed':
      return formatDuration(set.durationSeconds ?? 0);
  }
}

/** "Thu, 12 Nov", with its year once it isn't this year's. */
function logDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** "12 Nov 2026". */
function recordDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Every time the person did this exercise, read as PRs or Logs opens (and again each time one
 * does, so a workout just finished is in it), the last read shown meanwhile.
 */
function useExerciseLogs(exerciseId: string, wanted: boolean) {
  const userId = useProfileIfAny()?.id ?? null;
  const [logs, setLogs] = useState<ExerciseLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!wanted || !userId) return undefined;
    let live = true;
    setError(null);
    // Loaded on first use, so the exercise pages never pull the database client in where they
    // load (as the app's other first-use loads are: health/healthKit.ts, widgets/loadWidgets.ts).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const queries = require('../../workouts/workoutQueries') as WorkoutQueries;
    Promise.resolve()
      .then(() => queries.fetchExerciseLogs(userId, exerciseId))
      .then((read) => {
        if (live) setLogs(read);
      })
      .catch(() => {
        if (live) setError("Couldn't load your logs. Check your connection and try again.");
      });
    return () => {
      live = false;
    };
  }, [wanted, userId, exerciseId, attempt]);
  return { userId, logs, error, retry: () => setAttempt((n) => n + 1) };
}

/**
 * The Exercise Guide's PRs and Logs (Harbir's call, 2026-12-04: just what each says, on the page --
 * never the exercise's whole page): each a sheet over it. PRs is the exercise's PR as it stands,
 * its best top set ever, and a true 1 Rep Max where one's logged; Logs is every time it was done,
 * newest first, each its top set and working sets, marked PR where it was one. Its own rows only.
 */
export function ExerciseRecordsSheets({
  exerciseId,
  exerciseName,
  measurementType,
  open,
  onClose,
  testID,
}: {
  exerciseId: string;
  exerciseName: string;
  /** What its sets record; until its guide's read, the latest log's. */
  measurementType?: MeasurementType;
  open: 'prs' | 'logs' | null;
  onClose: () => void;
  testID: string;
}) {
  const { userId, logs, error, retry } = useExerciseLogs(exerciseId, open !== null);
  const rangeFor = useRangeFor(userId);
  const range = rangeFor(exerciseId);
  const unit: Unit = useProfileIfAny()?.weightUnit === 'lb' ? 'lb' : 'kg';
  const accent = useAppTheme().accent.accent;
  const { height } = useWindowDimensions();
  const type: MeasurementType =
    measurementType ?? logs?.[logs.length - 1]?.measurementType ?? 'weight_reps';
  const entries = useMemo(() => (logs ? logEntries(logs, type, range) : []), [logs, type, range]);
  const records = useMemo(
    () => (logs ? exerciseRecords(logs, type, range) : null),
    [logs, type, range],
  );

  const state = (empty: { title: string; description: string }, body: ReactNode) =>
    logs === null ? (
      error ? (
        <ErrorState testID={`${testID}-error`} message={error} onRetry={retry} />
      ) : (
        <SkeletonRows testID={`${testID}-loading`} count={3} />
      )
    ) : body === null ? (
      <EmptyState testID={`${testID}-empty`} title={empty.title} description={empty.description} />
    ) : (
      body
    );

  return (
    <>
      <BottomSheet
        visible={open === 'prs'}
        onClose={onClose}
        swipeToDismiss
        testID={`${testID}-prs`}
      >
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            PRs
          </Text>
        </View>
        {state(
          {
            title: 'No PR yet',
            description: `Log ${exerciseName} in a workout and your best set shows here.`,
          },
          records?.pr ? (
            <View style={styles.records}>
              <View testID={`${testID}-pr`} style={styles.prHero}>
                <Text style={[styles.prFigure, { color: accent }]}>
                  {setFigure(records.pr.set, type, unit)}
                </Text>
                <Text style={styles.meta}>
                  Your best top set · {recordDate(records.pr.performedAt)}
                </Text>
              </View>
              {records.oneRepMax ? (
                <View testID={`${testID}-one-rep-max`} style={styles.recordRow}>
                  <View style={styles.recordWords}>
                    <Text style={styles.recordLabel}>1 Rep Max</Text>
                    <Text style={styles.meta}>{recordDate(records.oneRepMax.performedAt)}</Text>
                  </View>
                  <Text style={styles.recordFigure}>
                    {`${formatWeightKg(records.oneRepMax.set.weightKg ?? 0, unit)}${unit}`}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null,
        )}
      </BottomSheet>

      <BottomSheet
        visible={open === 'logs'}
        onClose={onClose}
        swipeToDismiss
        testID={`${testID}-logs`}
      >
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Logs
          </Text>
          {entries.length > 0 ? (
            <Text testID={`${testID}-logs-count`} style={styles.meta}>
              {entries.length} {entries.length === 1 ? 'time' : 'times'}
            </Text>
          ) : null}
        </View>
        {state(
          {
            title: 'No logs yet',
            description: `Each time you log ${exerciseName} in a workout, it's listed here.`,
          },
          entries.length > 0 ? (
            <SheetScrollView
              style={{ maxHeight: Math.round(height * 0.6) }}
              showsVerticalScrollIndicator={false}
            >
              {entries.map((entry, i) => (
                <View
                  key={`${entry.workoutId}-${i}`}
                  testID={`${testID}-log-${i}`}
                  style={[styles.logRow, i > 0 && styles.divided]}
                  accessible
                  accessibilityLabel={[
                    logDate(entry.performedAt),
                    `${entry.sets} ${entry.sets === 1 ? 'set' : 'sets'}`,
                    entry.topSet
                      ? `top set ${setFigure(entry.topSet, entry.measurementType, unit)}`
                      : null,
                    entry.pr ? 'a PR' : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                >
                  <View style={styles.recordWords}>
                    <Text style={styles.logDate}>{logDate(entry.performedAt)}</Text>
                    <Text style={styles.meta}>
                      {entry.sets} {entry.sets === 1 ? 'set' : 'sets'}
                    </Text>
                  </View>
                  {entry.pr ? <Badge label="PR" testID={`${testID}-log-${i}-pr`} /> : null}
                  {entry.topSet ? (
                    <Text style={styles.logFigure}>
                      {setFigure(entry.topSet, entry.measurementType, unit)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </SheetScrollView>
          ) : null,
        )}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  title: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  meta: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  records: {
    gap: spacing.lg,
  },
  prHero: {
    gap: spacing.xs,
  },
  prFigure: {
    ...typeScale.figureHero,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  recordWords: {
    flex: 1,
    gap: 2,
  },
  recordLabel: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  recordFigure: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  logDate: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  logFigure: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
});
