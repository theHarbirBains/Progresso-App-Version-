import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import {
  CARDIO_INFO,
  cardioDetails,
  cardioName,
  formatKm,
  formatKmh,
  formatRate,
  rateLabel,
  type CardioActivity,
} from '../cardio/cardioActivities';
import { fetchCardioHistory, type CardioHistoryEntry } from '../cardio/cardioQueries';
import { formatMinutes } from '../cardio/workoutTime';
import { EmptyState } from '../design/EmptyState';
import { FilterChips } from '../design/FilterChips';
import { ListRow } from '../design/ListRow';
import { SegmentedControl } from '../design/SegmentedControl';
import { SkeletonCards } from '../design/Skeleton';
import { HeroFigure } from '../design/StatStrip';
import { StatTiles, type StatTile } from '../design/StatTiles';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import {
  activitiesDone,
  beforeRange,
  bestsOf,
  byActivity,
  CARDIO_RANGES,
  figuresOf,
  inRange,
  rateOf,
  totalsOf,
  type CardioRange,
} from './cardioProgress';
import { SectionScroll } from './progressPage';

interface Props {
  accentColor: string;
  onAccentColor: string;
  /** Opens the workout a session was in. */
  onOpenWorkout: (workoutId: string) => void;
  now?: () => Date;
  /** Whose cardio: the signed-in person's own unless given (a trainer's view of a client). */
  ownerId?: string;
}

type ActivityChoice = 'all' | CardioActivity;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Sessions listed for a range, the latest first. */
const RECENT_SHOWN = 5;

const RANGE_WORDS: Record<CardioRange, string> = {
  week: 'in the last 7 days',
  month: 'in the last 30 days',
  quarter: 'in the last 3 months',
  all: 'yet',
};

/** Under the big figure: whose time, over what. */
const HERO_WORDS: Record<CardioRange, string> = {
  week: 'in the last 7 days',
  month: 'in the last 30 days',
  quarter: 'in the last 3 months',
  all: 'all time',
};

/** What a range is said against: the same number of days just before it. */
const BEFORE_WORDS: Record<Exclude<CardioRange, 'all'>, string> = {
  week: 'the 7 days before',
  month: 'the 30 days before',
  quarter: 'the 3 months before',
};

