import { NO_DEVICES } from '../health/preview/healthCatalog';
import type { ProfileResponse } from '../lib/api';
import { catchUpProfileInput, questionsToCatchUp, questionText } from './catchUpQuestions';

/** An account with every answer onboarding asks for, but the ones a test takes away. */
function profile(extra: Partial<ProfileResponse> = {}): ProfileResponse {
  return {
    id: 'me',
    onboardingCompletedAt: '2026-01-01T00:00:00Z',
    membershipTier: 'workouts',
    fitnessGoal: 'build_muscle',
    fitnessGoals: ['build_muscle'],
    trainingComfort: 'knows_basics',
    workoutFrequencyDays: 4,
    averageWorkoutLength: '45_60',
    trainingPriorities: ['chest'],
    equipmentAccess: 'full_gym',
    country: 'CA',
    gender: 'male',
    birthday: '1995-04-02',
    weightUnit: 'lb',
    weightValue: null,
    heightValue: null,
    heightUnit: 'cm',
    activityLevel: null,
    emailOptIn: false,
    referralSource: 'friend',
    questionsAsked: [],
    repRangeMin: 8,
    repRangeMax: 12,
    ...extra,
  } as ProfileResponse;
}

const ANSWERED_HEALTH = { health: 'answered' as const };

describe('questionsToCatchUp', () => {
  it("asks an older account the training basics it has no answer to, in onboarding's order", () => {
    const basics = {
      trainingComfort: null,
      workoutFrequencyDays: null,
      averageWorkoutLength: null,
    };
    expect(questionsToCatchUp(profile(basics))).toEqual(['trainingComfort', 'workoutFrequency']);
    expect(questionsToCatchUp(profile({ ...basics, workoutFrequencyDays: 3 }))).toEqual([
      'trainingComfort',
    ]);
  });

  it('never asks how long a workout runs -- onboarding no longer does (Harbir, 2026-12-06)', () => {
    expect(questionsToCatchUp(profile({ averageWorkoutLength: null }))).not.toContain(
      'averageWorkoutLength',
    );
  });

  it("asks every question with an answer to keep that the account hasn't got, in onboarding's order", () => {
    expect(
      questionsToCatchUp(
        profile({
          membershipTier: 'everything',
          fitnessGoal: null,
          fitnessGoals: [],
          trainingComfort: null,
          workoutFrequencyDays: null,
          averageWorkoutLength: null,
          trainingPriorities: [],
          equipmentAccess: null,
          country: null,
          gender: null,
          birthday: null,
          emailOptIn: null,
          referralSource: null,
        }),
        { health: 'unanswered' },
      ),
    ).toEqual([
      'fitnessGoal',
      'trainingComfort',
      'workoutFrequency',
      'trainingPriorities',
      'equipmentAccess',
      'country',
      'gender',
      'birthday',
      'weight',
      'height',
      'activityLevel',
      'emailPreference',
      'healthDevices',
      'referralSource',
    ]);
  });

  it('asks weight, height and how active only with Nutrition in the membership, as onboarding does', () => {
    expect(questionsToCatchUp(profile(), ANSWERED_HEALTH)).toEqual([]);
    expect(
      questionsToCatchUp(profile({ membershipTier: 'workouts_nutrition' }), ANSWERED_HEALTH),
    ).toEqual(['weight', 'height', 'activityLevel']);
    expect(
      questionsToCatchUp(
        profile({
          membershipTier: 'workouts_nutrition',
          weightValue: 80,
          heightValue: 180,
          activityLevel: 'moderately_active',
        }),
        ANSWERED_HEALTH,
      ),
    ).toEqual([]);
  });

  it('asks what they use for Health only where it was read with nothing set up', () => {
    expect(questionsToCatchUp(profile(), { health: 'unanswered' })).toEqual(['healthDevices']);
    expect(questionsToCatchUp(profile(), { health: 'answered' })).toEqual([]);
    // Not asked here, or not known (a read that failed): never asked by mistake.
    expect(questionsToCatchUp(profile(), { health: 'unknown' })).toEqual([]);
    expect(questionsToCatchUp(profile())).toEqual([]);
  });

  it('keeps any answer saved before -- an older sex answer, or a goal from before several', () => {
    expect(questionsToCatchUp(profile({ gender: 'prefer_not_to_say' }))).toEqual([]);
    expect(questionsToCatchUp(profile({ fitnessGoals: [], fitnessGoal: 'build_muscle' }))).toEqual(
      [],
    );
  });

  it('never asks one twice, answered or skipped', () => {
    expect(
      questionsToCatchUp(
        profile({
          trainingComfort: null,
          averageWorkoutLength: null,
          equipmentAccess: null,
          questionsAsked: ['trainingComfort', 'healthDevices'],
        }),
        { health: 'unanswered' },
      ),
    ).toEqual(['equipmentAccess']);
  });

  it('asks nothing before onboarding is finished, or before the list could be read', () => {
    const missing = { equipmentAccess: null };
    expect(questionsToCatchUp(profile({ ...missing, onboardingCompletedAt: null }))).toEqual([]);
    expect(questionsToCatchUp(profile({ ...missing, questionsAsked: undefined }))).toEqual([]);
    expect(questionsToCatchUp(null)).toEqual([]);
  });

  it('asks nothing of an account with every answer', () => {
    expect(questionsToCatchUp(profile(), ANSWERED_HEALTH)).toEqual([]);
  });
});

