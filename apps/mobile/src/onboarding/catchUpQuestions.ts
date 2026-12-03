import type {
  AverageWorkoutLength,
  ProfileResponse,
  TrainingComfort,
  UpdateProfileInput,
} from '../lib/api';
import { defaultRepRange } from '../workouts/progression';

/**
 * Onboarding questions asked of an account made before they were in onboarding (Harbir's call,
 * 2026-12-03): once, before the app, each skippable -- the training basics (his pick). A question
 * is asked only where the profile has no answer to it and it hasn't been asked before (answered or
 * skipped: `users.questions_asked`, 20261227100000_questions_asked.sql). A question added to
 * onboarding later that every account should have goes here too, with how its answer is told.
 */
export type CatchUpQuestion = 'trainingComfort' | 'workoutFrequency' | 'averageWorkoutLength';

const QUESTIONS: { key: CatchUpQuestion; answered: (profile: ProfileResponse) => boolean }[] = [
  { key: 'trainingComfort', answered: (profile) => profile.trainingComfort != null },
  { key: 'workoutFrequency', answered: (profile) => profile.workoutFrequencyDays != null },
  { key: 'averageWorkoutLength', answered: (profile) => profile.averageWorkoutLength != null },
];

/** Each question's words -- onboarding's own, asked the same way in both. */
export const QUESTION_TEXT: Record<CatchUpQuestion, { title: string; line: string }> = {
  trainingComfort: {
    title: 'How confident are you in planning and progressing your workouts?',
    line: 'Choose what fits best. It sets the rep range Progresso coaches you in -- and when it says to go up in weight.',
  },
  workoutFrequency: {
    title: 'How often do you usually want to train?',
    line: "Days a week. It's your weekly goal, which Progress keeps count of.",
  },
  averageWorkoutLength: {
    title: "What's your average workout length?",
    line: 'So the programs Progresso suggests fit your time.',
  },
};

/** The questions to ask this person, in onboarding's order: none until they've finished it. */
export function questionsToCatchUp(profile: ProfileResponse | null): CatchUpQuestion[] {
  if (!profile?.onboardingCompletedAt) return [];
  // Before the account's list could be read, nothing is asked (never twice by mistake).
  if (!profile.questionsAsked) return [];
  const asked = new Set(profile.questionsAsked);
  return QUESTIONS.filter(({ key, answered }) => !asked.has(key) && !answered(profile)).map(
    ({ key }) => key,
  );
}

export interface CatchUpAnswers {
  trainingComfort?: TrainingComfort;
  workoutFrequencyDays?: number;
  averageWorkoutLength?: AverageWorkoutLength;
}

/**
 * What the answers save. Confidence sets the starting rep range, as in onboarding -- but only over
 * the range every account starts with (8-12): one they've set themselves is theirs.
 */
export function catchUpProfileInput(
  profile: ProfileResponse,
  answers: CatchUpAnswers,
): UpdateProfileInput {
  const input: UpdateProfileInput = { ...answers };
  if (answers.trainingComfort) {
    const untouched = profile.repRangeMin === 8 && profile.repRangeMax === 12;
    if (untouched) {
      const range = defaultRepRange(answers.trainingComfort);
      input.repRangeMin = range.min;
      input.repRangeMax = range.max;
    }
  }
  return input;
}
