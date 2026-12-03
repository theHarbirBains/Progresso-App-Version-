import type { ProfileResponse } from '../lib/api';
import { catchUpProfileInput, questionsToCatchUp } from './catchUpQuestions';

function profile(extra: Partial<ProfileResponse> = {}): ProfileResponse {
  return {
    id: 'me',
    onboardingCompletedAt: '2026-01-01T00:00:00Z',
    trainingComfort: null,
    workoutFrequencyDays: null,
    averageWorkoutLength: null,
    questionsAsked: [],
    repRangeMin: 8,
    repRangeMax: 12,
    ...extra,
  } as ProfileResponse;
}

describe('questionsToCatchUp', () => {
  it("asks an older account the training basics it has no answer to, in onboarding's order", () => {
    expect(questionsToCatchUp(profile())).toEqual([
      'trainingComfort',
      'workoutFrequency',
      'averageWorkoutLength',
    ]);
    expect(questionsToCatchUp(profile({ workoutFrequencyDays: 3 }))).toEqual([
      'trainingComfort',
      'averageWorkoutLength',
    ]);
  });

  it('never asks one twice, answered or skipped', () => {
    expect(
      questionsToCatchUp(profile({ questionsAsked: ['trainingComfort', 'averageWorkoutLength'] })),
    ).toEqual(['workoutFrequency']);
  });

  it('asks nothing before onboarding is finished, or before the list could be read', () => {
    expect(questionsToCatchUp(profile({ onboardingCompletedAt: null }))).toEqual([]);
    expect(questionsToCatchUp(profile({ questionsAsked: undefined }))).toEqual([]);
    expect(questionsToCatchUp(null)).toEqual([]);
  });

  it('asks nothing of an account with every answer', () => {
    expect(
      questionsToCatchUp(
        profile({
          trainingComfort: 'knows_basics',
          workoutFrequencyDays: 4,
          averageWorkoutLength: '45_60',
        }),
      ),
    ).toEqual([]);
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
});
