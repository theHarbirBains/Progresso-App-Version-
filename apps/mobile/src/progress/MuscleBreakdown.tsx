import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AnimatedBar } from '../design/AnimatedBar';
import { TextButton } from '../design/Button';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../design/theme';
import { MuscleFigure } from '../exercises/MuscleFigure';
import { MUSCLE_GROUP_LABELS } from '../exercises/muscleGroups';
import { fromKg } from '../lib/units';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { LEVEL_COLORS } from './MuscleActivityFigure';
import {
  ACTIVITY_LEVEL_LABELS,
  ACTIVITY_LEVEL_NOTES,
  sinceText,
  type ActivityPeriod,
  type BreakdownSort,
  type GroupActivity,
} from './muscleActivity';
import { countText } from '../lib/countText';

// Muscle Breakdown's rows (Progress's Muscles tab, MuscleActivitySection): a muscle group's row --
// its figure, level, when it was last trained and the figure it's sorted by -- and, opened, its
// details: its level as a pill, its figures two by two and its exercises. Out of
// MuscleActivitySection.tsx as it was (2026-12-05), nothing changed.

/** How many of a group's exercises its row lists, opened. */
const EXERCISES_SHOWN = 5;
/** A breakdown row's muscle picture. */
const THUMB = 44;

/** "3,240 lb" -- a volume in the person's unit, to the whole number. */
export function volumeText(kg: number, unit: 'kg' | 'lb'): string {
  return `${Math.round(fromKg(kg, unit)).toLocaleString('en-US')} ${unit}`;
}

/** A level's swatch, in its colour. */
export function Swatch({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}
      importantForAccessibility="no"
    />
  );
}

/** "5 sessions · 14 sets · 3,240 lb" -- what a row says it was. */
function statsLine(group: GroupActivity, unit: 'kg' | 'lb'): string {
  if (group.sets === 0) {
    return group.secondarySets > 0
      ? `Also worked · ${countText(group.secondarySets, 'set', 'sets')}`
      : 'Nothing logged';
  }
  const parts = [
    countText(group.sessions, 'session', 'sessions'),
    countText(group.sets, 'set', 'sets'),
  ];
  if (group.volumeKg > 0) parts.push(volumeText(group.volumeKg, unit));
  return parts.join(' · ');
}

