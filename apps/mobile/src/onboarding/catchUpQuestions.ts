import type { DeviceSetup } from '../health/preview/healthCatalog';
import type {
  ActivityLevel,
  AverageWorkoutLength,
  FitnessGoal,
  Gender,
  HeightUnit,
  ProfileResponse,
  ReferralSource,
  TrainingComfort,
  UpdateProfileInput,
} from '../lib/api';
import { includesNutrition } from '../membership/membershipTiers';
import { MAX_PRIORITIES } from '../programs/programs';
import type { EquipmentAccess, PriorityArea } from '../programs/programTypes';
import { defaultRepRange } from '../workouts/progression';
import { MAX_FITNESS_GOALS, MIN_SIGNUP_AGE } from './onboardingOptions';

/**
 * Onboarding's questions asked again once the account exists (Harbir's calls: 2026-12-03, the
 * training basics an older account never had; 2026-12-05, "any onboarding questions not answered
 * should be asked ... even after they've created an account" -- every question with an answer to
 * keep). Before the app, each skippable, a question is asked where the account has no answer to it
 * and it hasn't been asked here before (answered or skipped: `users.questions_asked`,
 * 20261227100000_questions_asked.sql) -- so one skipped in onboarding is asked once more, the next
 * time the app opens (never in the launch the account was made), and skipped again, never.
 * Not asked here: the split, the daily targets, the trainer's code (each has its own place and
 * reminder) and iPhone's own asks (notifications, location, Apple Health's steps).
 */
export type CatchUpQuestion =
  | 'fitnessGoal'
  | 'trainingComfort'
  | 'workoutFrequency'
  | 'averageWorkoutLength'
  | 'trainingPriorities'
  | 'equipmentAccess'
  | 'country'
  | 'gender'
  | 'birthday'
  | 'weight'
  | 'height'
  | 'activityLevel'
  | 'emailPreference'
  | 'healthDevices'
  | 'referralSource';

/**
 * What they use, for Health (`health_profiles`, never on the profile): `unanswered` only where it's
 * asked here -- Health on, Apple Health on this phone -- and it's been read with nothing set up.
 * Anything not known never asks.
 */
export type HealthAnswer = 'answered' | 'unanswered' | 'unknown';

export interface CatchUpContext {
  health: HealthAnswer;
}

const hasNutrition = (profile: ProfileResponse) => includesNutrition(profile.membershipTier);

/** Each question in onboarding's order, whether it's asked of this account, and if it's answered. */
const QUESTIONS: {
  key: CatchUpQuestion;
  answered: (profile: ProfileResponse, context: CatchUpContext) => boolean;
  /** Only where onboarding would ask it: weight, height and how active only with Nutrition. */
  applies?: (profile: ProfileResponse) => boolean;
}[] = [
  {
    key: 'fitnessGoal',
    answered: (profile) => (profile.fitnessGoals?.length ?? 0) > 0 || profile.fitnessGoal != null,
  },
  { key: 'trainingComfort', answered: (profile) => profile.trainingComfort != null },
  { key: 'workoutFrequency', answered: (profile) => profile.workoutFrequencyDays != null },
  { key: 'averageWorkoutLength', answered: (profile) => profile.averageWorkoutLength != null },
  {
    key: 'trainingPriorities',
    answered: (profile) => (profile.trainingPriorities?.length ?? 0) > 0,
  },
  { key: 'equipmentAccess', answered: (profile) => profile.equipmentAccess != null },
  { key: 'country', answered: (profile) => !!profile.country },
  // Any answer saved before keeps it -- the older list's too.
  { key: 'gender', answered: (profile) => profile.gender != null },
  { key: 'birthday', answered: (profile) => profile.birthday != null },
  { key: 'weight', answered: (profile) => profile.weightValue != null, applies: hasNutrition },
  { key: 'height', answered: (profile) => profile.heightValue != null, applies: hasNutrition },
  {
    key: 'activityLevel',
    answered: (profile) => profile.activityLevel != null,
    applies: hasNutrition,
  },
  { key: 'emailPreference', answered: (profile) => profile.emailOptIn != null },
  { key: 'healthDevices', answered: (_, context) => context.health !== 'unanswered' },
  { key: 'referralSource', answered: (profile) => profile.referralSource != null },
];

export interface QuestionText {
  title: string;
  line: string;
}

