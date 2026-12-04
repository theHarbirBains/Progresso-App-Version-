import {
  allTimeBest,
  defaultRepRange,
  effectiveRepRange,
  findWeightedVariant,
  formatRepRange,
  lastTimeFlags,
  liveRecordMarks,
  progressionForExercise,
  thisSessionCue,
  topSetOf,
} from './progression';
import type { SetRecord } from './workoutQueries';

const DONE = '2026-10-18T10:00:00.000Z';
const LB = 0.45359237;
let nextId = 0;

function set(extra: Partial<SetRecord>): SetRecord {
  nextId += 1;
  return {
    id: `s${nextId}`,
    setIndex: nextId,
    side: null,
    weightKg: null,
    reps: null,
    durationSeconds: null,
    completedAt: DONE,
    ...extra,
  };
}

/** Sets at the given pound weights and reps, in order. */
function lifts(...pairs: [number, number][]): SetRecord[] {
  return pairs.map(([lb, reps], i) => set({ setIndex: i + 1, weightKg: lb * LB, reps }));
}

const weighted = {
  measurementType: 'weight_reps' as const,
  movementType: 'bilateral' as const,
  range: { min: 8, max: 12 },
  unit: 'lb' as const,
};

describe('the starting range and guidance', () => {
  it('starts people still learning at 8-12, and experienced ones at 5-10', () => {
    expect(defaultRepRange('still_learning')).toEqual({ min: 8, max: 12 });
    expect(defaultRepRange('knows_basics')).toEqual({ min: 8, max: 12 });
    expect(defaultRepRange('plans_and_progresses')).toEqual({ min: 5, max: 10 });
    expect(defaultRepRange('follows_method')).toEqual({ min: 5, max: 10 });
    expect(defaultRepRange(null)).toEqual({ min: 8, max: 12 });
  });

  it('shows a range as "8–12"', () => {
    expect(formatRepRange({ min: 8, max: 12 })).toBe('8–12');
  });
});

describe('the top set', () => {
  it('is the heaviest completed set, with the most reps at that weight', () => {
    expect(topSetOf(lifts([50, 12], [55, 9], [55, 8]), 'weight_reps', 'bilateral')?.reps).toBe(9);
    expect(topSetOf(lifts([55, 8], [55, 9]), 'weight_reps', 'bilateral')?.reps).toBe(9);
  });

  it('ignores sets not completed', () => {
    const sets = [...lifts([50, 10]), set({ weightKg: 100, reps: 12, completedAt: null })];
    expect(topSetOf(sets, 'weight_reps', 'bilateral')?.reps).toBe(10);
  });

  it('needs both sides of a unilateral exercise, taking the lower reps', () => {
    const sets = [
      set({ side: 'left', weightKg: 20, reps: 12 }),
      set({ side: 'right', weightKg: 20, reps: 11 }),
    ];
    expect(topSetOf(sets, 'weight_reps', 'unilateral')).toMatchObject({ weightKg: 20, reps: 11 });
    expect(topSetOf([sets[0]!], 'weight_reps', 'unilateral')).toBeNull();
  });
});

