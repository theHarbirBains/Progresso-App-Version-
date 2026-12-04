import { Feather } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { BottomSheet } from '../design/BottomSheet';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { ExerciseThumb } from './ProgramParts';
import { exerciseInfo, prescription } from './programs';
import { pickedSlug, setSwap, slotOptions, useProgramSwaps } from './programSwaps';
import type { ProgramVariation, WorkoutProgram } from './programTypes';

/**
 * A program's pages' swapping, before it's used: the exercise picked for each place, and opening
 * an exercise's choices -- the sheet to put on the page with it.
 */
export function useProgramSwapper(
  program: WorkoutProgram,
  variation: ProgramVariation,
): {
  picked: (dayIndex: number, exerciseIndex: number) => string;
  openSwap: (dayIndex: number, exerciseIndex: number) => void;
  sheet: ReactNode;
} {
  const swaps = useProgramSwaps(program.id, variation.id);
  const [open, setOpen] = useState<{ day: number; exercise: number } | null>(null);
  const picked = (dayIndex: number, exerciseIndex: number) => {
    const exercise = variation.days[dayIndex]?.exercises[exerciseIndex];
    return exercise ? pickedSlug(exercise, swaps, dayIndex, exerciseIndex) : '';
  };
  const exercise = open ? variation.days[open.day]?.exercises[open.exercise] : undefined;
  const day = open ? variation.days[open.day] : undefined;
  const sheet = (
    <ProgramSwapSheet
      visible={Boolean(open && exercise)}
      onClose={() => setOpen(null)}
      options={exercise ? slotOptions(exercise) : []}
      current={open ? picked(open.day, open.exercise) : ''}
      aim={
        exercise ? [exercise.note, prescription(exercise)].filter(Boolean).join(' · ') : undefined
      }
      unavailable={
        day && open
          ? day.exercises.flatMap((_, i) => (i === open.exercise ? [] : [picked(open.day, i)]))
          : []
      }
      onPick={(slug) => {
        if (open) setSwap(program, variation, open.day, open.exercise, slug);
        setOpen(null);
      }}
    />
  );
  return {
    picked,
    openSwap: (dayIndex, exerciseIndex) => setOpen({ day: dayIndex, exercise: exerciseIndex }),
    sheet,
  };
}

/**
 * Swapping a program's exercise (Harbir's Men's Push / Pull / Legs, 2026-12-04): its choices in a
 * sheet -- the program's first choice, then its alternatives in order, each its picture, name and
 * what it is -- under what the exercise is there for ("Mid chest · 3 sets of 8–12"), so whichever
 * is picked keeps that aim. The one in use is ticked; one already elsewhere in the day can't be
 * picked twice. Picking closes the sheet.
 */
export function ProgramSwapSheet({
  visible,
  onClose,
  options,
  current,
  aim,
  unavailable = [],
  onPick,
  testID = 'program-swap',
}: {
  visible: boolean;
  onClose: () => void;
  /** The program's first choice, then its alternatives. */
  options: readonly string[];
  /** The one in use now. */
  current: string;
  /** What it's for, and what's planned ("Mid chest · 3 sets of 8–12"). */
  aim?: string;
  /** Choices already elsewhere in the day. */
  unavailable?: readonly string[];
  onPick: (slug: string) => void;
  testID?: string;
}) {
  const { accent } = useAppTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} testID={testID}>
      <Text style={styles.title} accessibilityRole="header">
        Swap Exercise
      </Text>
      {aim ? (
        <Text testID={`${testID}-aim`} style={styles.aim}>
          {aim}
        </Text>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {options.map((slug, i) => {
          const info = exerciseInfo(slug);
          const name = info?.name ?? slug;
          const inUse = slug === current;
          const taken = !inUse && unavailable.includes(slug);
          const notes = [
            i === 0 ? "The program's first choice" : null,
            taken ? 'Already in this day' : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <ListRow
              key={slug}
              testID={`${testID}-option-${slug}`}
              leading={<ExerciseThumb slug={slug} size={44} />}
              title={name}
              subtitle={info ? `${info.muscle} · ${info.equipment}` : undefined}
              detail={notes || undefined}
              divider={i > 0}
              chevron={false}
              disabled={taken}
              onPress={() => {
                if (!inUse) haptic('selection');
                onPick(slug);
              }}
              accessibilityLabel={`${name}${inUse ? ', in use' : ''}${taken ? ', already in this day' : ''}`}
              trailing={
                inUse ? (
                  <Feather
                    testID={`${testID}-in-use`}
                    name="check"
                    size={20}
                    color={accent.accent}
                  />
                ) : undefined
              }
            />
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  aim: {
    ...typeScale.callout,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
});