/** Each question's words -- onboarding's own (OnboardingScreen reads them here), asked the same way in both. */
export function questionText(question: CatchUpQuestion, nutrition: boolean): QuestionText {
  switch (question) {
    case 'fitnessGoal':
      return {
        title: 'What are your fitness goals?',
        line: `Pick up to ${MAX_FITNESS_GOALS} -- they shape what Progresso suggests.`,
      };
    case 'trainingComfort':
      return {
        title: 'How confident are you in planning and progressing your workouts?',
        line: 'Choose what fits best. It sets the rep range Progresso coaches you in -- and when it says to go up in weight.',
      };
    case 'workoutFrequency':
      return {
        title: 'How often do you usually want to train?',
        line: "Days a week. It's your weekly goal, which Progress keeps count of.",
      };
    case 'averageWorkoutLength':
      return {
        title: "What's your average workout length?",
        line: 'So the programs Progresso suggests fit your time.',
      };
    case 'trainingPriorities':
      return {
        title: 'What would you like to prioritize in the gym?',
        line: `Pick up to ${MAX_PRIORITIES}. These get extra attention in the programs we suggest -- you'll still train everything.`,
      };
    case 'equipmentAccess':
      return {
        title: 'Where do you train?',
        line: 'So the programs we suggest fit what you have.',
      };
    case 'country':
      return {
        title: 'Where are you from?',
        line: 'It reads your phone number the right way, and finds your friends in your contacts.',
      };
    case 'gender':
      return {
        title: 'What is your sex?',
        line: nutrition
          ? "It's used for your calorie and nutrient targets, and the body on your muscle map."
          : 'It sets the body shown on your muscle map.',
      };
    case 'birthday':
      return {
        title: "When's your birthday?",
        line: nutrition
          ? 'Used for your calorie and nutrient targets.'
          : `Progresso is for people ${MIN_SIGNUP_AGE} and up.`,
      };
    case 'weight':
      return { title: "What's your weight?", line: 'Used for your protein and calorie targets.' };
    case 'height':
      return {
        title: "What's your height?",
        line: 'Used with your weight for your calorie targets.',
      };
    case 'activityLevel':
      return {
        title: 'How active are you?',
        line: 'On a typical day, counting your workouts. It sets your daily calories.',
      };
    case 'emailPreference':
      return {
        title: 'Would you like to receive emails from Progresso?',
        line: "If you'd like to hear from us by email. You can change this any time in Settings.",
      };
    case 'healthDevices':
      return {
        title: 'Do you use a fitness tracker?',
        line: 'Pick everything you have, so Health shows only what your devices measure.',
      };
    case 'referralSource':
      return {
        title: 'Where did you hear about us?',
        line: 'Just so we know -- it helps more people find Progresso.',
      };
  }
}

/** The questions to ask this person, in onboarding's order: none until they've finished it. */
export function questionsToCatchUp(
  profile: ProfileResponse | null,
  context: CatchUpContext = { health: 'unknown' },
): CatchUpQuestion[] {
  if (!profile?.onboardingCompletedAt) return [];
  // Before the account's list could be read, nothing is asked (never twice by mistake).
  if (!profile.questionsAsked) return [];
  const asked = new Set(profile.questionsAsked);
  return QUESTIONS.filter(
    ({ key, answered, applies }) =>
      !asked.has(key) && (applies?.(profile) ?? true) && !answered(profile, context),
  ).map(({ key }) => key);
}

export interface CatchUpAnswers {
  fitnessGoals?: FitnessGoal[];
  trainingComfort?: TrainingComfort;
  workoutFrequencyDays?: number;
  averageWorkoutLength?: AverageWorkoutLength;
  trainingPriorities?: PriorityArea[];
  equipmentAccess?: EquipmentAccess;
  country?: string;
  gender?: Gender;
  birthday?: string;
  /** Kilograms, whichever unit it's typed in. */
  weightValue?: number;
  /** The unit the weight was typed in -- as in onboarding, the unit they lift in. */
  weightUnit?: 'kg' | 'lb';
  /** Centimetres. */
  heightValue?: number;
  heightUnit?: HeightUnit;
  activityLevel?: ActivityLevel;
  emailOptIn?: boolean;
  /** What they use, for Health -- saved to `health_profiles`, not the profile. */
  healthDevices?: DeviceSetup;
  referralSource?: ReferralSource;
}

/** The answers each question gives: what a Skip clears. */
export const ANSWER_KEYS: Record<CatchUpQuestion, (keyof CatchUpAnswers)[]> = {
  fitnessGoal: ['fitnessGoals'],
  trainingComfort: ['trainingComfort'],
  workoutFrequency: ['workoutFrequencyDays'],
  averageWorkoutLength: ['averageWorkoutLength'],
  trainingPriorities: ['trainingPriorities'],
  equipmentAccess: ['equipmentAccess'],
  country: ['country'],
  gender: ['gender'],
  birthday: ['birthday'],
  weight: ['weightValue', 'weightUnit'],
  height: ['heightValue', 'heightUnit'],
  activityLevel: ['activityLevel'],
  emailPreference: ['emailOptIn'],
  healthDevices: ['healthDevices'],
  referralSource: ['referralSource'],
};

/**
 * What the answers save to the profile (what they use, for Health, is saved on its own). Confidence
 * sets the starting rep range, as in onboarding -- but only over the range every account starts
 * with (8-12): one they've set themselves is theirs. A unit goes with its figure, and only where
 * it's another than theirs.
 */
export function catchUpProfileInput(
  profile: ProfileResponse,
  answers: CatchUpAnswers,
): UpdateProfileInput {
  const { healthDevices: _devices, weightUnit, heightUnit, ...rest } = answers;
  const input: UpdateProfileInput = { ...rest };
  if (answers.trainingComfort) {
    const untouched = profile.repRangeMin === 8 && profile.repRangeMax === 12;
    if (untouched) {
      const range = defaultRepRange(answers.trainingComfort);
      input.repRangeMin = range.min;
      input.repRangeMax = range.max;
    }
  }
  if (answers.weightValue != null && weightUnit && weightUnit !== profile.weightUnit) {
    input.weightUnit = weightUnit;
  }
  if (answers.heightValue != null && heightUnit) input.heightUnit = heightUnit;
  return input;
}
