import {
  heaviestLift,
  showcaseCandidates,
  showcaseEntries,
  type ShowcaseEntry,
} from './oneRepMaxShowcase';

const SLUGS: Record<string, string> = {
  'ex-bench': 'bb-bench-press',
  'ex-incline': 'bb-incline-bench-press',
  'ex-squat': 'bb-back-squat',
  'ex-low': 'bb-low-bar-squat',
  'ex-front': 'bb-front-squat',
  'ex-dl': 'bb-deadlift',
  'ex-sumo': 'bb-sumo-deadlift',
  'ex-rdl': 'bb-romanian-deadlift',
};
const slugOf = (exerciseId: string) => SLUGS[exerciseId];
const weighted = (exerciseId: string) => ({
  exerciseId,
  measurementType: 'weight_reps' as const,
});

function max(weightKg: number, achievedAt = '2026-11-20T10:00:00Z') {
  return { weightKg, achievedAt };
}

describe('showcaseCandidates', () => {
  it("takes only the squat, bench and deadlift they've done, in a meet's order", () => {
    const candidates = showcaseCandidates(
      ['ex-dl', 'ex-incline', 'ex-bench', 'ex-front', 'ex-rdl', 'custom'].map(weighted),
      slugOf,
    );
    expect(candidates).toEqual([
      {
        key: 'bench',
        title: 'Bench Press',
        exercises: [{ exerciseId: 'ex-bench', variant: null }],
      },
      { key: 'deadlift', title: 'Deadlift', exercises: [{ exerciseId: 'ex-dl', variant: null }] },
    ]);
  });

  it("lists a lift's versions in its own order, each with what sets it apart", () => {
    const [squat, deadlift] = showcaseCandidates(
      ['ex-sumo', 'ex-low', 'ex-dl', 'ex-squat'].map(weighted),
      slugOf,
    );
    expect(squat!.exercises).toEqual([
      { exerciseId: 'ex-squat', variant: null },
      { exerciseId: 'ex-low', variant: 'Low-Bar' },
    ]);
    expect(deadlift!.exercises).toEqual([
      { exerciseId: 'ex-dl', variant: null },
      { exerciseId: 'ex-sumo', variant: 'Sumo' },
    ]);
  });

  it('has nothing to read without any of the three, or with no built-ins known', () => {
    expect(showcaseCandidates(['ex-front', 'ex-rdl'].map(weighted), slugOf)).toEqual([]);
    expect(showcaseCandidates(['ex-bench'].map(weighted), () => undefined)).toEqual([]);
  });
});

describe('showcaseEntries', () => {
  const candidates = showcaseCandidates(
    ['ex-squat', 'ex-low', 'ex-bench', 'ex-dl', 'ex-sumo'].map(weighted),
    slugOf,
  );

  it("holds each lift's heaviest single across its versions, and only the lifts with one", () => {
    const entries = showcaseEntries(
      candidates,
      new Map([
        ['ex-squat', { exerciseName: 'Barbell Back Squat', oneRepMax: max(140) }],
        ['ex-low', { exerciseName: 'Low-Bar Squat', oneRepMax: max(150, '2026-10-01T10:00:00Z') }],
        // A bench without a single isn't in the case.
        ['ex-bench', { exerciseName: 'Barbell Bench Press', oneRepMax: null }],
        ['ex-dl', { exerciseName: 'Deadlift', oneRepMax: max(200) }],
        ['ex-sumo', { exerciseName: 'Sumo Deadlift', oneRepMax: max(190) }],
      ]),
    );
    expect(entries).toEqual([
      {
        key: 'squat',
        title: 'Squat',
        variant: 'Low-Bar',
        exerciseId: 'ex-low',
        exerciseName: 'Low-Bar Squat',
        weightKg: 150,
        achievedAt: '2026-10-01T10:00:00Z',
      },
      {
        key: 'deadlift',
        title: 'Deadlift',
        variant: null,
        exerciseId: 'ex-dl',
        exerciseName: 'Deadlift',
        weightKg: 200,
        achievedAt: '2026-11-20T10:00:00Z',
      },
    ]);
  });

  it("keeps the lift's own version on a tie", () => {
    const [deadlift] = showcaseEntries(
      candidates.filter((lift) => lift.key === 'deadlift'),
      new Map([
        ['ex-dl', { exerciseName: 'Deadlift', oneRepMax: max(200) }],
        ['ex-sumo', { exerciseName: 'Sumo Deadlift', oneRepMax: max(200) }],
      ]),
    );
    expect(deadlift!.exerciseId).toBe('ex-dl');
  });

  it('is empty when none of them has a single', () => {
    expect(
      showcaseEntries(
        candidates,
        new Map([['ex-bench', { exerciseName: 'Barbell Bench Press', oneRepMax: null }]]),
      ),
    ).toEqual([]);
  });
});

describe('heaviestLift', () => {
  const entry = (key: ShowcaseEntry['key'], weightKg: number): ShowcaseEntry => ({
    key,
    title: key,
    variant: null,
    exerciseId: key,
    exerciseName: key,
    weightKg,
    achievedAt: '2026-11-20T10:00:00Z',
  });

  it("is the heaviest, the first in a meet's order on a tie", () => {
    expect(heaviestLift([entry('squat', 180), entry('bench', 120), entry('deadlift', 220)])).toBe(
      'deadlift',
    );
    expect(heaviestLift([entry('squat', 200), entry('deadlift', 200)])).toBe('squat');
    expect(heaviestLift([entry('bench', 100)])).toBe('bench');
    expect(heaviestLift([])).toBeNull();
  });
});