describe('questionText', () => {
  it("is onboarding's wording, its line following Nutrition where onboarding's does", () => {
    // Calories and macronutrients with Nutrition, never the muscle map; nothing without it.
    expect(questionText('gender', false).line).toBe('');
    expect(questionText('gender', true).line).toBe(
      'It helps recommend your calories and macronutrients.',
    );
    expect(questionText('birthday', false).line).toBe('Progresso is for people 13 and up.');
    expect(questionText('fitnessGoal', false).line).toBe(
      'Pick up to 3 -- they shape what Progresso suggests.',
    );
  });
});

describe('catchUpProfileInput', () => {
  it('saves what was answered, nothing for what was skipped', () => {
    expect(catchUpProfileInput(profile(), { workoutFrequencyDays: 4 })).toEqual({
      workoutFrequencyDays: 4,
    });
  });

  it('sets the starting rep range from confidence, as onboarding does -- only over the one every account starts with', () => {
    expect(catchUpProfileInput(profile(), { trainingComfort: 'plans_and_progresses' })).toEqual({
      trainingComfort: 'plans_and_progresses',
      repRangeMin: 5,
      repRangeMax: 10,
    });
    // A range they set themselves is theirs.
    expect(
      catchUpProfileInput(profile({ repRangeMin: 6, repRangeMax: 8 }), {
        trainingComfort: 'plans_and_progresses',
      }),
    ).toEqual({ trainingComfort: 'plans_and_progresses' });
  });

  it('saves a weight with the unit it was typed in only where that unit is new, and a height with its own', () => {
    expect(
      catchUpProfileInput(profile(), { weightValue: 80, weightUnit: 'kg', heightValue: 180 }),
    ).toEqual({ weightValue: 80, weightUnit: 'kg', heightValue: 180 });
    expect(catchUpProfileInput(profile(), { weightValue: 80, weightUnit: 'lb' })).toEqual({
      weightValue: 80,
    });
    expect(catchUpProfileInput(profile(), { heightValue: 180, heightUnit: 'ft_in' })).toEqual({
      heightValue: 180,
      heightUnit: 'ft_in',
    });
    // A unit picked with no figure saves nothing.
    expect(catchUpProfileInput(profile(), { weightUnit: 'kg' })).toEqual({});
  });

  it('leaves what they use for Health to its own save', () => {
    expect(
      catchUpProfileInput(profile(), {
        healthDevices: { ...NO_DEVICES, appleWatch: true },
        equipmentAccess: 'dumbbells',
      }),
    ).toEqual({ equipmentAccess: 'dumbbells' });
  });
});