/** A part of the tab: a section on a hairline, its title plain (title3). */
function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.part}>
      <Text style={styles.partTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** "Thu, Nov 12" -- and the year, when it isn't this one. */
function dayName(iso: string, now: Date): string {
  const at = new Date(iso);
  const day = `${WEEKDAYS[at.getDay()]}, ${MONTHS[at.getMonth()]} ${at.getDate()}`;
  return at.getFullYear() === now.getFullYear() ? day : `${day}, ${at.getFullYear()}`;
}

const sessionsText = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;

/** "+40 min on the 30 days before", "Same as the 7 days before" -- a change of time, never judged. */
function timeAgainst(seconds: number, before: number, words: string): string {
  const change = seconds - before;
  if (Math.abs(change) < 60) return `Same as ${words}`;
  return `${change > 0 ? '+' : '−'}${formatMinutes(Math.abs(change))} on ${words}`;
}

/**
 * Progress's Cardio tab (Harbir's ask, 2026-12-05: "way too much going on ... really simplify but
 * still get the point across"): the cardio in the person's finished workouts, worked out from what
 * was saved and nothing else (progress/cardioProgress.ts) -- read each time the tab opens. A range
 * (Week, Month, 3 Months, All Time) and an activity (All, or each one done, the most sessions
 * first) pick what it's over. Its time leads, against the same days just before; then square
 * widgets: the sessions and distance; for All each activity's time (a tap shows that activity);
 * for one activity its averages and all-time bests -- only what it recorded; and the latest few
 * sessions, each opening its workout. No bars, no line graph, no calories, nothing from lifting.
 */
export function CardioProgressSection({
  accentColor,
  onAccentColor,
  onOpenWorkout,
  now: nowFn = () => new Date(),
  ownerId,
}: Props) {
  const { user } = useAuth();
  const userId = ownerId ?? user?.id;
  const [records, setRecords] = useState<CardioHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<CardioRange>('month');
  const [choice, setChoice] = useState<ActivityChoice>('all');
  const now = nowFn();

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchCardioHistory(userId)
      .then((rows) => {
        if (!cancelled) setRecords(rows);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load your cardio');
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const done = useMemo(() => activitiesDone(records ?? []), [records]);
  // Someone who's done one kind is shown it, with its own figures; an activity chosen and then
  // gone (its last session deleted) goes back to All.
  const activity: ActivityChoice =
    done.length === 1 ? done[0] : choice !== 'all' && done.includes(choice) ? choice : 'all';
  const ofActivity = useMemo(
    () => (records ?? []).filter((r) => activity === 'all' || r.activity === activity),
    [records, activity],
  );

  if (error) {
    return (
      <SectionScroll testID="progress-cardio" contentContainerStyle={styles.content}>
        <Text testID="progress-cardio-error" style={styles.body}>
          {error}
        </Text>
      </SectionScroll>
    );
  }
  if (records === null) {
    return (
      <SectionScroll>
        <SkeletonCards testID="progress-cardio-loading" heights={[96, 220, 160]} />
      </SectionScroll>
    );
  }
  if (records.length === 0) {
    return (
      <SectionScroll testID="progress-cardio" contentContainerStyle={styles.content}>
        <EmptyState
          testID="progress-cardio-empty"
          icon={<Feather name="activity" size={22} color={colors.textMuted} />}
          title="No cardio yet"
          description="Add a run, a ride or the treadmill to any workout, and your sessions, time, distance and pace show here."
        />
      </SectionScroll>
    );
  }

  const shown = inRange(ofActivity, range, now);
  const totals = totalsOf(shown);
  const before = beforeRange(ofActivity, range, now);
  const activityName = activity === 'all' ? 'cardio' : CARDIO_INFO[activity].label;
  const against =
    range !== 'all' && before !== null && (shown.length > 0 || before.length > 0)
      ? timeAgainst(totals.seconds, totalsOf(before).seconds, BEFORE_WORDS[range])
      : null;

  const figures: StatTile[] = [
    {
      key: 'sessions',
      testID: 'progress-cardio-sessions',
      label: totals.sessions === 1 ? 'Session' : 'Sessions',
      value: String(totals.sessions),
    },
    ...(totals.withDistance > 0
      ? [
          {
            key: 'distance',
            testID: 'progress-cardio-distance',
            label: 'Distance',
            value: formatKm(totals.distanceM),
          },
        ]
      : []),
  ];

  return (
    <SectionScroll testID="progress-cardio" contentContainerStyle={styles.content}>
      <SegmentedControl
        testID="progress-cardio-range"
        options={CARDIO_RANGES.map(({ label, value }) => ({ label, value }))}
        value={range}
        onChange={setRange}
        accentColor={accentColor}
        onAccentColor={onAccentColor}
        stretch
        sliding
      />
      {done.length > 1 ? (
        <View>
          <FilterChips<ActivityChoice>
            testID="progress-cardio-activity"
            options={[
              { value: 'all', label: 'All' },
              ...done.map((value) => ({ value, label: CARDIO_INFO[value].label })),
            ]}
            value={activity}
            onChange={setChoice}
            accentColor={accentColor}
            onAccentColor={onAccentColor}
          />
        </View>
      ) : null}

      {/* Its time as the one big figure, against the same days just before. */}
      <HeroFigure
        testID="progress-cardio-time"
        value={formatMinutes(totals.seconds)}
        label={
          <View style={styles.heroWords}>
            <Text style={styles.heroLabel}>
              {`${activity === 'all' ? 'Cardio' : CARDIO_INFO[activity].label} ${HERO_WORDS[range]}`}
            </Text>
            {against ? (
              <Text testID="progress-cardio-against" style={styles.caption}>
                {against}
              </Text>
            ) : null}
          </View>
        }
      />

      {shown.length === 0 ? (
        <Text testID="progress-cardio-none" style={styles.body}>
          No {activityName} {RANGE_WORDS[range]}.
        </Text>
      ) : (
        <StatTiles testID="progress-cardio-figures" tiles={figures} />
      )}

      {activity === 'all' && shown.length > 0 ? (
        <StatTiles
          testID="progress-cardio-shares"
          title="By Activity"
          tiles={byActivity(shown).map((share) => ({
            key: share.activity,
            testID: `progress-cardio-share-${share.activity}`,
            label: CARDIO_INFO[share.activity].label,
            value: formatMinutes(share.seconds),
            note: [
              sessionsText(share.sessions),
              ...(share.withDistance > 0 ? [formatKm(share.distanceM)] : []),
            ].join(' · '),
            onPress: () => setChoice(share.activity),
          }))}
        />
      ) : null}

      {activity !== 'all' && shown.length > 0 ? (
        <StatTiles
          testID="progress-cardio-averages"
          title="Averages"
          tiles={averageTiles(shown, activity)}
        />
      ) : null}

      {activity !== 'all' ? (
        <StatTiles
          testID="progress-cardio-bests"
          title="All-Time Bests"
          tiles={bestTiles(ofActivity, activity, now)}
        />
      ) : null}

      {shown.length > 0 ? (
        <Part title="Recent Sessions">
          {[...shown]
            .reverse()
            .slice(0, RECENT_SHOWN)
            .map((record, index) => (
              <ListRow
                key={record.id}
                testID={`progress-cardio-session-${record.id}`}
                title={cardioName(record)}
                subtitle={cardioDetails(record)}
                detail={dayName(record.performedAt, now)}
                onPress={() => onOpenWorkout(record.workoutId)}
                divider={index > 0}
              />
            ))}
          {shown.length > RECENT_SHOWN ? (
            <Text style={styles.caption}>
              The latest {RECENT_SHOWN} of {shown.length}.
            </Text>
          ) : null}
        </Part>
      ) : null}
    </SectionScroll>
  );
}

/** One activity's averages over the range, as widgets: only what its sessions recorded. */
function averageTiles(records: CardioHistoryEntry[], activity: CardioActivity): StatTile[] {
  const figures = figuresOf(records);
  const { rate, levelLabel } = CARDIO_INFO[activity];
  const tiles: StatTile[] = [];
  const add = (key: string, label: string, value: string, unit?: string) =>
    tiles.push({ key, testID: `progress-cardio-avg-${key}`, label, value, unit });
  if (figures.averageSeconds !== null)
    add('time', 'Avg time', formatMinutes(figures.averageSeconds));
  if (figures.averageDistanceM !== null) {
    add('distance', 'Avg distance', formatKm(figures.averageDistanceM));
  }
  if (figures.averageSpeedKmh !== null) {
    const told = rate && rate !== 'speed' ? formatRate(figures.averageSpeedKmh, rate) : null;
    if (rate && told) add('rate', `Avg ${rateLabel(rate).toLowerCase()}`, told);
    add('speed', 'Avg speed', formatKmh(figures.averageSpeedKmh));
  }
  if (figures.averageSpeedSetting !== null) {
    add('setting', 'Avg machine speed', String(Number(figures.averageSpeedSetting.toFixed(1))));
  }
  if (figures.averageIncline !== null) {
    // As the machine shows it: a number, no unit.
    add('incline', 'Avg incline', String(Number(figures.averageIncline.toFixed(1))));
  }
  if (figures.averageLevel !== null) {
    add(
      'level',
      `Avg ${levelLabel.toLowerCase()}`,
      String(Number(figures.averageLevel.toFixed(1))),
    );
  }
  if (figures.averageStrokeRate !== null) {
    add('strokes', 'Avg stroke rate', String(Math.round(figures.averageStrokeRate)), 'spm');
  }
  if (figures.floors !== null) add('floors', 'Floors', figures.floors.toLocaleString('en-US'));
  if (figures.steps !== null) add('steps', 'Steps', figures.steps.toLocaleString('en-US'));
  if (figures.laps !== null) add('laps', 'Laps', figures.laps.toLocaleString('en-US'));
  return tiles;
}

/** One activity's all-time bests as widgets: its longest session, farthest and fastest. */
function bestTiles(records: CardioHistoryEntry[], activity: CardioActivity, now: Date): StatTile[] {
  const { longest, farthest, fastest } = bestsOf(records);
  const rate = rateOf(activity);
  const tiles: StatTile[] = [];
  if (longest) {
    tiles.push({
      key: 'longest',
      testID: 'progress-cardio-best-longest',
      label: 'Longest',
      value: formatMinutes(longest.durationSeconds),
      note: dayName(longest.performedAt, now),
    });
  }
  if (farthest && farthest.distanceM !== null) {
    tiles.push({
      key: 'farthest',
      testID: 'progress-cardio-best-farthest',
      label: 'Farthest',
      value: formatKm(farthest.distanceM),
      note: dayName(farthest.performedAt, now),
    });
  }
  if (fastest) {
    const value = rate ? formatRate(fastest.speedKmh, rate) : formatKmh(fastest.speedKmh);
    if (value) {
      tiles.push({
        key: 'fastest',
        testID: 'progress-cardio-best-fastest',
        label: rate && rate !== 'speed' ? `Best ${rateLabel(rate).toLowerCase()}` : 'Fastest',
        value,
        note: dayName(fastest.record.performedAt, now),
      });
    }
  }
  return tiles;
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  heroWords: {
    gap: 2,
  },
  heroLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // A part: a section on a hairline (Meet Day), its title plain.
  part: {
    paddingTop: spacing.md,
    gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  partTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  body: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  caption: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