// Harbir's rule, 2026-12-04: only ever go up once the top set goes past the rep range.
describe("next time, on last time's top set", () => {
  it('says to go up once the top set went past the range -- never by how much', () => {
    expect(lastTimeFlags({ ...weighted, lastSessionSets: lifts([50, 13], [50, 11]) })).toEqual({
      1: 'Hit 13! Go up in weight today.',
    });
  });

  it('says nothing for a top set that only reached the top of the range', () => {
    expect(lastTimeFlags({ ...weighted, lastSessionSets: lifts([50, 12], [50, 12]) })).toEqual(
      {},
    );
  });

  it('says nothing about any set but the top set -- a lighter one past the range, or a warm-up', () => {
    // 50 x 12, only at the top, is the top set; 45 x 14 went past the range but isn't it.
    expect(
      lastTimeFlags({ ...weighted, lastSessionSets: lifts([50, 12], [50, 10], [45, 14]) }),
    ).toEqual({});
    expect(
      lastTimeFlags({
        ...weighted,
        lastSessionSets: [
          set({ weightKg: 20 * LB, reps: 15, isWarmup: true }),
          ...lifts([50, 11]),
          set({ weightKg: 35 * LB, reps: 16, isDrop: true }),
        ],
      }),
    ).toEqual({});
  });

  it('takes the heaviest set as the top set, past the range even beside sets within it', () => {
    expect(
      lastTimeFlags({ ...weighted, lastSessionSets: lifts([100, 13], [100, 11], [100, 10]) }),
    ).toEqual({ 1: 'Hit 13! Go up in weight today.' });
    expect(lastTimeFlags({ ...weighted, lastSessionSets: lifts([100, 10], [110, 13]) })).toEqual({
      2: 'Hit 13! Go up in weight today.',
    });
    // At the heaviest weight, the most reps.
    expect(lastTimeFlags({ ...weighted, lastSessionSets: lifts([100, 12], [100, 13]) })).toEqual({
      2: 'Hit 13! Go up in weight today.',
    });
    // Past the range at a lighter weight than the heaviest: not the top set.
    expect(lastTimeFlags({ ...weighted, lastSessionSets: lifts([110, 9], [100, 13]) })).toEqual(
      {},
    );
  });

  it('needs both sides of a unilateral exercise past the range', () => {
    const unilateral = { ...weighted, movementType: 'unilateral' as const };
    const sides = (left: number, right: number) => [
      set({ side: 'left', weightKg: 20, reps: left }),
      set({ side: 'right', weightKg: 20, reps: right }),
    ];
    expect(lastTimeFlags({ ...unilateral, lastSessionSets: sides(14, 12) })).toEqual({});
    expect(lastTimeFlags({ ...unilateral, lastSessionSets: sides(14, 13) })).toEqual({
      1: 'Hit 13! Go up in weight today.',
    });
  });

  it('says nothing about a set short of the top -- there is no increment to recommend yet', () => {
    expect(lastTimeFlags({ ...weighted, lastSessionSets: lifts([60, 7], [60, 11]) })).toEqual({});
  });

  it('only counts completed sets', () => {
    expect(
      lastTimeFlags({
        ...weighted,
        lastSessionSets: [set({ weightKg: 50 * LB, reps: 13, completedAt: null })],
      }),
    ).toEqual({});
  });

  it('follows the range: 5-10 makes 11 past it', () => {
    const range = { min: 5, max: 10 };
    expect(lastTimeFlags({ ...weighted, range, lastSessionSets: lifts([50, 10]) })).toEqual({});
    expect(lastTimeFlags({ ...weighted, range, lastSessionSets: lifts([50, 11]) })).toEqual({
      1: 'Hit 11! Go up in weight today.',
    });
  });

  it('names no weight in either unit', () => {
    expect(
      lastTimeFlags({
        ...weighted,
        unit: 'kg',
        lastSessionSets: [set({ weightKg: 100, reps: 13 })],
      }),
    ).toEqual({ 1: 'Hit 13! Go up in weight today.' });
  });

  it('says to make a bodyweight exercise harder: the weighted version, or a rep more', () => {
    const base = { ...weighted, measurementType: 'bodyweight' as const };
    expect(
      lastTimeFlags({
        ...base,
        weightedVariant: 'Weighted Pull-Up',
        lastSessionSets: [set({ reps: 13 })],
      }),
    ).toEqual({ 1: 'Hit 13! Try Weighted Pull-Up today.' });
    expect(lastTimeFlags({ ...base, lastSessionSets: [set({ reps: 13 })] })).toEqual({
      1: 'Hit 13! Go for 14 today.',
    });
    expect(lastTimeFlags({ ...base, lastSessionSets: [set({ reps: 12 })] })).toEqual({});
  });

  it('says nothing for a timed exercise, which has no range', () => {
    expect(
      lastTimeFlags({
        ...weighted,
        measurementType: 'timed',
        lastSessionSets: [set({ durationSeconds: 90 })],
      }),
    ).toEqual({});
  });
});

