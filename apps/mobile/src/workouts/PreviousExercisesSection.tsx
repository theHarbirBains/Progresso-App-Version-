import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar } from '../design/Avatar';
import { TextButton } from '../design/Button';
import { Card } from '../design/Card';
import { Skeleton, SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale, widgetGap } from '../design/theme';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import type { ExerciseRow } from '../exercises/exerciseQueries';
import { machineLine } from '../exercises/machineDetails';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { useProfileIfAny } from '../profile/profileContext';
import { formatRecentDate } from './workoutFormat';
import {
  muscleGroupList,
  planPreviousExercises,
  type PreviousExercise,
  type PreviousSection,
} from './previousExercises';
import { formatSetValues } from './setValues';
import type { PreviousExercisesState } from './usePreviousExercises';

interface Props {
  previous: PreviousExercisesState;
  /** The muscle groups of the exercises already in the workout, in the order they were added. */
  addedGroups: MuscleGroup[];
  /** The exercises the picker can add, by id: a previous exercise shows only as one of these. */
  library: Map<string, ExerciseRow>;
  alreadyAddedIds: Set<string>;
  weightUnit: 'kg' | 'lb';
  onSelect: (exercise: ExerciseRow) => void;
  /** The session's own name -- the split day's ("Lower Body") -- for its card's title. */
  sessionName?: string | null;
  /**
   * Whose sessions they are when they aren't the signed-in person's: a trainer coaching a client
   * sees "Pat's previous session" and Pat's picture.
   */
  person?: PreviousPerson | null;
  testID?: string;
}

/** Someone else's previous exercises: their first name and picture. */
export interface PreviousPerson {
  firstName: string;
  avatarUrl: string | null;
}

/** "3 sets · Top set 80 kg × 8" -- "Best 12 reps", "Best 1:30" -- and who logged it. */
function performanceLine(previous: PreviousExercise, unit: 'kg' | 'lb'): string {
  const parts = [`${previous.setCount} ${previous.setCount === 1 ? 'set' : 'sets'}`];
  if (previous.best) {
    const values = formatSetValues(
      { ...previous.best, measurementType: previous.measurementType },
      unit,
    );
    parts.push(previous.measurementType === 'weight_reps' ? `Top set ${values}` : `Best ${values}`);
  }
  if (previous.byTrainer) parts.push('Logged by your trainer');
  return parts.join(' · ');
}

/** "November 23, 2026". */
function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/** A section's exercises the picker has -- one no longer in the library is never stood in for. */
function availableIn(section: PreviousSection, library: Map<string, ExerciseRow>) {
  return section.exercises.flatMap((done) => {
    const exercise = library.get(done.exerciseId);
    return exercise ? [{ done, exercise }] : [];
  });
}

