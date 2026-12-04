// The share card's display-only wording: an exercise's everyday name, and a title for a workout
// without a name of its own. Pure. Nothing here ever changes a stored name.

/** A closing parenthetical: "(Pronated Grip)", "(Double Stack)". */
const TRAILING_PARENTHETICAL = /\s*\(([^()]*)\)\s*$/;
/** Where a name's variation starts: "Lat Pulldown — Wide-Grip Straight Bar". */
const VARIATION = /\s+(?:—|–|--)\s+/;

const key = (name: string) => name.trim().toLowerCase();

/** The name without its closing parentheticals. */
function withoutParenthetical(name: string): string {
  let shorter = name.trim();
  while (TRAILING_PARENTHETICAL.test(shorter)) {
    shorter = shorter.replace(TRAILING_PARENTHETICAL, '').trim();
  }
  return shorter || name.trim();
}

/**
 * An exercise's everyday name, for the card (Harbir's call, 2026-12-03: "people don't need to
 * know specifics"): the name before its variation, without a closing parenthetical --
 * "Lat Pulldown — Wide-Grip Straight Bar" is Lat Pulldown, "T-Bar Row — Upper Handles (Pronated
 * Grip)" is T-Bar Row, "Machine Shoulder Press (Double Stack)" is Machine Shoulder Press.
 */
export function everydayExerciseName(name: string): string {
  return withoutParenthetical(name.split(VARIATION)[0] ?? name);
}

/**
 * Each exercise's name as the card shows it, in the same order: its everyday name -- unless two on
 * the card would then read the same, when those keep what tells them apart (the variation, then
 * the parenthetical too), so one workout's two pulldowns never look like one done twice.
 */
export function shareDisplayNames(names: readonly string[]): string[] {
  const steps = names.map((name) => [
    everydayExerciseName(name),
    withoutParenthetical(name),
    name.trim(),
  ]);
  const shown = steps.map((options) => options[0]!);
  for (let step = 1; step < 3; step += 1) {
    const counts = new Map<string, number>();
    for (const name of shown) counts.set(key(name), (counts.get(key(name)) ?? 0) + 1);
    shown.forEach((name, index) => {
      if ((counts.get(key(name)) ?? 0) > 1) shown[index] = steps[index]![step]!;
    });
  }
  return shown;
}

/** Workout names that say nothing about the workout: the card says what was trained instead. */
const GENERIC_NAME =
  /^(workout|my workout|quick workout|new workout|custom workout|untitled( workout)?)$/i;

/**
 * The card's title: the workout's own name, or -- with none, or a generic one -- what it trained
 * ("Shoulders & Arms", "Chest, Back & Biceps"), "Cardio" for cardio alone, else "Workout".
 */
export function shareTitle(name: string, muscles: readonly string[], hasCardio: boolean): string {
  const own = name.trim();
  if (own && !GENERIC_NAME.test(own)) return own;
  if (muscles.length === 1) return muscles[0];
  if (muscles.length > 1)
    return `${muscles.slice(0, -1).join(', ')} & ${muscles[muscles.length - 1]}`;
  return hasCardio ? 'Cardio' : own || 'Workout';
}