describe('in the workout itself', () => {
  it('says so once the top set goes past the range -- never only at its top', () => {
    expect(thisSessionCue({ ...weighted, sets: lifts([50, 10], [50, 12]) })).toBeNull();
    expect(thisSessionCue({ ...weighted, sets: lifts([55, 12], [50, 12]) })).toBeNull();
    expect(thisSessionCue({ ...weighted, sets: lifts([55, 13], [50, 14]) })).toBe(
      'Past your rep range. Go up in weight next time.',
    );
    expect(thisSessionCue({ ...weighted, sets: lifts([100, 10], [110, 13]) })).toBe(
      'Past your rep range. Go up in weight next time.',
    );
  });

  it('judges only the top set: not a lighter set past the range, a warm-up or a drop', () => {
    expect(thisSessionCue({ ...weighted, sets: lifts([55, 10], [45, 15]) })).toBeNull();
    expect(
      thisSessionCue({
        ...weighted,
        sets: [
          set({ weightKg: 20 * LB, reps: 15, isWarmup: true }),
          ...lifts([50, 11]),
          set({ weightKg: 35 * LB, reps: 16, isDrop: true }),
        ],
      }),
    ).toBeNull();
  });

  it('only counts completed sets', () => {
    expect(
      thisSessionCue({ ...weighted, sets: [set({ weightKg: 30, reps: 13, completedAt: null })] }),
    ).toBeNull();
  });

  it('offers ways to make a bodyweight exercise harder', () => {
    expect(
      thisSessionCue({
        ...weighted,
        measurementType: 'bodyweight',
        weightedVariant: 'Weighted Pull-Up',
        sets: [set({ reps: 13 })],
      }),
    ).toBe('Past your rep range. Next time, add reps or try Weighted Pull-Up.');
    expect(
      thisSessionCue({ ...weighted, measurementType: 'bodyweight', sets: [set({ reps: 13 })] }),
    ).toBe('Past your rep range. Next time, go for more reps.');
    expect(
      thisSessionCue({ ...weighted, measurementType: 'bodyweight', sets: [set({ reps: 12 })] }),
    ).toBeNull();
  });

  it('notices a new time on a timed exercise', () => {
    const timed = { ...weighted, measurementType: 'timed' as const };
    const last = [set({ durationSeconds: 60 })];
    expect(
      thisSessionCue({ ...timed, sets: [set({ durationSeconds: 65 })], lastSessionSets: last }),
    ).toBe('A new time: longer than last time.');
    expect(
      thisSessionCue({ ...timed, sets: [set({ durationSeconds: 55 })], lastSessionSets: last }),
    ).toBeNull();
    expect(thisSessionCue({ ...timed, sets: [set({ durationSeconds: 65 })] })).toBeNull();
  });
});

describe('allTimeBest', () => {
  const OLD = '2026-09-02T10:00:00.000Z';
  const pr = (reps: number, lb: number, id = `pr-${reps}`) => ({
    reps,
    bestWeightKg: lb * LB,
    achievedAt: OLD,
    sourceSetId: id,
  });
  const weightedBest = {
    measurementType: 'weight_reps' as const,
    range: { min: 8, max: 12 },
    record: null,
    todaySets: [] as SetRecord[],
  };

  it('is the heaviest set within the rep range, with when it was set', () => {
    const best = allTimeBest({
      ...weightedBest,
      repPRs: [pr(5, 80), pr(8, 60), pr(10, 60), pr(12, 50)],
    });
    expect(best?.weightKg).toBeCloseTo(60 * LB);
    expect(best?.reps).toBe(10);
    expect(best?.achievedAt).toBe(OLD);
  });

  it('falls back to the heaviest set at any rep count with nothing in the range', () => {
    const best = allTimeBest({ ...weightedBest, repPRs: [pr(5, 80), pr(3, 85)] });
    expect(best?.weightKg).toBeCloseTo(85 * LB);
    expect(best?.reps).toBe(3);
  });

  it("takes one of today's completed sets only when it beats the record", () => {
    const tie = allTimeBest({
      ...weightedBest,
      repPRs: [pr(10, 60)],
      todaySets: lifts([60, 10]),
    });
    expect(tie?.achievedAt).toBe(OLD);

    const beaten = allTimeBest({
      ...weightedBest,
      repPRs: [pr(10, 60)],
      todaySets: [...lifts([65, 9]), set({ weightKg: 90 * LB, reps: 9, completedAt: null })],
    });
    // 90 lb isn't completed, so it doesn't count.
    expect(beaten?.weightKg).toBeCloseTo(65 * LB);
    expect(beaten?.achievedAt).toBeNull();
  });

  it("says a record set today is today's", () => {
    const today = lifts([70, 8]);
    const best = allTimeBest({
      ...weightedBest,
      repPRs: [pr(8, 70, today[0].id)],
      todaySets: today,
    });
    expect(best?.achievedAt).toBeNull();
  });

  it('is the most reps or the longest time for bodyweight and timed exercises', () => {
    const base = { range: { min: 8, max: 12 }, repPRs: [], todaySets: [] as SetRecord[] };
    expect(
      allTimeBest({
        ...base,
        measurementType: 'bodyweight',
        record: { value: 25, achievedAt: OLD, sourceSetId: 'r' },
      }),
    ).toEqual({
      measurementType: 'bodyweight',
      weightKg: null,
      reps: 25,
      durationSeconds: null,
      achievedAt: OLD,
    });
    expect(
      allTimeBest({
        ...base,
        measurementType: 'timed',
        record: { value: 105, achievedAt: OLD, sourceSetId: 'r' },
        todaySets: [set({ durationSeconds: 120 })],
      }),
    ).toMatchObject({ durationSeconds: 120, achievedAt: null });
    expect(allTimeBest({ ...base, measurementType: 'timed', record: null })).toBeNull();
  });
});

