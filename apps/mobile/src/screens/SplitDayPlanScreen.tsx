import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AttemptBox } from '../design/AttemptBox';
import { Card } from '../design/Card';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, minTouchTarget, radii, spacing, typeScale, widgetGap } from '../design/theme';
import { SPLITS_GUTTER } from './workoutSplitStyles';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { MUSCLE_GROUP_LABELS } from '../exercises/muscleGroups';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { withAlpha } from '../theme/accentColor';
import { DragGrip } from '../workouts/DragGrip';
import { DragRow } from '../workouts/DragRow';
import { ExercisePickerModal } from '../workouts/ExercisePickerModal';
import { SPLIT_MUSCLE_GROUP_LABELS } from '../workouts/splitMuscleGroups';
import {
  addPlannedExercise,
  fetchDayPlan,
  removePlannedExercise,
  reorderPlan,
  replacePlannedExercise,
  setPlannedSets,
  type PlannedExercise,
} from '../workouts/splitPlanQueries';
import { builtinIds } from '../programs/programActivation';
import { ProgramSwapSheet } from '../programs/ProgramSwapSheet';
import { programOptionsFor } from '../programs/programSwaps';
import { fetchExerciseSettings, saveExerciseSetting } from '../workouts/exerciseSettingsQueries';
import { useDragReorder } from '../workouts/useDragReorder';
import { usePreviousExercises } from '../workouts/usePreviousExercises';
import { ExerciseFormScreen } from './ExerciseFormScreen';
import { resolveClientExercise } from '../lib/api';

type Props = RootStackScreenProps<'SplitDayPlan'>;

const MAX_SETS = 20;
/** How many of a planned exercise's sets show as attempt boxes before "+N". */
const BOXES_SHOWN = 8;

/**
 * A split day's plan: the exercises to do that day, in order, each with how many sets. Starting
 * the day (Start Workout) runs it as a guided workout (workouts/guidedWorkout.ts), one exercise
 * at a time with its sets adding themselves; the workout can still be changed freely, and
 * changing the plan never changes a workout already done. Each change saves at once, like the
 * split editor. Exercises come from the same picker the live workout uses, custom ones included
 * -- with its Last Time tab: what they did last for each muscle group, the day's own first.
 *
 * Layout: a hero widget with the day (its muscle groups, and how many exercises and sets are
 * planned, or that planning them is optional), one widget per planned exercise -- its picture,
 * name and muscle group, move and remove as bare glyph buttons, and its sets as a stepper pill --
 * then Add Exercise and Done.
 *
 * An exercise a workout program offers alternatives for (Harbir's Men's Push / Pull / Legs) has a
 * Swap glyph too: the program's choices for its place (ProgramSwapSheet), one picked taking its
 * place with its sets -- and its own rep range, where it had one and the new one hasn't.
 */
