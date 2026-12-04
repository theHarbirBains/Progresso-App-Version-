import { GRIP_KIND_LABELS, gripKindOf, type GripKind } from './gripAndHandle';
import type { MuscleGroup } from './muscleGroups';

/**
 * Two things that change a movement, kept apart: how it's held -- the grip (`exercises.grip`), or
 * on a leg machine where the feet go -- and what's held: the bar or handle clipped on (the
 * attachment, `exercises.attachment`). A rope held neutral and a straight bar held overhand are
 * different exercises, and so are a wide and a close grip on the same bar. Both are plain text, so
 * anything can be typed; these are only the common ones to tap.
 */
export interface ChoiceField {
  label: string;
  placeholder: string;
  /** What it is and why it matters, in a sentence or two. */
  helper: string;
  /** What the less obvious choices mean, when there's anything to say. */
  glossary: string | null;
  choices: string[];
}

const LEG_MUSCLES: ReadonlySet<MuscleGroup> = new Set([
  'quadriceps',
  'hamstrings',
  'glutes',
  'adductors',
  'calves',
]);

/**
 * How the hands hold it, beyond which way the palms face (asked on its own -- PALMS_QUESTION):
 * how far apart, or anything else.
 */
const HANDS: ChoiceField = {
  label: 'Grip Width',
  placeholder: 'e.g. Wide grip',
  helper:
    'How far apart your hands are, or anything else about how you hold it. A wide grip on a row works your upper back more; a close one, your lats.',
  glossary: 'Mixed: one palm facing you, one away.',
  choices: ['Wide grip', 'Close grip', 'Mixed grip'],
};

/**
 * Create Exercise's grip question (Harbir's call, 2026-12-04): which way the palms face --
 * neutral, pronated or supinated -- asked for every exercise held in the hands.
 */
export const PALMS_QUESTION = {
  label: 'Grip',
  helper: 'Which way your palms face as you hold it.',
  glossary:
    'Neutral: palms face each other. Pronated: palms down, or facing away from you. Supinated: palms up, or facing you.',
} as const;

/** The most a grip's width can be, leaving room for the palms in front of it ("Supinated, "). */
export const GRIP_WIDTH_MAX_LENGTH = 60 - 'Supinated, '.length;

// The words a recorded grip says the palms with -- the built-ins' and the old choices'.
const PALM_WORDS = /\b(neutral|pronated|supinated|overhand|underhand)\b/gi;

/**
 * A recorded grip as which way the palms face and the rest of it: "Wide overhand" is pronated and
 * "Wide", "Neutral grip" neutral and nothing more, "Close grip" no palms and "Close grip".
 */
export function splitGrip(grip: string | null | undefined): {
  palms: GripKind | null;
  rest: string;
} {
  const text = grip?.trim() ?? '';
  const palms = gripKindOf(text);
  if (palms === null) return { palms: null, rest: text };
  const rest = text
    .replace(PALM_WORDS, ' ')
    .replace(/[\s,]+/g, ' ')
    .trim();
  // "Neutral grip" leaves only "grip": nothing more was said.
  return { palms, rest: rest.toLowerCase() === 'grip' ? '' : rest };
}

/** The palms and the rest as one grip to record: "Pronated, wide grip", "Neutral", "Close grip". */
export function joinGrip(palms: GripKind | null, rest: string): string {
  const more = rest.trim();
  if (palms === null) return more;
  const said = GRIP_KIND_LABELS[palms];
  return more ? `${said}, ${more.charAt(0).toLowerCase()}${more.slice(1)}` : said;
}

const FEET: ChoiceField = {
  label: 'Foot Position',
  placeholder: 'e.g. Feet high',
  helper:
    'Where your feet go. On a leg press, feet high works your glutes and hamstrings more; feet low, your quads.',
  glossary: null,
  choices: ['Feet high', 'Feet low', 'Feet wide', 'Feet close', 'Toes out', 'Toes in'],
};

/** What's held: the bar or handle on a cable, or a machine's own. */
export const ATTACHMENT_FIELD: ChoiceField = {
  label: 'Attachment / Handle',
  placeholder: 'e.g. Rope',
  helper: 'What you hold -- the bar or handle clipped on. Your grip is how you hold it.',
  glossary: null,
  choices: ['Straight bar', 'EZ bar', 'Rope', 'D-handle', 'V-handle', 'Lat pulldown bar'],
};

/** The grip field for an exercise of this muscle group: foot position for legs, hands otherwise. */
export function gripFieldFor(muscleGroup: MuscleGroup | null): ChoiceField {
  return muscleGroup !== null && LEG_MUSCLES.has(muscleGroup) ? FEET : HANDS;
}

/** Whether an exercise of this muscle group is held in the hands, so its palms are asked. */
export function asksPalms(muscleGroup: MuscleGroup | null): boolean {
  return gripFieldFor(muscleGroup) === HANDS;
}

/** The choice the typed text is, if it's one of them (case and spaces aside); '' otherwise. */
export function chosenChoice(field: ChoiceField, text: string): string {
  const wanted = text.trim().toLowerCase();
  return field.choices.find((choice) => choice.toLowerCase() === wanted) ?? '';
}
