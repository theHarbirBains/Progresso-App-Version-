import { WORKOUT_PROGRAMS } from './programCatalog';
import { programById, schedulesOf, variationById, weekText } from './programs';
import {
  forgetSwaps,
  pickedSlug,
  programOptionsFor,
  sameSwaps,
  setSwap,
  slotOptions,
  swapsFor,
} from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';

// Harbir's Men's Push / Pull / Legs (2026-12-04): the catalogue's Push / Pull / Legs, 3-Day and
// 6-Day, written as one rotation -- docs/proposals/mens-ppl.

const ppl = programById('push-pull-legs')!;
const threeDay = variationById(ppl, '3-day');
const sixDay = variationById(ppl, '6-day');

afterEach(() => forgetSwaps());

describe("the Men's Push / Pull / Legs", () => {
  it('is written, on 3 and 6 days a week', () => {
    expect(ppl).toBeTruthy();
    expect(schedulesOf(ppl).map((s) => [s.schedule, s.daysPerWeek])).toEqual([
      ['3-Day', 3],
      ['6-Day', 6],
    ]);
  });

  it('runs Push, Pull and Legs in turn on both, twice through a week on 6 days', () => {
    for (const variation of [threeDay, sixDay]) {
      expect(variation.days.map((day) => day.name)).toEqual(['Push', 'Pull', 'Legs']);
    }
    expect(sixDay.days).toEqual(threeDay.days);
    expect(weekText(sixDay)).toBe('Push, Pull and Legs, twice through each week, then a rest day.');
    expect(weekText(threeDay)).toBeNull();
  });

  it('plans every exercise at 3 sets of 8–12, with its aim and its alternatives', () => {
    const exercises = threeDay.days.flatMap((day) => day.exercises);
    expect(exercises).toHaveLength(17);
    for (const exercise of exercises) {
      expect(exercise.sets).toBe(3);
      expect(exercise.reps).toEqual({ min: 8, max: 12 });
      expect(exercise.note).toBeTruthy();
      expect(exercise.alternatives?.length ?? 0).toBeGreaterThan(0);
      // No alternative repeats its exercise or another of its own.
      expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
    }
    expect(threeDay.days[0]!.exercises.map((e) => e.slug)).toEqual([
      'mc-incline-chest-press',
      'mc-pec-deck',
      'mc-shoulder-press',
      'mc-lateral-raise',
      'cb-pushdown-straight-bar',
    ]);
  });

  it('is written for men, upper body first, and leaves glutes out of the Legs day', () => {
    expect(threeDay.audience).toBe('men');
    expect(sixDay.audience).toBe('men');
    expect(threeDay.days[2]!.muscleGroups).not.toContain('glutes');
  });
});

describe('who it is recommended to', () => {
  const man: ProgramPreferences = {
    ...NO_PREFERENCES,
    daysPerWeek: 3,
    goals: ['build_muscle'],
    equipment: 'full_gym',
    sex: 'male',
  };
  const recommended = (prefs: ProgramPreferences) =>
    recommendPrograms(WORKOUT_PROGRAMS, prefs).find((r) => r.program.id === 'push-pull-legs');

  it('a man who trains 3 or 6 days, on the variation for his days', () => {
    expect(recommended(man)?.variation.id).toBe('3-day');
    expect(recommended({ ...man, daysPerWeek: 6 })?.variation.id).toBe('6-day');
  });

  it('never a woman, someone who did not say, or a man putting glutes first', () => {
    expect(recommended({ ...man, sex: 'female' })).toBeUndefined();
    expect(recommended({ ...man, sex: null })).toBeUndefined();
    expect(recommended({ ...man, priorities: ['glutes'] })).toBeUndefined();
  });
});

describe('swapping an exercise before it is used', () => {
  const pecDeck = threeDay.days[0]!.exercises[1]!;

  it('picks one of its alternatives, and puts its first choice back', () => {
    expect(pickedSlug(pecDeck, swapsFor(ppl.id, '3-day'), 0, 1)).toBe('mc-pec-deck');

    setSwap(ppl, threeDay, 0, 1, 'cb-fly-mid');
    expect(swapsFor(ppl.id, '3-day')).toEqual({ '0.1': 'cb-fly-mid' });
    expect(pickedSlug(pecDeck, swapsFor(ppl.id, '3-day'), 0, 1)).toBe('cb-fly-mid');
    // Each variation keeps its own.
    expect(swapsFor(ppl.id, '6-day')).toEqual({});

    setSwap(ppl, threeDay, 0, 1, 'mc-pec-deck');
    expect(swapsFor(ppl.id, '3-day')).toEqual({});
  });

  it('never takes an exercise that is not one of its choices', () => {
    setSwap(ppl, threeDay, 0, 1, 'bb-back-squat');
    expect(swapsFor(ppl.id, '3-day')).toEqual({});
    expect(pickedSlug(pecDeck, { '0.1': 'bb-back-squat' }, 0, 1)).toBe('mc-pec-deck');
  });

  it('compares two sets of swaps by what they pick', () => {
    expect(sameSwaps(undefined, {})).toBe(true);
    expect(sameSwaps({ '0.1': 'cb-fly-mid' }, { '0.1': 'cb-fly-mid' })).toBe(true);
    expect(sameSwaps({ '0.1': 'cb-fly-mid' }, {})).toBe(false);
  });

  it("offers a split's exercise the program's choices for its place, and what it's for", () => {
    expect(programOptionsFor('cb-fly-mid')).toEqual({
      options: [
        'mc-pec-deck',
        'cb-fly-mid',
        'mc-chest-press',
        'db-bench-press',
        'bb-bench-press',
        // His other programs' choices for it: the flies.
        'cb-fly-low-to-high',
        'db-chest-fly',
      ],
      note: 'Mid chest',
    });
    expect(programOptionsFor('bb-back-squat')).toBeNull();
    expect(programOptionsFor(null)).toBeNull();
  });
});