/** One of the session card's figures (Meet Day): the number in mono over what it counts. */
function Stat({
  value,
  label,
  divider,
  testID,
}: {
  value: number;
  label: string;
  divider: boolean;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      style={[styles.stat, divider && styles.statDivider]}
      accessible
      accessibilityLabel={`${value} ${label}`}
    >
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/**
 * The top of a live workout's Add Exercise -- Last Time (previousExercises.ts): what the person
 * did the last time they trained each muscle group, laid out after Harbir's reference, in Meet Day
 * (section 3 step 2). The session as an attempt card first: "Your previous session", the split
 * day's name (or, without one, their recent training), the day it was last done and their profile
 * picture (their initials without one), then how many muscle groups, exercises and sets there are
 * below as mono figures. Then the muscle groups, each a section on a hairline -- its name, when it
 * was last trained -- and its exercises, each the very one they did, with its photo, its setup and
 * how it went in mono, a tap from being added.
 */
export function PreviousExercisesSection({
  previous,
  addedGroups,
  library,
  alreadyAddedIds,
  weightUnit,
  onSelect,
  sessionName,
  person,
  testID = 'previous-exercises',
}: Props) {
  const profile = useProfileIfAny();
  const whose = person ? `${person.firstName}’s` : 'Your';
  const [expanded, setExpanded] = useState(false);
  const plan = useMemo(
    () => planPreviousExercises(previous.groups, { dayGroups: previous.dayGroups, addedGroups }),
    [previous.groups, previous.dayGroups, addedGroups],
  );
  const shown = expanded ? plan.sections : plan.sections.slice(0, plan.initialCount);
  const hidden = plan.sections.length - shown.length;

  if (previous.status === 'loading') {
    return (
      <View testID={testID} style={styles.stack}>
        <View testID={`${testID}-loading`} style={styles.stack}>
          <Skeleton height={176} radius={radii.lg} />
          <SkeletonRows count={4} />
        </View>
      </View>
    );
  }

  if (previous.status === 'error') {
    return (
      <View testID={testID} style={styles.stack}>
        <View testID={`${testID}-error`} style={styles.errorRow}>
          <Text style={styles.muted}>Couldn’t load your previous exercises.</Text>
          <TextButton testID={`${testID}-retry`} label="Try Again" onPress={previous.retry} />
        </View>
      </View>
    );
  }

  if (plan.sections.length === 0) {
    return (
      <View testID={testID} style={styles.stack}>
        <Text testID={`${testID}-first`} style={styles.muted}>
          Finish a workout and what you did for each muscle group shows here, so you can pick up
          where you left off.
        </Text>
      </View>
    );
  }

  // The session card's figures: what's listed below it.
  const listed = plan.sections.map((section) => ({ section, rows: availableIn(section, library) }));
  const withExercises = listed.filter(({ rows }) => rows.length > 0);
  const exerciseCount = withExercises.reduce((sum, { rows }) => sum + rows.length, 0);
  const setCount = withExercises.reduce(
    (sum, { rows }) => sum + rows.reduce((n, { done }) => n + done.setCount, 0),
    0,
  );
  const lastDone = plan.sections
    .map((section) => section.lastTrainedAt)
    .filter((at): at is string => at !== null)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  const title =
    plan.mode === 'day'
      ? sessionName?.trim() || muscleGroupList(previous.dayGroups)
      : 'Recent Training';

  return (
    <View testID={testID} style={styles.stack}>
      <Card hero testID={`${testID}-session`}>
        <View style={styles.sessionTop}>
          <View style={styles.sessionWords}>
            <Text style={styles.kicker}>
              {plan.mode === 'day' ? `${whose} previous session` : `${whose} previous sessions`}
            </Text>
            <Text
              testID={`${testID}-title`}
              style={styles.sessionTitle}
              numberOfLines={2}
              accessibilityRole="header"
            >
              {title}
            </Text>
            {lastDone ? (
              <Text testID={`${testID}-date`} style={styles.date}>
                {longDate(lastDone)}
              </Text>
            ) : null}
          </View>
          {/* Their own sessions: their profile picture, or their initials without one. */}
          <View testID={`${testID}-avatar`} style={styles.avatar} pointerEvents="none">
            <Avatar
              uri={person ? person.avatarUrl : (profile?.avatarUrl ?? null)}
              initial={
                person ? person.firstName.charAt(0).toUpperCase() || null : profileInitials(profile)
              }
              size={AVATAR}
              iconSize={24}
              iconColor={colors.textSecondary}
              initialStyle={styles.initials}
              testID={`${testID}-avatar-content`}
            />
          </View>
        </View>
        <View style={styles.stats}>
          <Stat
            testID={`${testID}-stat-groups`}
            value={withExercises.length}
            label={withExercises.length === 1 ? 'Muscle Group' : 'Muscle Groups'}
            divider={false}
          />
          <Stat
            testID={`${testID}-stat-exercises`}
            value={exerciseCount}
            label={exerciseCount === 1 ? 'Exercise' : 'Exercises'}
            divider
          />
          <Stat testID={`${testID}-stat-sets`} value={setCount} label="Total Sets" divider />
        </View>
      </Card>

      <View testID={`${testID}-list`}>
        {shown.map((section) => {
          const label = MUSCLE_GROUP_LABELS[section.muscleGroup];
          const available = availableIn(section, library);
          const groupID = `${testID}-group-${section.muscleGroup}`;
          return (
            <View key={section.muscleGroup} testID={groupID} style={styles.group}>
              <View style={styles.groupHeading}>
                <Text style={styles.groupName} accessibilityRole="header">
                  {label}
                </Text>
                {section.lastTrainedAt ? (
                  <Text testID={`${groupID}-date`} style={styles.groupDate}>
                    Last trained {formatRecentDate(section.lastTrainedAt)}
                  </Text>
                ) : null}
              </View>
              {section.exercises.length === 0 ? (
                <Text testID={`${groupID}-empty`} style={styles.muted}>
                  No {label} exercises logged yet.
                </Text>
              ) : available.length === 0 ? (
                <Text testID={`${groupID}-gone`} style={styles.muted}>
                  Those exercises are no longer in your library.
                </Text>
              ) : (
                available.map(({ done, exercise }, index) => {
                  const added = alreadyAddedIds.has(exercise.id);
                  const setup =
                    machineLine(exercise, MUSCLE_GROUP_LABELS[exercise.muscleGroup]) ?? null;
                  const detail = performanceLine(done, weightUnit);
                  const name = added ? `${exercise.name} (added)` : exercise.name;
                  return (
                    <Pressable
                      key={exercise.id}
                      testID={`${groupID}-${exercise.id}`}
                      onPress={() => onSelect(exercise)}
                      disabled={added}
                      style={({ pressed }) => [
                        styles.row,
                        index > 0 && styles.rowDivider,
                        pressed && styles.rowPressed,
                        added && styles.rowAdded,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: added }}
                      accessibilityLabel={[
                        name,
                        setup,
                        detail,
                        `last done ${formatRecentDate(done.performedAt)}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    >
                      <ExercisePhoto
                        uri={exercise.photoUrl}
                        name={exercise.name}
                        size={48}
                        exerciseId={exercise.createdBy === null ? exercise.id : undefined}
                        slug={exercise.slug}
                      />
                      <View style={styles.rowWords}>
                        <Text style={styles.rowName} numberOfLines={2}>
                          {name}
                        </Text>
                        {setup ? (
                          <Text style={styles.rowSetup} numberOfLines={2}>
                            {setup}
                          </Text>
                        ) : null}
                        <Text style={styles.rowDetail}>{detail}</Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          );
        })}
        {plan.sections.length > plan.initialCount ? (
          <TextButton
            testID={`${testID}-more`}
            label={expanded ? 'Show Less' : `Show More (${hidden})`}
            accessibilityLabel={
              expanded ? 'Show fewer muscle groups' : `Show ${hidden} more muscle groups`
            }
            onPress={() => setExpanded((open) => !open)}
          />
        ) : null}
      </View>
    </View>
  );
}

/** The profile picture's size, top right of the session card. */
const AVATAR = 52;

/**
 * A person's initials: their first and last names' first letters ("Harbir Bains" -> "HB"), one
 * name's alone, or their username's first letter -- null with none of them (a person glyph shows).
 */
export function profileInitials(
  profile: {
    displayName?: string | null;
    lastName?: string | null;
    username?: string | null;
  } | null,
): string | null {
  const first = profile?.displayName?.trim() ?? '';
  const last = profile?.lastName?.trim() ?? '';
  const letters = [first, last]
    .filter(Boolean)
    .map((name) => name.charAt(0).toUpperCase())
    .join('');
  if (letters) return letters;
  const username = profile?.username?.trim();
  return username ? username.charAt(0).toUpperCase() : null;
}

const styles = StyleSheet.create({
  stack: {
    gap: widgetGap * 2,
  },
  sessionTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  sessionWords: {
    flex: 1,
    gap: 2,
  },
  // Their picture, top right, on a hairline ring.
  avatar: {
    width: AVATAR + 2,
    height: AVATAR + 2,
    borderRadius: (AVATAR + 2) / 2,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    ...typeScale.headline,
    color: colors.textSecondary,
  },
  kicker: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  sessionTitle: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  date: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // What's below, as Workout Detail's strip: mono figures on a hairline.
  stats: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  statDivider: {
    paddingLeft: spacing.md,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.hairline,
  },
  statValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  statLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  // A muscle group: a section on a hairline, its exercises under it.
  group: {
    paddingTop: spacing.md,
    marginBottom: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  groupHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  groupName: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flex: 1,
  },
  groupDate: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowAdded: {
    opacity: 0.5,
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowSetup: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  // "3 sets · Top set 80 kg × 8": how it went, its figures in mono.
  rowDetail: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  muted: {
    ...typeScale.footnote,
    color: colors.textMuted,
    paddingVertical: spacing.sm,
  },
  errorRow: {
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
});