describe('the weighted version', () => {
  const library = [
    { name: 'Pull-Up', measurementType: 'bodyweight' as const, isActive: true },
    { name: 'Weighted Pull-Up', measurementType: 'weight_reps' as const, isActive: true },
    { name: 'Weighted Dip', measurementType: 'weight_reps' as const, isActive: false },
  ];

  it('is the active weighted exercise named after it', () => {
    expect(findWeightedVariant('Pull-Up', library)).toBe('Weighted Pull-Up');
    expect(findWeightedVariant('pull-up', library)).toBe('Weighted Pull-Up');
  });

  it('is nothing when there is none, or it was deleted', () => {
    expect(findWeightedVariant('Push-Up', library)).toBeNull();
    expect(findWeightedVariant('Dip', library)).toBeNull();
  });
});

describe('progressionForExercise', () => {
  const exercise = {
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    movementType: 'bilateral' as const,
    measurementType: 'weight_reps' as const,
    sets: lifts([50, 13]),
  };
  const base = {
    exercise,
    lastSessionSets: lifts([50, 13]),
    settings: { range: { min: 8, max: 12 }, enabled: true, unit: 'lb' as const },
    repPRs: [
      {
        exerciseId: 'bench',
        reps: 10,
        bestWeightKg: 55 * LB,
        achievedAt: '2026-09-02T10:00:00.000Z',
        sourceSetId: 'pr-bench',
      },
      {
        exerciseId: 'squat',
        reps: 10,
        bestWeightKg: 200 * LB,
        achievedAt: '2026-09-02T10:00:00.000Z',
        sourceSetId: 'pr-squat',
      },
    ],
    records: [],
    library: [],
  };

  it("gives the card its all-time best, last time's messages and today's own cue", () => {
    expect(progressionForExercise(base)).toEqual({
      allTimeBest: {
        measurementType: 'weight_reps',
        weightKg: 55 * LB,
        reps: 10,
        durationSeconds: null,
        achievedAt: '2026-09-02T10:00:00.000Z',
      },
      lastTimeFlags: { 1: 'Hit 13! Go up in weight today.' },
      sessionCue: 'Past your rep range. Go up in weight next time.',
      // 50 x 13, out of the range, doesn't beat the best top set kept (55 x 10, in it).
      recordMarks: {},
    });
  });

  it('keeps the all-time best, a record, when suggestions are off', () => {
    const result = progressionForExercise({
      ...base,
      settings: { ...base.settings, enabled: false },
    });
    expect(result.allTimeBest?.reps).toBe(10);
    expect(result.lastTimeFlags).toEqual({});
    expect(result.sessionCue).toBeNull();
  });

  it('has no messages without a last session', () => {
    expect(progressionForExercise({ ...base, lastSessionSets: undefined }).lastTimeFlags).toEqual(
      {},
    );
  });
});

describe('exercise-specific ranges and steps', () => {
  it('shows a range of one number as that number', () => {
    expect(formatRepRange({ min: 5, max: 5 })).toBe('5');
    expect(formatRepRange({ min: 8, max: 12 })).toBe('8–12');
  });

  it("uses an exercise's own range over the person's", () => {
    expect(effectiveRepRange({ min: 8, max: 12 }, { min: 3, max: 5 })).toEqual({ min: 3, max: 5 });
    expect(effectiveRepRange({ min: 8, max: 12 }, null)).toEqual({ min: 8, max: 12 });
  });

  it("judges against the exercise's own range in the live workout", () => {
    const result = progressionForExercise({
      exercise: {
        exerciseId: 'ex-1',
        exerciseName: 'Deadlift',
        movementType: 'bilateral',
        measurementType: 'weight_reps',
        sets: [],
      },
      lastSessionSets: [
        {
          id: 's1',
          setIndex: 1,
          weightKg: 140,
          reps: 6,
          completedAt: '2026-01-01T00:00:00Z',
        } as SetRecord,
      ],
      settings: { range: { min: 8, max: 12 }, enabled: true, unit: 'kg' },
      repPRs: [],
      records: [],
      library: [],
      // A step saved before steps went is ignored.
      override: { range: { min: 3, max: 5 }, incrementKg: 5 },
    });
    // 6 is past 3-5, though short of the person's own 8-12.
    expect(result.lastTimeFlags).toEqual({ 1: 'Hit 6! Go up in weight today.' });
  });
});