export function SplitDayPlanScreen({ navigation, route }: Props) {
  const { dayId, dayName, muscleGroups = [], forClient } = route.params;
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const { theme, weightUnit } = useProgressTheme();
  // A trainer planning a client's day: what the client did last, and each exercise the client's
  // own (a trainer's own copied to them first, as a live session does).
  const previous = usePreviousExercises((forClient?.id ?? userId) || undefined, dayId);
  const [plan, setPlan] = useState<PlannedExercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [creatingCustom, setCreatingCustom] = useState(false);
  // The planned exercise whose program choices are open.
  const [swapping, setSwapping] = useState<PlannedExercise | null>(null);
  const swapChoices = programOptionsFor(swapping?.slug);

  const load = useCallback(async () => {
    try {
      setPlan(await fetchDayPlan(dayId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the plan');
      setPlan([]);
    }
  }, [dayId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>, failure: string) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : failure);
      void load();
    }
  }

  function handleAdd(exerciseId: string) {
    setPickerOpen(false);
    const position = (plan ?? []).reduce((max, p) => Math.max(max, p.position), -1) + 1;
    void run(async () => {
      const theirs =
        forClient && session?.access_token
          ? (await resolveClientExercise(session.access_token, forClient.id, exerciseId)).exerciseId
          : exerciseId;
      const added = await addPlannedExercise(dayId, theirs, position);
      setPlan((prev) => [...(prev ?? []), added]);
    }, 'Failed to add the exercise');
  }

  function handleSets(planned: PlannedExercise, delta: number) {
    const next = Math.min(MAX_SETS, Math.max(1, planned.targetSets + delta));
    if (next === planned.targetSets) return;
    setPlan((prev) =>
      (prev ?? []).map((p) => (p.id === planned.id ? { ...p, targetSets: next } : p)),
    );
    void run(() => setPlannedSets(planned.id, next), 'Failed to change the sets');
  }

  // A program's other choice in its place: its sets kept, and its own rep range carried over.
  function handleSwap(planned: PlannedExercise, slug: string) {
    setSwapping(null);
    if (slug === planned.slug) return;
    void run(async () => {
      const exerciseId = (await builtinIds([slug])).get(slug)!;
      const replaced = await replacePlannedExercise(planned.id, exerciseId);
      setPlan((prev) => (prev ?? []).map((p) => (p.id === planned.id ? replaced : p)));
      if (!forClient && userId) {
        const settings = await fetchExerciseSettings(userId);
        const range = settings.get(planned.exerciseId)?.range;
        if (range && !settings.get(exerciseId)?.range) {
          await saveExerciseSetting(userId, exerciseId, { range, incrementKg: null });
        }
      }
    }, 'Failed to swap the exercise');
  }

  function handleRemove(planned: PlannedExercise) {
    setPlan((prev) => (prev ?? []).filter((p) => p.id !== planned.id));
    void run(() => removePlannedExercise(planned.id), 'Failed to remove the exercise');
  }

  // Dragged into a new order (or moved by VoiceOver): shown at once, saved in one write.
  function handleReorder(orderedIds: string[]) {
    if (!plan) return;
    const byId = new Map(plan.map((planned) => [planned.id, planned]));
    const renumbered = orderedIds.flatMap((id, i) => {
      const planned = byId.get(id);
      return planned ? [{ ...planned, position: i }] : [];
    });
    setPlan(renumbered);
    void run(
      () => reorderPlan(renumbered.map((p) => ({ id: p.id, position: p.position }))),
      'Failed to reorder the plan',
    );
  }
  const handleReorderRef = useRef(handleReorder);
  handleReorderRef.current = handleReorder;
  // Drag to reorder (Gesture Handler and Reanimated, as the live workout's exercises): held by its
  // grip, every exercise shrinks to its row and the held one follows the finger.
  const drag = useDragReorder(
    useMemo(() => (plan ?? []).map((planned) => planned.id), [plan]),
    (ordered) => handleReorderRef.current(ordered),
  );

  if (creatingCustom) {
    return (
      <ExerciseFormScreen
        mode="create"
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onDone={() => {
          setCreatingCustom(false);
          setPickerOpen(true);
        }}
        onCancel={() => setCreatingCustom(false)}
      />
    );
  }

  if (plan === null) return <LoadingState testID="split-day-plan-loading" />;

  const sets = plan.reduce((sum, planned) => sum + planned.targetSets, 0);

  return (
    <>
      <Screen
        scrollTestID="split-day-plan"
        contentContainerStyle={styles.content}
        scrollEnabled={!drag.dragging}
        header={
          <AppHeader
            title={dayName}
            subtitle="Exercises & sets"
            onBack={() => navigation.goBack()}
            testID="split-day-plan-header"
          />
        }
      >
        {error ? (
          <Text testID="split-day-plan-error" style={styles.error}>
            {error}
          </Text>
        ) : null}

        {/* The day as an attempt card (Meet Day): its name, its muscles, then its totals. */}
        <Card hero testID="split-day-plan-summary">
          <Text style={styles.heroTitle}>{dayName}</Text>
          {muscleGroups.length > 0 ? (
            <Text style={styles.heroMuscles}>
              {muscleGroups.map((group) => SPLIT_MUSCLE_GROUP_LABELS[group]).join(' · ')}
            </Text>
          ) : null}
          <Text testID="split-day-plan-count" style={styles.heroCount}>
            {plan.length === 0
              ? 'Optional: plan the exercises you do on this day, and how many sets of each.'
              : `${plan.length} ${plan.length === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}`}
          </Text>
          <Text style={styles.heroLine}>
            Starting this day takes you through them one at a time, adding each set as you go.
          </Text>
        </Card>

        {plan.length === 0 ? (
          <View testID="split-day-plan-empty" style={styles.empty}>
            <Text style={styles.emptyTitle}>No exercises planned yet</Text>
            <Text style={styles.emptyLine}>
              Add the first below -- or go back, and choose them as you train.
            </Text>
          </View>
        ) : null}

        {plan.map((planned) => {
          const item = drag.item(planned.id);
          return (
            <DragRow key={planned.id} item={item}>
              {/* Each exercise a row on a hairline, as the live workout's sections. */}
              <View
                testID={`split-day-plan-item-${planned.id}`}
                style={[
                  styles.item,
                  item.dragged ? [styles.itemDragged, { borderColor: theme.accent }] : null,
                ]}
              >
                <View style={styles.row}>
                  <ExercisePhoto
                    name={planned.exerciseName}
                    exerciseId={planned.exerciseId}
                    size={44}
                  />
                  <View style={styles.flex}>
                    <Text style={styles.name}>{planned.exerciseName}</Text>
                    <Text style={styles.meta}>
                      {MUSCLE_GROUP_LABELS[planned.muscleGroup]}
                      {item.compact
                        ? ` · ${planned.targetSets} ${planned.targetSets === 1 ? 'set' : 'sets'}`
                        : ''}
                    </Text>
                  </View>
                  {item.compact || forClient || !programOptionsFor(planned.slug) ? null : (
                    <TouchableOpacity
                      testID={`split-day-plan-swap-${planned.id}`}
                      style={styles.iconButton}
                      onPress={() => setSwapping(planned)}
                      accessibilityRole="button"
                      accessibilityLabel={`Swap ${planned.exerciseName} for another`}
                    >
                      <Feather name="repeat" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  )}
                  {item.compact ? null : (
                    <TouchableOpacity
                      testID={`split-day-plan-remove-${planned.id}`}
                      style={styles.iconButton}
                      onPress={() => handleRemove(planned)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${planned.exerciseName} from this day`}
                    >
                      <Feather name="trash-2" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  )}
                  <DragGrip
                    handle={item}
                    label={planned.exerciseName}
                    accentColor={theme.accent}
                    style={styles.iconButton}
                    testID={`split-day-plan-grip-${planned.id}`}
                  />
                </View>
                {item.compact ? null : (
                  <View style={styles.stepperRow}>
                    {/* Its sets as attempt boxes, waiting to be done. */}
                    <View testID={`split-day-plan-boxes-${planned.id}`} style={styles.boxes}>
                      {Array.from({ length: Math.min(planned.targetSets, BOXES_SHOWN) }, (_, k) => (
                        <AttemptBox key={k} />
                      ))}
                      {planned.targetSets > BOXES_SHOWN ? (
                        <Text style={styles.meta}>+{planned.targetSets - BOXES_SHOWN}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.stepper, { borderColor: withAlpha(theme.accent, 0.35) }]}>
                      <TouchableOpacity
                        testID={`split-day-plan-fewer-${planned.id}`}
                        style={styles.iconButton}
                        onPress={() => handleSets(planned, -1)}
                        disabled={planned.targetSets <= 1}
                        accessibilityRole="button"
                        accessibilityLabel={`One set fewer of ${planned.exerciseName}`}
                      >
                        <Feather
                          name="minus"
                          size={18}
                          color={planned.targetSets <= 1 ? colors.textMuted : theme.accent}
                        />
                      </TouchableOpacity>
                      <Text testID={`split-day-plan-sets-${planned.id}`} style={styles.sets}>
                        {planned.targetSets}
                      </Text>
                      <TouchableOpacity
                        testID={`split-day-plan-more-${planned.id}`}
                        style={styles.iconButton}
                        onPress={() => handleSets(planned, 1)}
                        disabled={planned.targetSets >= MAX_SETS}
                        accessibilityRole="button"
                        accessibilityLabel={`One more set of ${planned.exerciseName}`}
                      >
                        <Feather
                          name="plus"
                          size={18}
                          color={planned.targetSets >= MAX_SETS ? colors.textMuted : theme.accent}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            </DragRow>
          );
        })}

        <SecondaryButton
          testID="split-day-plan-add"
          label={plan.length === 0 ? 'Add an Exercise' : 'Add Another Exercise'}
          icon="plus"
          onPress={() => setPickerOpen(true)}
        />
        <PrimaryButton
          testID="split-day-plan-done"
          label="Done"
          onPress={() => navigation.goBack()}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
        />
      </Screen>

      <ProgramSwapSheet
        testID="split-day-plan-swap-sheet"
        visible={Boolean(swapping && swapChoices)}
        onClose={() => setSwapping(null)}
        options={swapChoices?.options ?? []}
        current={swapping?.slug ?? ''}
        aim={swapChoices?.note}
        unavailable={plan.flatMap((p) => (p.id !== swapping?.id && p.slug ? [p.slug] : []))}
        onPick={(slug) => swapping && handleSwap(swapping, slug)}
      />
      <ExercisePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(exercise) => handleAdd(exercise.id)}
        userId={userId}
        alreadyAddedIds={plan.map((p) => p.exerciseId)}
        onCreateCustom={() => {
          setPickerOpen(false);
          setCreatingCustom(true);
        }}
        previous={{
          state: previous,
          addedGroups: plan.map((p) => p.muscleGroup),
          weightUnit,
          sessionName: dayName,
        }}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: widgetGap,
    paddingHorizontal: SPLITS_GUTTER,
  },
  heroTitle: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  heroMuscles: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: 2,
  },
  heroCount: {
    ...typeScale.figureM,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  heroLine: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.xs,
  },
  emptyTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  emptyLine: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // A planned exercise: a row on a hairline (the live workout's section), lifted while dragged.
  item: {
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
    backgroundColor: colors.background,
  },
  itemDragged: {
    borderWidth: 1.5,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  boxes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  name: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  meta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  iconButton: {
    minWidth: minTouchTarget,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  sets: {
    ...typeScale.statSmall,
    color: colors.textPrimary,
    minWidth: 28,
    textAlign: 'center',
  },
  error: {
    ...typeScale.callout,
    color: colors.destructive,
  },
});
