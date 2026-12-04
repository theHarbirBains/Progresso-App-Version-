import { useSyncExternalStore } from 'react';
import { WORKOUT_PROGRAMS } from './programCatalog';
import type { ProgramExercise, ProgramVariation, WorkoutProgram } from './programTypes';

// Swapping a program's exercise for one of its alternatives (Harbir's Men's Push / Pull / Legs,
// 2026-12-04). Before a program is used, each exercise shows its first choice; one swapped on the
// program's pages is remembered here, per program and variation, for the session -- before
// there's an account too (onboarding) -- and Use Program builds the split from what's picked.
// Each exercise's alternatives are the program's own, written for the same aim, so a swap keeps
// what the exercise is there for. Once used, the split is the person's own; its day plan offers
// the same alternatives in place of an exercise (programOptionsFor).

/** What's swapped in one variation: "day.exercise" (indexes) to the alternative's slug. */
export type ProgramSwaps = Readonly<Record<string, string>>;

const NONE: ProgramSwaps = Object.freeze({});
const swapped = new Map<string, ProgramSwaps>();
const listeners = new Set<() => void>();

const variationKey = (programId: string, variationId: string) => `${programId}/${variationId}`;

/** An exercise's place in a variation: its day's index and its own. */
export function slotKey(dayIndex: number, exerciseIndex: number): string {
  return `${dayIndex}.${exerciseIndex}`;
}

/** An exercise's choices: itself first, then its alternatives in the program's order. */
export function slotOptions(exercise: ProgramExercise): string[] {
  return [exercise.slug, ...(exercise.alternatives ?? [])];
}

/** What's swapped in a variation so far (nothing, until something is). */
export function swapsFor(programId: string, variationId: string): ProgramSwaps {
  return swapped.get(variationKey(programId, variationId)) ?? NONE;
}

/**
 * Picks one of an exercise's choices. Its first choice -- or anything not among its choices --
 * puts it back as written.
 */
export function setSwap(
  program: WorkoutProgram,
  variation: ProgramVariation,
  dayIndex: number,
  exerciseIndex: number,
  slug: string,
): void {
  const exercise = variation.days[dayIndex]?.exercises[exerciseIndex];
  if (!exercise) return;
  const key = variationKey(program.id, variation.id);
  const next: Record<string, string> = { ...swapsFor(program.id, variation.id) };
  const slot = slotKey(dayIndex, exerciseIndex);
  if (slug !== exercise.slug && (exercise.alternatives ?? []).includes(slug)) next[slot] = slug;
  else delete next[slot];
  if (Object.keys(next).length === 0) swapped.delete(key);
  else swapped.set(key, Object.freeze(next));
  listeners.forEach((listener) => listener());
}

/** Forgets every swap (tests; and a variation's, once it's been used). */
export function forgetSwaps(programId?: string, variationId?: string): void {
  if (programId && variationId) swapped.delete(variationKey(programId, variationId));
  else swapped.clear();
  listeners.forEach((listener) => listener());
}

/** What's swapped in a variation, kept up to date. */
export function useProgramSwaps(programId: string, variationId: string): ProgramSwaps {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => swapsFor(programId, variationId),
  );
}

/** The exercise picked for a place: the one swapped in, else the program's first choice. */
export function pickedSlug(
  exercise: ProgramExercise,
  swaps: ProgramSwaps,
  dayIndex: number,
  exerciseIndex: number,
): string {
  const swappedIn = swaps[slotKey(dayIndex, exerciseIndex)];
  return swappedIn && (exercise.alternatives ?? []).includes(swappedIn) ? swappedIn : exercise.slug;
}

/** Whether two sets of swaps pick the same exercises. */
export function sameSwaps(a: ProgramSwaps | undefined, b: ProgramSwaps | undefined): boolean {
  const left = a ?? NONE;
  const right = b ?? NONE;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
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
