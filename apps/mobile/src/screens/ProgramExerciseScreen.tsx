import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { EmptyState } from '../design/EmptyState';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useExerciseGuide } from '../exercises/ExerciseGuideSheet';
import { ExerciseDemoGuide } from '../exercises/guide/ExerciseDemoGuide';
import { EXERCISE_DEMOS } from '../exercises/guide/exerciseDemos.generated';
import { Cues, Heading } from '../exercises/guide/GuidePanel';
import { BUILTIN_GUIDES } from '../exercises/illustrations/builtinGuides.generated';
import type { RootStackScreenProps } from '../navigation/types';
import { builtinIds } from '../programs/programActivation';
import { ExerciseThumb } from '../programs/ProgramParts';
import {
  exerciseInfo,
  prescription,
  programById,
  restLabel,
  variationById,
} from '../programs/programs';
import { slotOptions } from '../programs/programSwaps';
import type { ProgramExercise } from '../programs/programTypes';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'ProgramExercise'>;

/** The built-in's id, for someone signed in -- its guide as read, and its PRs and Logs. */
function useBuiltinId(slug: string, signedIn: boolean): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (!signedIn) return undefined;
    let cancelled = false;
    builtinIds([slug])
      .then((ids) => {
        if (!cancelled) setId(ids.get(slug) ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [slug, signedIn]);
  return id;
}

/**
 * A built-in exercise as a program shows it -- on the Exercise Guide, as every exercise is (Harbir's
 * call, 2026-12-05): its video (a blank stage until he sends it), its name and muscles; from a
 * program's day, **In This Program** -- the sets and reps planned, the rest and the program's note,
 * its Alternatives (each opening its own page) and the program's own tips -- then its Instructions,
 * Key Tips and Common Mistakes. It works before there's an account, from the app's own catalogue;
 * for someone signed in, its guide as read and PRs and Logs on its bar.
 */
export function ProgramExerciseScreen({ navigation, route }: Props) {
  const { slug, programId, variationId, dayIndex, exerciseIndex } = route.params;
  const { user } = useAuth();
  const info = exerciseInfo(slug);
  const bundled = BUILTIN_GUIDES[slug];
  const exerciseId = useBuiltinId(slug, !!user);
  // Read only once its id is known: the shared guide cache, so it's read once a session.
  const read = useExerciseGuide(exerciseId ?? '', exerciseId !== null);
  const program = programById(programId);
  const planned: ProgramExercise | undefined =
    program && dayIndex !== undefined && exerciseIndex !== undefined
      ? variationById(program, variationId).days[dayIndex]?.exercises[exerciseIndex]
      : undefined;
  // The place's other choices: with one swapped in, the program's first choice is among them.
  const alternatives = planned ? slotOptions(planned).filter((option) => option !== slug) : [];
  const programTips = planned?.tips ?? [];

  if (!info) {
    return (
      <Screen
        contentContainerStyle={splitStyles.page}
        header={<AppHeader title="Exercise" onBack={() => navigation.goBack()} />}
      >
        <EmptyState
          testID="program-exercise-missing"
          title="This exercise isn't here"
          description="It may have been taken out of the library."
        />
      </Screen>
    );
  }

  return (
    <View testID="program-exercise" style={styles.fill}>
      <ExerciseDemoGuide
        exerciseId={exerciseId ?? undefined}
        exerciseName={info.name}
        slug={slug}
        demo={EXERCISE_DEMOS[slug] ?? null}
        guide={read.guide}
        // Without a read guide (no account, or not read yet), the catalogue's own steps.
        guideError={null}
        onRetry={read.retry}
        fallbackSteps={bundled?.rows ?? []}
        onBack={() => navigation.goBack()}
        testID="program-exercise-guide"
      >
        {planned ? (
          <View testID="program-exercise-plan">
            <Heading title="In This Program" testID="program-exercise-plan-heading" />
            <View style={styles.block}>
              <PlanRow label="Planned" value={prescription(planned)} />
              {planned.restSeconds ? (
                <PlanRow label="Rest" value={restLabel(planned.restSeconds).replace('Rest ', '')} />
              ) : null}
              {planned.note ? <PlanRow label="Note" value={planned.note} /> : null}
            </View>
            {alternatives.length > 0 ? (
              <>
                <Heading title="Alternatives" testID="program-exercise-alternatives-heading" />
                <View style={styles.block}>
                  {alternatives.map((alternative, i) => {
                    const alt = exerciseInfo(alternative);
                    return (
                      <Pressable
                        key={alternative}
                        testID={`program-exercise-alternative-${alternative}`}
                        onPress={() => navigation.push('ProgramExercise', { slug: alternative })}
                        style={({ pressed }) => [
                          styles.alternative,
                          i > 0 && styles.divider,
                          pressed && styles.pressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={alt?.name ?? alternative}
                        accessibilityHint="Opens its page"
                      >
                        <ExerciseThumb slug={alternative} size={44} />
                        <View style={styles.alternativeBody}>
                          <Text style={styles.alternativeName} numberOfLines={2}>
                            {alt?.name ?? alternative}
                          </Text>
                          {alt ? (
                            <Text style={styles.alternativeLine}>
                              {alt.muscle} · {alt.equipment}
                            </Text>
                          ) : null}
                        </View>
                        <Feather name="chevron-right" size={18} color={colors.textMuted} />
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
            {programTips.length > 0 ? (
              <>
                <Heading title="From the Program" testID="program-exercise-program-tips-heading" />
                <Cues items={programTips} kind="do" testID="program-exercise-program-tips" />
              </>
            ) : null}
          </View>
        ) : null}
      </ExerciseDemoGuide>
    </View>
  );
}

function PlanRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.planRow} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.planLabel}>{label}</Text>
      <Text style={styles.planValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: colors.background,
  },
  block: {
    paddingHorizontal: spacing.xl,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  planLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
    width: 72,
  },
  planValue: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flex: 1,
  },
  alternative: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  pressed: {
    opacity: 0.7,
  },
  alternativeBody: {
    flex: 1,
    gap: 2,
  },
  alternativeName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  alternativeLine: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
});
