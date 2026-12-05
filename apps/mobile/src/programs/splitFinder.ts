import { WORKOUT_SPLIT_PRESETS, type WorkoutSplitPreset } from '../workouts/workoutSplitPresets';
import { WORKOUT_PROGRAMS } from './programCatalog';
import type { WorkoutProgram } from './programTypes';
import { recommendPrograms, type ProgramPreferences, type Recommendation } from './recommendations';

// Find My Split (Harbir's call, 2026-12-04): a few questions, then the split to use. A written
// program that fits comes first -- on exactly their days a week (1-2 as 2, 7 as 6) -- then the
// ready-made split their days a week call for, so everyone gets an answer. The matches are his
// (2026-12-04): nothing here is made up about a split, only which one goes with which days.

/** One split Find My Split suggests: a written program on its variation, or a ready-made split. */
export type SplitSuggestion =
  | { kind: 'program'; recommendation: Recommendation }
  | { kind: 'preset'; preset: WorkoutSplitPreset; reason: string };

/**
 * His matches, days a week to the ready-made split first and the one that also fits: 1-2 days
 * Full Body (also Upper / Lower), 3 Push / Pull / Legs (also Full Body -- Full Body first for a
 * beginner), 4 Upper / Lower (also Full Body), 5 Push / Pull / Legs / Upper / Lower (also Bro
 * Split), 6-7 Push / Pull / Legs twice through (also the Arnold Split).
 */
export function readyMadeFor(
  daysPerWeek: number,
  beginner: boolean,
): { top: string; also: string } {
  if (daysPerWeek <= 2) return { top: 'full-body', also: 'upper-lower' };
  if (daysPerWeek === 3) {
    return beginner ? { top: 'full-body', also: 'ppl' } : { top: 'ppl', also: 'full-body' };
  }
  if (daysPerWeek === 4) return { top: 'upper-lower', also: 'full-body' };
  if (daysPerWeek === 5) return { top: 'ppl-upper-lower', also: 'bro-split' };
  return { top: 'ppl', also: 'arnold' };
}

/** The written program each ready-made split is, for his matches to order the written ones. */
const PRESET_PROGRAMS: Readonly<Record<string, string>> = {
  'full-body': 'full-body',
  'upper-lower': 'upper-lower',
  ppl: 'push-pull-legs',
  'ppl-upper-lower': 'push-pull-legs-upper-lower',
  'bro-split': 'bro-split',
  arnold: 'arnold-split',
};

/** The days a week a written program has to be on: theirs, 1-2 as 2 and 7 as 6. */
function programDays(daysPerWeek: number): number {
  return Math.min(6, Math.max(2, daysPerWeek));
}

/** "Fits your 4 days a week" -- 1-2 days a week is asked as 1. */
function daysReason(daysPerWeek: number): string {
  return daysPerWeek <= 2 ? 'Fits your 1-2 days a week' : `Fits your ${daysPerWeek} days a week`;
}

/**
 * What to suggest, best first: the written programs on exactly their days, then the two ready-made
 * splits for their days -- leaving out one named as a program suggested is (the program is the
 * same split with its exercises written). A program that puts some muscles first (Chest & Quad
 * Priority) is suggested only to someone who put one of them first -- never as everyone's split
 * for their days -- and only one with no such focus stands in for a ready-made split. Programs
 * that fit equally well follow his matches: the one his match names first (Full Body for 1-2 days),
 * then the one it also names. Nothing without their days a week.
 */
export function findSplits(
  prefs: ProgramPreferences,
  programs: readonly WorkoutProgram[] = WORKOUT_PROGRAMS,
  presets: readonly WorkoutSplitPreset[] = WORKOUT_SPLIT_PRESETS,
): SplitSuggestion[] {
  if (prefs.daysPerWeek === null) return [];
  const days = programDays(prefs.daysPerWeek);
  const match = readyMadeFor(prefs.daysPerWeek, prefs.level === 'beginner');
  const matchRank = (programId: string) =>
    programId === PRESET_PROGRAMS[match.top]
      ? 0
      : programId === PRESET_PROGRAMS[match.also]
        ? 1
        : 2;
  // How well it fits, without the nudge a program's default schedule gets: that picks among one
  // program's own variations, never one program over another.
  const fit = ({ score, variation }: Recommendation) => score - (variation.default ? 1 : 0);
  const written: SplitSuggestion[] = recommendPrograms(programs, prefs, programs.length)
    .filter(({ variation }) => variation.daysPerWeek === days)
    .filter(
      ({ variation }) =>
        variation.emphasis.length === 0 ||
        variation.emphasis.some((area) => prefs.priorities.includes(area)),
    )
    // The catalogue's order last, as recommendPrograms keeps it.
    .map((recommendation) => ({ recommendation, index: programs.indexOf(recommendation.program) }))
    .sort(
      (a, b) =>
        fit(b.recommendation) - fit(a.recommendation) ||
        matchRank(a.recommendation.program.id) - matchRank(b.recommendation.program.id) ||
        a.index - b.index,
    )
    .map(({ recommendation }) => ({ kind: 'program', recommendation }));

  const reason = daysReason(prefs.daysPerWeek);
  const programNames = new Set(
    written.flatMap((s) =>
      s.kind === 'program' && !s.recommendation.variation.focus
        ? [s.recommendation.program.name]
        : [],
    ),
  );
  const readyMade: SplitSuggestion[] = [match.top, match.also].flatMap((id) => {
    const preset = presets.find((p) => p.id === id);
    return preset && !programNames.has(preset.name)
      ? [{ kind: 'preset' as const, preset, reason }]
      : [];
  });
  return [...written, ...readyMade];
}
