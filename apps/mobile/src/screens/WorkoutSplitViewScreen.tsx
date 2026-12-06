import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { Text } from '../design/Text';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { Lights } from '../design/Lights';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { colors, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProfile } from '../profile/ProfileProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SPLIT_MUSCLE_GROUP_LABELS } from '../workouts/splitMuscleGroups';
import { computeNextWorkout } from '../workouts/nextWorkout';
import { fetchPlansForDays, type PlannedExercise } from '../workouts/splitPlanQueries';
import {
  deleteWorkoutSplit,
  duplicateWorkoutSplit,
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
  type WorkoutSplitDetail,
} from '../workouts/workoutSplitQueries';
import { workoutSplitStyles as styles } from './workoutSplitStyles';
import { Press } from '../design/Press';

type Props = RootStackScreenProps<'WorkoutSplitView'>;

/** "4 exercises · 14 sets", or that none are planned. */
function planSummary(plan: PlannedExercise[]): string {
  if (plan.length === 0) return 'No exercises planned';
  const sets = plan.reduce((sum, planned) => sum + planned.targetSets, 0);
  return `${plan.length} ${plan.length === 1 ? 'exercise' : 'exercises'} · ${sets} sets`;
}

// Read-only presentation of a split's days/muscle groups -- reached by
// tapping a split in WorkoutSplitsScreen. Deliberately not the same screen
// as WorkoutSplitFormScreen: that screen auto-saves every change
// immediately, so simply wanting to look at a split's structure shouldn't
// risk editing it. Editing is one explicit tap away via the header button.
//
// Layout: the days are plain blocks (name, then its muscle groups as one
// line of text, then its planned exercises -- "4 exercises · 14 sets" or "No
// exercises planned"), each opening its plan (SplitDayPlan). Muscle groups
// here are information, not controls, so they are not chips or badges. On
// the active split, the day Start Workout will suggest is marked "Next" --
// the day after the last one done, so a missed workout never moves it on.
// At its foot (since Workout Splits was simplified, 2026-12-04 -- the list
// only opens a split): Make Active (on any but the active one), Duplicate
// (opening the copy) and Delete Split, each asked first where it changes
// something.
export function WorkoutSplitViewScreen({ navigation, route }: Props) {
  const { splitId } = route.params;
  const { theme, themeLoading, activeWorkoutSplitId } = useProgressTheme();
  const { user } = useAuth();
  const userId = user?.id;
  const { updateProfile } = useProfile();
  const [busy, setBusy] = useState<'activate' | 'duplicate' | 'delete' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [detail, setDetail] = useState<WorkoutSplitDetail | null>(null);
  const [plans, setPlans] = useState<Map<string, PlannedExercise[]>>(new Map());
  const [nextDayId, setNextDayId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the very first load for this splitId should replace the whole
  // screen with a spinner -- every later call (the focus listener below) is
  // a background refresh, same pattern as DashboardScreen/ProfileScreen.
  const hasLoadedOnce = useRef(false);
  useEffect(() => {
    hasLoadedOnce.current = false;
  }, [splitId]);

  const load = useCallback(async () => {
    if (!hasLoadedOnce.current) setLoading(true);
    setError(null);
    try {
      const next = await fetchWorkoutSplitDetail(splitId);
      setDetail(next);
      // The plans and the next day are extras: a failure leaves the days as they are.
      const dayIds = next.days.map((day) => day.id);
      setPlans(await fetchPlansForDays(dayIds).catch(() => new Map()));
      if (userId && activeWorkoutSplitId === next.id) {
        const lastDayId = await fetchLastWorkoutSplitDayId(userId).catch(() => null);
        setNextDayId(computeNextWorkout(next, lastDayId)?.day.id ?? null);
      } else {
        setNextDayId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workout split');
    } finally {
      setLoading(false);
      hasLoadedOnce.current = true;
    }
  }, [splitId, userId, activeWorkoutSplitId]);

  // Loads each time the page comes into view -- including the first, so no separate mount load.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  const isActive = detail !== null && detail.id === activeWorkoutSplitId;

  async function act(kind: 'activate' | 'duplicate' | 'delete', run: () => Promise<void>) {
    setBusy(kind);
    setActionError(null);
    try {
      await run();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'That couldn’t be done just now.');
    } finally {
      setBusy(null);
    }
  }

  function confirmActivate(split: WorkoutSplitDetail) {
    Alert.alert('Make this your active workout split?', split.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Make Active',
        onPress: () =>
          void act('activate', async () => {
            await updateProfile({ activeWorkoutSplitId: split.id });
          }),
      },
    ]);
  }

  function duplicate(split: WorkoutSplitDetail) {
    if (!userId) return;
    void act('duplicate', async () => {
      const copy = await duplicateWorkoutSplit(userId, split.id);
      navigation.replace('WorkoutSplitView', { splitId: copy.id });
    });
  }

  function confirmDelete(split: WorkoutSplitDetail) {
    Alert.alert('Delete Workout Split', `Delete "${split.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void act('delete', async () => {
            await deleteWorkoutSplit(split.id);
            navigation.goBack();
          }),
      },
    ]);
  }

  if (loading || themeLoading) {
    return <LoadingState testID="workout-split-view-loading" />;
  }

  return (
    <Screen
      scrollTestID="workout-split-view-scroll"
      contentContainerStyle={styles.listContent}
      header={
        <AppHeader
          title={detail?.name ?? 'Workout Split'}
          leftAction={{
            icon: 'arrow-left',
            onPress: () => navigation.goBack(),
            accessibilityLabel: 'Back',
            testID: 'workout-split-view-back',
          }}
          rightAction={
            detail
              ? {
                  icon: 'edit-2',
                  onPress: () => navigation.navigate('WorkoutSplitForm', { splitId: detail.id }),
                  accessibilityLabel: 'Edit split',
                  testID: 'workout-split-view-edit',
                }
              : undefined
          }
        />
      }
    >
      {error ? (
        <Text testID="workout-split-view-error" style={styles.errorText}>
          {error}
        </Text>
      ) : null}

      {detail && detail.days.length === 0 ? (
        <EmptyState testID="workout-split-view-empty" title="This split has no days yet." />
      ) : null}

      {/* Each day a section on a hairline (Meet Day), never numbered: its name, "Up next" with its
          lights not yet lit on the day Start Workout will suggest, its muscles, then its plan. */}
      {detail?.days.map((day) => (
        <View key={day.id} testID={`workout-split-view-day-${day.id}`} style={local.day}>
          <View style={local.dayHead}>
            <Text style={local.dayName} numberOfLines={2}>
              {day.name}
            </Text>
            {day.id === nextDayId ? (
              <View testID={`workout-split-view-day-${day.id}-next`} style={local.next}>
                <Text style={local.nextText}>Up next</Text>
                <Lights done={false} accessibilityLabel="Not started" />
              </View>
            ) : null}
          </View>
          {day.muscleGroups.length > 0 ? (
            <View style={styles.muscleLine}>
              {day.muscleGroups.map((group, groupIndex) => (
                <Fragment key={group}>
                  {groupIndex > 0 ? <Text style={styles.muscleSeparator}>·</Text> : null}
                  <Text
                    testID={`workout-split-view-day-${day.id}-muscle-${group}`}
                    style={styles.muscleLabel}
                  >
                    {SPLIT_MUSCLE_GROUP_LABELS[group]}
                  </Text>
                </Fragment>
              ))}
            </View>
          ) : (
            <Text testID={`workout-split-view-day-${day.id}-no-groups`} style={styles.noGroups}>
              No muscle groups set
            </Text>
          )}
          <Press
            testID={`workout-split-view-day-${day.id}-plan`}
            style={styles.planLink}
            onPress={() =>
              navigation.navigate('SplitDayPlan', {
                dayId: day.id,
                dayName: day.name,
                muscleGroups: day.muscleGroups,
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Exercises for ${day.name}`}
          >
            <Text style={local.planText}>{planSummary(plans.get(day.id) ?? [])}</Text>
            <Text style={[styles.planAction, { color: theme.accent }]}>
              {(plans.get(day.id) ?? []).length === 0 ? 'Add Exercises' : 'Edit'}
            </Text>
          </Press>
        </View>
      ))}

      {detail ? (
        <View testID="workout-split-view-actions" style={local.actions}>
          {actionError ? (
            <Text testID="workout-split-view-action-error" style={styles.errorText}>
              {actionError}
            </Text>
          ) : null}
          {isActive ? (
            <Text
              testID="workout-split-view-active"
              style={[local.activeLine, { color: theme.accent }]}
            >
              Your active split
            </Text>
          ) : (
            <PrimaryButton
              testID="workout-split-view-activate"
              label="Make Active"
              loading={busy === 'activate'}
              disabled={busy !== null}
              onPress={() => confirmActivate(detail)}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          )}
          <SecondaryButton
            testID="workout-split-view-duplicate"
            label="Duplicate"
            icon="copy"
            loading={busy === 'duplicate'}
            disabled={busy !== null}
            onPress={() => duplicate(detail)}
          />
          <TextButton
            testID="workout-split-view-delete"
            label="Delete Split"
            destructive
            loading={busy === 'delete'}
            disabled={busy !== null}
            onPress={() => confirmDelete(detail)}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const local = StyleSheet.create({
  actions: {
    gap: spacing.sm,
    paddingTop: spacing.lg,
  },
  activeLine: {
    ...typeScale.footnote,
    textAlign: 'center',
  },
  day: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dayName: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  nextText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // "4 exercises · 14 sets", its figures in mono.
  planText: {
    ...typeScale.subhead,
    fontFamily: typeScale.figureS.fontFamily,
    color: colors.textSecondary,
  },
});