/** Comes in softly -- a short fade and lift -- when it first appears; at once under Reduce Motion. */
export function SoftAppear({ children, testID }: { children: ReactNode; testID?: string }) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      shown.setValue(1);
      return undefined;
    }
    const animation = Animated.timing(shown, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, shown]);
  return (
    <Animated.View
      testID={testID}
      style={{
        opacity: shown,
        transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

// Training Balance's upper body: magnitude in chalk (Meet Day -- the extra blue went), against the
// lower body in the accent.
export const UPPER = withAlpha(colors.chalk, 0.55);

/** The figure a row leads with, by its sort: its sets, its volume or its sessions. */
function rowFigure(
  group: GroupActivity,
  sort: BreakdownSort,
  unit: 'kg' | 'lb',
): { value: string; label: string; muted: boolean } {
  if (sort === 'volume' && group.volumeKg > 0) {
    return {
      value: Math.round(fromKg(group.volumeKg, unit)).toLocaleString('en-US'),
      label: unit,
      muted: false,
    };
  }
  if (sort === 'frequency' && group.sessions > 0) {
    return {
      value: group.sessions.toLocaleString('en-US'),
      label: group.sessions === 1 ? 'session' : 'sessions',
      muted: false,
    };
  }
  if (group.sets > 0) {
    return {
      value: group.sets.toLocaleString('en-US'),
      label: group.sets === 1 ? 'set' : 'sets',
      muted: false,
    };
  }
  if (group.secondarySets > 0) {
    return {
      value: group.secondarySets.toLocaleString('en-US'),
      label: 'also worked',
      muted: true,
    };
  }
  return { value: '—', label: '', muted: true };
}

/**
 * One muscle in Muscle Breakdown, easy to scan: its picture (Harbir's figure of it, its muscles in
 * its level's colour), its name, a dot of its level's colour and when it was last trained, and on
 * the right the figure it's sorted by -- its sets, volume or sessions -- with a bar of it against
 * the busiest muscle's. A tap opens it in place: its level, its figures as blocks of their own and
 * the exercises behind it.
 */
export function BreakdownRow({
  group,
  share,
  sort,
  now,
  unit,
  period,
  expanded,
  divider,
  onPress,
  onOpenExercise,
}: {
  group: GroupActivity;
  share: number;
  sort: BreakdownSort;
  now: Date;
  unit: 'kg' | 'lb';
  period: ActivityPeriod;
  expanded: boolean;
  divider: boolean;
  onPress: () => void;
  onOpenExercise?: (exerciseId: string, exerciseName: string) => void;
}) {
  const name = MUSCLE_GROUP_LABELS[group.group];
  // When it was last trained as an exercise's own muscle, as its colour.
  const last = sinceText(group.lastTrainedAt, now);
  const color = LEVEL_COLORS[group.level];
  const figure = rowFigure(group, sort, unit);
  return (
    <View style={divider && styles.rowDivider}>
      <Pressable
        testID={`muscle-activity-row-${group.group}`}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${name}. ${ACTIVITY_LEVEL_LABELS[group.level]}. ${statsLine(
          group,
          unit,
        )}${last ? `. Last trained ${last}` : ''}`}
        accessibilityHint={expanded ? 'Closes its details.' : 'Shows its exercises.'}
      >
        <View style={styles.thumb}>
          <MuscleFigure
            group={group.group}
            accentColor={group.level === 'none' ? undefined : color}
            width={THUMB}
            height={THUMB}
          />
        </View>
        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <View style={styles.rowWords}>
              <Text style={styles.rowName} numberOfLines={1}>
                {name}
              </Text>
              <View style={styles.rowWhenLine}>
                <Swatch color={color} size={8} />
                <Text style={styles.rowWhen} numberOfLines={1}>
                  {last ?? (group.secondarySets > 0 ? 'Not trained directly' : 'Nothing logged')}
                </Text>
              </View>
            </View>
            <View style={styles.rowFigure}>
              <Text
                style={[styles.rowFigureValue, figure.muted && styles.rowFigureMuted]}
                numberOfLines={1}
              >
                {figure.value}
              </Text>
              {figure.label ? (
                <Text style={styles.rowFigureLabel} numberOfLines={1}>
                  {figure.label}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.rowBar}>
            <AnimatedBar
              fraction={share}
              color={color}
              testID={`muscle-activity-bar-${group.group}`}
            />
          </View>
        </View>
        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.textMuted}
        />
      </Pressable>

      {expanded ? (
        <SoftAppear testID="muscle-activity-group">
          <GroupDetails
            group={group}
            color={color}
            now={now}
            unit={unit}
            period={period}
            onOpenExercise={onOpenExercise}
          />
        </SoftAppear>
      ) : null}
    </View>
  );
}

/**
 * A muscle opened: its level as a pill with its days, its figures as blocks (sessions, working
 * sets, volume, and sessions a week -- or, over 7 days, the sets of exercises that also work it),
 * then its exercises, each with when it was last done on the left and its sets and volume on the
 * right; five, then Show All.
 */
function GroupDetails({
  group,
  color,
  now,
  unit,
  period,
  onOpenExercise,
}: {
  group: GroupActivity;
  color: string;
  now: Date;
  unit: 'kg' | 'lb';
  period: ActivityPeriod;
  onOpenExercise?: (exerciseId: string, exerciseName: string) => void;
}) {
  const [allExercises, setAllExercises] = useState(false);
  const exercises = allExercises ? group.exercises : group.exercises.slice(0, EXERCISES_SHOWN);
  const fourth =
    period === 7
      ? { value: group.secondarySets.toLocaleString('en-US'), label: 'Also Worked Sets' }
      : {
          value: group.sessions > 0 ? group.perWeek.toFixed(1) : '0',
          label: 'Sessions / Week',
        };
  return (
    <View style={styles.details}>
      <View testID="muscle-activity-group-level" style={styles.levelRow}>
        <View
          style={[
            styles.levelPill,
            { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.45) },
          ]}
        >
          <Swatch color={color} size={8} />
          <Text style={[styles.levelPillText, { color }]}>
            {ACTIVITY_LEVEL_LABELS[group.level]}
          </Text>
        </View>
        <Text style={styles.levelNote}>{ACTIVITY_LEVEL_NOTES[group.level]}</Text>
      </View>

      <View style={styles.statGrid}>
        <StatStrip
          figures={[
            {
              testID: 'muscle-activity-group-sessions',
              value: group.sessions.toLocaleString('en-US'),
              label: group.sessions === 1 ? 'Session' : 'Sessions',
            },
            {
              testID: 'muscle-activity-group-sets',
              value: group.sets.toLocaleString('en-US'),
              label: 'Working Sets',
            },
          ]}
        />
        <StatStrip
          figures={[
            {
              testID: 'muscle-activity-group-volume',
              value: group.volumeKg > 0 ? volumeText(group.volumeKg, unit) : '—',
              label: 'Volume',
            },
            { testID: 'muscle-activity-group-fourth', value: fourth.value, label: fourth.label },
          ]}
        />
      </View>

      {group.secondarySets > 0 && group.sets > 0 && period !== 7 ? (
        <View testID="muscle-activity-group-also" style={styles.alsoRow}>
          <Feather name="git-branch" size={13} color={colors.textMuted} />
          <Text style={styles.also}>
            Also worked in {countText(group.secondarySets, 'set', 'sets')} of other exercises
          </Text>
        </View>
      ) : null}

      {group.exercises.length > 0 ? (
        <View style={styles.exerciseList}>
          <Text style={styles.kicker}>
            Exercises · {group.exercises.length.toLocaleString('en-US')}
          </Text>
          {exercises.map((exercise, i) => (
            <Pressable
              key={exercise.exerciseId}
              testID={`muscle-activity-exercise-${exercise.exerciseId}`}
              onPress={
                onOpenExercise
                  ? () => onOpenExercise(exercise.exerciseId, exercise.name)
                  : undefined
              }
              disabled={!onOpenExercise}
              style={({ pressed }) => [
                styles.exerciseRow,
                i > 0 && styles.exerciseDivider,
                pressed && styles.pressed,
              ]}
              accessibilityRole={onOpenExercise ? 'button' : undefined}
              accessibilityLabel={[
                exercise.name,
                countText(exercise.sets, 'set', 'sets'),
                ...(exercise.volumeKg > 0 ? [volumeText(exercise.volumeKg, unit)] : []),
                sinceText(exercise.lastDoneAt, now) ?? '',
                ...(exercise.primary ? [] : ['Also works it']),
              ].join(', ')}
            >
              <View style={styles.exerciseWords}>
                <Text style={styles.exerciseName} numberOfLines={2}>
                  {exercise.name}
                </Text>
                <View style={styles.exerciseMeta}>
                  <Text style={styles.exerciseWhen}>{sinceText(exercise.lastDoneAt, now)}</Text>
                  {exercise.primary ? null : (
                    <View style={styles.alsoTag}>
                      <Text style={styles.alsoTagText}>Also works it</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.exerciseFigures}>
                <Text style={styles.exerciseSets}>{countText(exercise.sets, 'set', 'sets')}</Text>
                {exercise.volumeKg > 0 ? (
                  <Text style={styles.exerciseVolume}>{volumeText(exercise.volumeKg, unit)}</Text>
                ) : null}
              </View>
              <Feather name="chevron-right" size={16} color={colors.textMuted} />
            </Pressable>
          ))}
          {group.exercises.length > EXERCISES_SHOWN ? (
            <TextButton
              testID="muscle-activity-group-all-exercises"
              label={allExercises ? 'Show Fewer' : `Show All ${group.exercises.length} Exercises`}
              onPress={() => setAllExercises((all) => !all)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Progress's Muscles tab -- Muscle Analytics (Harbir's redesign, November 2026), from the sets
 * logged and nothing else, never a recovery figure. 7, 30 or 90 days, then:
 * - **Training Summary**: the muscles trained, the working sets and the workouts in the period;
 * - **Muscle Heat Map**: Harbir's figure (a man's or a woman's) from the front or behind, each
 *   muscle group in its level's colour -- coral, amber, teal or slate, by how lately it was trained
 *   -- with the legend beside it; a tap on a muscle shows just it in the breakdown, opened;
 * - **Training Balance**: upper body against lower body, by training volume;
 * - **Muscle Breakdown**: every group's sessions, sets, volume and last trained, sorted Recent,
 *   Sets, Volume or Frequency, six to start and View All Muscles; a row opens to its exercises.
 * All from one read: the person's own last 90 days, as the tab opens and again whenever what's
 * logged may have changed -- `readAgain` changing (coming back to Progress, the shared history
 * changing) and the app coming back to the front -- each worked out against that read's moment,
 * so a muscle's level follows today. What's shown stays while it reads; only the latest read is
 * kept.
 */

const styles = StyleSheet.create({
  // A row pressed lights, never fades.
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + 20,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowWhenLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowWhen: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  // The figure it's sorted by, a readout on the right.
  rowFigure: {
    alignItems: 'flex-end',
    minWidth: 52,
  },
  rowFigureValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  rowFigureMuted: {
    color: colors.textMuted,
  },
  rowFigureLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowBar: {},

  // A muscle opened.
  details: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  levelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  levelPillText: {
    ...typeScale.label,
  },
  levelNote: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // Its figures: two strips of two, aligned.
  statGrid: {
    gap: spacing.md,
  },
  alsoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  also: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flexShrink: 1,
  },
  exerciseList: {
    marginTop: spacing.xs,
  },
  kicker: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + 8,
    paddingVertical: spacing.sm,
  },
  exerciseDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  exerciseWords: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  exerciseName: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  exerciseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  exerciseWhen: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // "Also works it": a quiet chip on a hairline edge, no fill.
  alsoTag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  alsoTagText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  exerciseFigures: {
    alignItems: 'flex-end',
  },
  exerciseSets: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  exerciseVolume: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
});
