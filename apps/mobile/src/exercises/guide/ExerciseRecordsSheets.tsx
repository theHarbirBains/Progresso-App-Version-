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
import { exerciseRecords, logEntries, type DatedSet, type LogEntry } from './exerciseLogs';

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

/** "1 time", "14 times". */
function timesText(count: number): string {
  return `${count} ${count === 1 ? 'time' : 'times'}`;
}

/** "1 set", "3 sets". */
function setsText(count: number): string {
  return `${count} ${count === 1 ? 'set' : 'sets'}`;
}

/** One of the sheets: over the page, swiped down to close, its title over what it holds. */
function RecordsSheet({
  visible,
  onClose,
  title,
  count,
  testID,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** How many times it was done, beside the title, once there are any. */
  count?: number;
  testID: string;
  children: ReactNode;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} swipeToDismiss testID={testID}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
        {count ? (
          <Text testID={`${testID}-count`} style={styles.meta}>
            {timesText(count)}
          </Text>
        ) : null}
      </View>
      {children}
    </BottomSheet>
  );
}

/** One time it was done, as Logs lists it: its day and sets, PR where it was one, its top set. */
function LogRow({
  entry,
  unit,
  divided,
  testID,
}: {
  entry: LogEntry;
  unit: Unit;
  divided: boolean;
  testID: string;
}) {
  const topSet = entry.topSet ? setFigure(entry.topSet, entry.measurementType, unit) : null;
  return (
    <View
      testID={testID}
      style={[styles.logRow, divided && styles.divided]}
      accessible
      accessibilityLabel={[
        logDate(entry.performedAt),
        setsText(entry.sets),
        topSet ? `top set ${topSet}` : null,
        entry.pr ? 'a PR' : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.recordWords}>
        <Text style={styles.logDate}>{logDate(entry.performedAt)}</Text>
        <Text style={styles.meta}>{setsText(entry.sets)}</Text>
      </View>
      {entry.pr ? <Badge label="PR" testID={`${testID}-pr`} /> : null}
      {topSet ? <Text style={styles.logFigure}>{topSet}</Text> : null}
    </View>
  );
}

/**
 * A set as History lists it: its figure -- a unilateral set's two sides named, Left first ("L 40 kg
 * × 10 · R 35 kg × 8"), or "each" where both sides were the same.
 */
function groupFigure(group: readonly SetRecord[], type: MeasurementType, unit: Unit): string {
  const sided = [...group]
    .filter((set) => set.side === 'left' || set.side === 'right')
    .sort((a, b) => (a.side === 'left' ? 0 : 1) - (b.side === 'left' ? 0 : 1));
  if (sided.length < 2) return setFigure(group[0]!, type, unit);
  const figures = sided.map((set) => setFigure(set, type, unit));
  if (figures.every((figure) => figure === figures[0])) return `${figures[0]} each`;
  return sided.map((set, i) => `${set.side === 'left' ? 'L' : 'R'} ${figures[i]}`).join(' · ');
}

/** Its PR as it stands, big in the accent, and a true 1 Rep Max where one's logged (PRs, History). */
function Records({
  pr,
  oneRepMax,
  type,
  unit,
  accent,
  testID,
}: {
  pr: DatedSet;
  oneRepMax: DatedSet | null;
  type: MeasurementType;
  unit: Unit;
  accent: string;
  testID: string;
}) {
  return (
    <View style={styles.records}>
      <View testID={`${testID}-pr`} style={styles.prHero}>
        <Text style={[styles.prFigure, { color: accent }]}>{setFigure(pr.set, type, unit)}</Text>
        <Text style={styles.meta}>Your best top set · {recordDate(pr.performedAt)}</Text>
      </View>
      {oneRepMax ? (
        <View testID={`${testID}-one-rep-max`} style={styles.recordRow}>
          <View style={styles.recordWords}>
            <Text style={styles.recordLabel}>1 Rep Max</Text>
            <Text style={styles.meta}>{recordDate(oneRepMax.performedAt)}</Text>
          </View>
          <Text style={styles.recordFigure}>
            {`${formatWeightKg(oneRepMax.set.weightKg ?? 0, unit)}${unit}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * One time it was done, as History lists it: its day (PR where its top set was one), then every
 * working set in order, the top set in chalk and the rest quieter.
 */
function Session({
  entry,
  unit,
  divided,
  testID,
}: {
  entry: LogEntry;
  unit: Unit;
  divided: boolean;
  testID: string;
}) {
  const figures = entry.setGroups.map((group) => ({
    figure: groupFigure(group, entry.measurementType, unit),
    top: !!entry.topSet && group.some((set) => set.id === entry.topSet!.id),
  }));
  return (
    <View
      testID={testID}
      style={[styles.session, divided && styles.divided]}
      accessible
      accessibilityLabel={[
        logDate(entry.performedAt),
        `${setsText(entry.sets)}: ${figures.map(({ figure }) => figure).join(', ')}`,
        entry.topSet ? `top set ${setFigure(entry.topSet, entry.measurementType, unit)}` : null,
        entry.pr ? 'a PR' : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.sessionHead}>
        <Text style={styles.logDate}>{logDate(entry.performedAt)}</Text>
        {entry.pr ? <Badge label="PR" testID={`${testID}-pr`} /> : null}
      </View>
      <View style={styles.sessionSets}>
        {figures.map(({ figure, top }, i) => (
          <Text
            key={i}
            testID={top ? `${testID}-top-set` : undefined}
            style={[styles.setFigure, top && styles.topSetFigure]}
          >
            {figure}
          </Text>
        ))}
      </View>
    </View>
  );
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
 * History is the live workout's View History (Harbir's ask, 2026-12-05 -- in place of the
 * exercise's whole page, so the workout stays where it was): the exercise's name, its PR and 1 Rep
 * Max held at the top, then every time it was done, newest first, each with all its working sets.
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
  open: 'prs' | 'logs' | 'history' | null;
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
      <RecordsSheet visible={open === 'prs'} onClose={onClose} title="PRs" testID={`${testID}-prs`}>
        {state(
          {
            title: 'No PR yet',
            description: `Log ${exerciseName} in a workout and your best set shows here.`,
          },
          records?.pr ? (
            <Records
              pr={records.pr}
              oneRepMax={records.oneRepMax}
              type={type}
              unit={unit}
              accent={accent}
              testID={testID}
            />
          ) : null,
        )}
      </RecordsSheet>

      <RecordsSheet
        visible={open === 'logs'}
        onClose={onClose}
        title="Logs"
        count={entries.length}
        testID={`${testID}-logs`}
      >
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
                <LogRow
                  key={`${entry.workoutId}-${i}`}
                  entry={entry}
                  unit={unit}
                  divided={i > 0}
                  testID={`${testID}-log-${i}`}
                />
              ))}
            </SheetScrollView>
          ) : null,
        )}
      </RecordsSheet>

      <RecordsSheet
        visible={open === 'history'}
        onClose={onClose}
        title={exerciseName}
        count={entries.length}
        testID={`${testID}-history`}
      >
        {state(
          {
            title: 'No history yet',
            description: `Each time you log ${exerciseName} in a workout, it's listed here.`,
          },
          entries.length > 0 ? (
            <>
              {records?.pr ? (
                <Records
                  pr={records.pr}
                  oneRepMax={records.oneRepMax}
                  type={type}
                  unit={unit}
                  accent={accent}
                  testID={`${testID}-history`}
                />
              ) : null}
              <SheetScrollView
                testID={`${testID}-history-sessions`}
                style={[styles.sessions, { maxHeight: Math.round(height * 0.5) }]}
                showsVerticalScrollIndicator={false}
              >
                {entries.map((entry, i) => (
                  <Session
                    key={`${entry.workoutId}-${i}`}
                    entry={entry}
                    unit={unit}
                    divided={i > 0}
                    testID={`${testID}-history-${i}`}
                  />
                ))}
              </SheetScrollView>
            </>
          ) : null,
        )}
      </RecordsSheet>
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
    flexShrink: 1,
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
  // History's sessions: on a hairline under its records, each its day over its sets.
  sessions: {
    marginTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  session: {
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  sessionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sessionSets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.lg,
    rowGap: spacing.xs,
  },
  setFigure: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  topSetFigure: {
    color: colors.textPrimary,
  },
});