describe('liveRecordMarks', () => {
  const pr = (reps: number, lb: number, id = `pr-${reps}`) => ({
    reps,
    bestWeightKg: lb * LB,
    sourceSetId: id,
  });
  const range = { min: 8, max: 12 };
  const weightedRecords = { measurementType: 'weight_reps' as const, range, record: null };

  it("marks today's top set PR when it beats the best top set before, and a true 1RM 1RM", () => {
    const today = lifts([100, 8], [105, 8], [140, 1], [145, 1]);
    const marks = liveRecordMarks({
      ...weightedRecords,
      repPRs: [pr(8, 102), pr(1, 135)],
      todaySets: today,
    });

    // 105 x 8 is today's top set (in 8-12) and beats the best before it, 102 x 8: a PR. Of the
    // singles, the heavier (145) beats 135: the true 1RM.
    expect(marks).toEqual({ [today[1].id]: 'PR', [today[3].id]: '1RM' });
  });

  it('judges a PR by the top-set rule: never a tie, a lighter top set, or a first time', () => {
    const today = lifts([100, 8], [130, 3]);
    // The best before in the range is 100 x 8: a tie isn't a PR, and 130 x 3 is out of the range.
    expect(
      liveRecordMarks({ ...weightedRecords, repPRs: [pr(8, 100), pr(3, 125)], todaySets: today }),
    ).toEqual({});
    // As heavy for more reps is.
    const more = lifts([100, 10]);
    expect(liveRecordMarks({ ...weightedRecords, repPRs: [pr(8, 100)], todaySets: more })).toEqual({
      [more[0].id]: 'PR',
    });
    // Nothing before: nothing to beat.
    expect(liveRecordMarks({ ...weightedRecords, repPRs: [], todaySets: more })).toEqual({});
  });

  it('marks a first single, never a tie, and never a warm-up, a drop or an unfinished set', () => {
    const today = [
      ...lifts([60, 12], [80, 1]),
      set({ weightKg: 200 * LB, reps: 1, isWarmup: true }),
      set({ weightKg: 210 * LB, reps: 1, isDrop: true }),
      set({ weightKg: 220 * LB, reps: 1, completedAt: null }),
    ];
    // Never a single before: today's first one is a 1RM; the 12-rep set is never a PR.
    expect(liveRecordMarks({ ...weightedRecords, repPRs: [], todaySets: today })).toEqual({
      [today[1].id]: '1RM',
    });
    // A single that only ties the best before isn't one.
    expect(liveRecordMarks({ ...weightedRecords, repPRs: [pr(1, 80)], todaySets: today })).toEqual(
      {},
    );
  });

  it("doesn't count a record read back from one of today's own sets as before today", () => {
    const today = lifts([110, 1]);
    const marks = liveRecordMarks({
      ...weightedRecords,
      repPRs: [pr(1, 110, today[0].id)],
      todaySets: today,
    });

    expect(marks).toEqual({ [today[0].id]: '1RM' });
  });

  it('marks the most reps or the longest time PR, when it beats the record kept before today', () => {
    const today = [set({ reps: 12 }), set({ reps: 15 })];
    expect(
      liveRecordMarks({
        measurementType: 'bodyweight',
        range,
        repPRs: [],
        record: { value: 14, sourceSetId: 'old' },
        todaySets: today,
      }),
    ).toEqual({ [today[1].id]: 'PR' });
    expect(
      liveRecordMarks({
        measurementType: 'timed',
        range,
        repPRs: [],
        record: { value: 90, sourceSetId: 'old' },
        todaySets: [set({ durationSeconds: 90 })],
      }),
    ).toEqual({});
    // A first time has nothing to beat.
    expect(
      liveRecordMarks({
        measurementType: 'bodyweight',
        range,
        repPRs: [],
        record: null,
        todaySets: today,
      }),
    ).toEqual({});
  });
});
