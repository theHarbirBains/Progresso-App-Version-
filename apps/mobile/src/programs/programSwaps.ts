import { WORKOUT_PROGRAMS } from './programCatalog';
import type { ProgramExercise, WorkoutProgram } from './programTypes';

// A program's exercise and its alternatives (Harbir's Men's Push / Pull / Legs, 2026-12-04). Its
// pages name each exercise's alternatives, never a Swap (his call, 2026-12-04), so Use Program
// builds the split as written. Each exercise's alternatives are the program's own, written for the
// same aim; once used, the split is the person's own, and its day plan offers the same
// alternatives in place of an exercise (programOptionsFor).

/** An exercise's choices: itself first, then its alternatives in the program's order. */
export function slotOptions(exercise: ProgramExercise): string[] {
  return [exercise.slug, ...(exercise.alternatives ?? [])];
}

/**
 * The program's choices for an exercise already in someone's split -- itself and the others
 * written for the same place, and what that place is for ("Mid chest") -- where a ready program
 * has it as a first choice or an alternative; null where none does. Each choice once, in the
 * program's order.
 */
export function programOptionsFor(
  slug: string | null | undefined,
  programs: readonly WorkoutProgram[] = WORKOUT_PROGRAMS,
): { options: string[]; note?: string } | null {
  if (!slug) return null;
  const options: string[] = [];
  let note: string | undefined;
  for (const program of programs) {
    for (const variation of program.variations) {
      for (const day of variation.days) {
        for (const exercise of day.exercises) {
          const choices = slotOptions(exercise);
          if (!choices.includes(slug)) continue;
          note ??= exercise.note;
          for (const choice of choices) if (!options.includes(choice)) options.push(choice);
        }
      }
    }
  }
  return options.length > 1 ? { options, ...(note ? { note } : {}) } : null;
}
