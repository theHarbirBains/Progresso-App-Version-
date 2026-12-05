import { WORKOUT_PROGRAMS } from './programCatalog';
import { programById, splitNameFor, variationById } from './programs';
import { slotOptions } from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';
import type { PriorityArea } from './programTypes';

// Harbir's men's Upper / Lower splits (2026-12-04): the Upper / Lower program's variations of
// those names, each four days -- Upper A, Lower A (quads first), Upper B, Lower B (hamstrings
// first) -- with rest days between, every exercise 2 sets of 8–12.

const upperLower = programById('upper-lower')!;
const SPLITS: {
  id: string;
  focus: string;
  emphasis: PriorityArea[];
  upperA: string;
  upperB: string;
}[] = [
  {
    id: 'chest-arms-priority',
    focus: 'Chest & Arms Priority',
    emphasis: ['chest', 'arms'],
    upperA: 'Upper A – Chest & Triceps',
    upperB: 'Upper B – Back & Biceps',
  },
  {
    id: 'back-shoulder-priority',
    focus: 'Back & Shoulder Priority',
    emphasis: ['back', 'shoulders'],
    upperA: 'Upper A – Back Width & Shoulders',
    upperB: 'Upper B – Back Thickness & Arms',
  },
  {
    id: 'chest-back-priority',
    focus: 'Chest & Back Priority',
    emphasis: ['chest', 'back'],
    upperA: 'Upper A – Chest Emphasis',
    upperB: 'Upper B – Back Emphasis',
  },
  {
    id: 'arms-shoulders-priority',
    focus: 'Arms & Shoulders Priority',
    emphasis: ['arms', 'shoulders'],
    upperA: 'Upper A – Shoulders & Triceps',
    upperB: 'Upper B – Biceps & Triceps',
  },
  {
    id: 'back-biceps-priority',
    focus: 'Back & Biceps Priority',
    emphasis: ['back', 'arms'],
    upperA: 'Upper A – Back Width & Biceps',
    upperB: 'Upper B – Back Thickness & Arms',
  },
  {
    id: 'chest-priority',
    focus: 'Chest Priority',
    emphasis: ['chest'],
    upperA: 'Upper A – Chest & Triceps',
    upperB: 'Upper B – Chest & Back',
  },
];
const slugs = (id: string, day: number) =>
  variationById(upperLower, id).days[day]!.exercises.map((e) => e.slug);

describe("Harbir's men's Upper / Lower splits", () => {
  it.each(SPLITS)('$focus: four days, his rest days, written for men', (split) => {
    const variation = variationById(upperLower, split.id);
    expect(variation.id).toBe(split.id);
    expect(variation.daysPerWeek).toBe(4);
    expect(variation.days.map((d) => d.name)).toEqual([
      split.upperA,
      'Lower A – Quad Priority',
      split.upperB,
      'Lower B – Hamstring Priority',
    ]);
    expect(variation.note).toBe(
      'Upper A, Lower A, a rest day, then Upper B, Lower B and another rest day.',
    );
    expect(variation.emphasis).toEqual(split.emphasis);
    expect(variation.excludes).toEqual([]);
    expect(variation.audience).toBe('men');
    expect(splitNameFor(upperLower, variation)).toBe(`Upper / Lower (${split.focus})`);
    expect(variation.tagline).toBeTruthy();
    expect(variation.description).toBeTruthy();
    // Never saying who it's for.
    expect(`${variation.tagline} ${variation.description}`).not.toMatch(
      /\b(men|women|guys|girls)\b/i,
    );
  });

  it.each(SPLITS)(
    '$focus: every exercise 2 sets of 8–12, with 2-3 alternatives where the library has them',
    (split) => {
      // Leg Extension and Hip Adduction: the library has one other each; the upper-chest fly
      // stands in for his Incline Cable Fly, with Incline Dumbbell Fly.
      const onlyOne = ['mc-leg-extension', 'mc-hip-adduction', 'cb-fly-low-to-high'];
      for (const exercise of variationById(upperLower, split.id).days.flatMap((d) => d.exercises)) {
        expect(exercise.sets).toBe(2);
        expect(exercise.reps).toEqual({ min: 8, max: 12 });
        expect(exercise.note).toBeTruthy();
        const count = exercise.alternatives?.length ?? 0;
        if (onlyOne.includes(exercise.slug)) expect(count).toBe(1);
        else expect([2, 3]).toContain(count);
        expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
      }
    },
  );

  it('shares its lower days: quads first, then hamstrings first', () => {
    expect(slugs('chest-priority', 1)).toEqual([
      'pl-hack-squat',
      'mc-leg-extension',
      'mc-seated-leg-curl',
      'bb-romanian-deadlift',
      'mc-hip-adduction',
      'mc-standing-calf-raise',
    ]);
    expect(slugs('chest-priority', 3)).toEqual([
      'bb-romanian-deadlift',
      'mc-seated-leg-curl',
      'pl-leg-press',
      'mc-leg-extension',
      'mc-hip-adduction',
      'mc-standing-calf-raise',
    ]);
    for (const { id } of SPLITS) {
      expect(slugs(id, 1)).toEqual(slugs('chest-priority', 1));
      expect(slugs(id, 3)).toEqual(slugs('chest-priority', 3));
    }
    // Chest & Arms' Lower B is hamstrings first now: no hip thrust or abduction.
    expect(slugs('chest-arms-priority', 3)).not.toContain('mc-hip-thrust');
  });

  it('runs each upper day as he wrote it', () => {
    expect([slugs('chest-arms-priority', 0), slugs('chest-arms-priority', 2)]).toEqual([
      [
        'mc-incline-chest-press',
        'mc-pec-deck',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-wide',
        'mc-shoulder-press',
        'mc-lateral-raise',
        'cb-pushdown-straight-bar',
      ],
      [
        'mc-incline-chest-press',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-wide',
        'cb-seated-row-v-handle',
        'mc-lateral-raise',
        'mc-preacher-curl',
        'cb-curl-rope',
      ],
    ]);
    expect([slugs('back-shoulder-priority', 0), slugs('back-shoulder-priority', 2)]).toEqual([
      [
        'cb-lat-pulldown-neutral',
        'pl-t-bar-row-upper',
        'mc-incline-chest-press',
        'mc-shoulder-press',
        'mc-lateral-raise',
        'mc-preacher-curl',
        'cb-pushdown-straight-bar',
      ],
      [
        'cb-seated-row-v-handle',
        'mc-seated-row-wide',
        'cb-lat-pulldown-wide',
        'mc-pec-deck',
        'mc-lateral-raise',
        'mc-reverse-pec-deck',
        'cb-curl-rope',
        'cb-pushdown-straight-bar',
      ],
    ]);
    expect([slugs('chest-back-priority', 0), slugs('chest-back-priority', 2)]).toEqual([
      [
        'mc-incline-chest-press',
        'mc-chest-press',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-wide',
        'mc-lateral-raise',
        'cb-pushdown-straight-bar',
      ],
      [
        'mc-incline-chest-press',
        'mc-pec-deck',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-neutral',
        'cb-seated-row-v-handle',
        'mc-preacher-curl',
        'cb-curl-rope',
      ],
    ]);
    expect([slugs('arms-shoulders-priority', 0), slugs('arms-shoulders-priority', 2)]).toEqual([
      [
        'mc-shoulder-press',
        'mc-lateral-raise',
        'mc-reverse-pec-deck',
        'cb-pushdown-straight-bar',
        'mc-incline-chest-press',
        'pl-t-bar-row-upper',
      ],
      [
        'mc-preacher-curl',
        'cb-curl-rope',
        'cb-pushdown-straight-bar',
        'cb-overhead-extension-rope',
        'mc-lateral-raise',
        'mc-pec-deck',
        'cb-lat-pulldown-wide',
      ],
    ]);
    expect([slugs('back-biceps-priority', 0), slugs('back-biceps-priority', 2)]).toEqual([
      [
        'cb-lat-pulldown-neutral',
        'pl-t-bar-row-upper',
        'mc-preacher-curl',
        'cb-curl-rope',
        'mc-incline-chest-press',
        'mc-lateral-raise',
      ],
      [
        'cb-seated-row-v-handle',
        'mc-seated-row-wide',
        'cb-lat-pulldown-wide',
        'mc-preacher-curl',
        'cb-curl-rope',
        'cb-pushdown-straight-bar',
        'mc-reverse-pec-deck',
      ],
    ]);
    expect([slugs('chest-priority', 0), slugs('chest-priority', 2)]).toEqual([
      [
        'mc-incline-chest-press',
        'mc-pec-deck',
        'cb-fly-low-to-high',
        'cb-pushdown-straight-bar',
        'mc-shoulder-press',
        'pl-t-bar-row-upper',
      ],
      [
        'mc-incline-chest-press',
        'mc-chest-press',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-wide',
        'cb-seated-row-v-handle',
        'mc-lateral-raise',
        'mc-preacher-curl',
      ],
    ]);
  });

  it('gives every split a one-liner of its own', () => {
    const lines = SPLITS.map(({ id }) => variationById(upperLower, id).tagline);
    expect(new Set(lines).size).toBe(SPLITS.length);
  });
});

describe('who each is suggested to', () => {
  const man: ProgramPreferences = {
    ...NO_PREFERENCES,
    daysPerWeek: 4,
    goals: ['build_muscle'],
    equipment: 'full_gym',
    sex: 'male',
  };
  const top = (prefs: ProgramPreferences) => {
    const first = findSplits(prefs)[0];
    return first?.kind === 'program' ? first.recommendation.variation.id : first?.preset.id;
  };

  it.each(SPLITS)('a man training 4 days who puts its areas first: $focus', (split) => {
    expect(top({ ...man, priorities: split.emphasis })).toBe(split.id);
  });

  it('never a woman, someone who did not say, or someone putting glutes first', () => {
    const offered = (prefs: ProgramPreferences) =>
      recommendPrograms(WORKOUT_PROGRAMS, prefs, 20).map((r) => r.variation.id);
    for (const prefs of [
      { ...man, priorities: ['chest'] as PriorityArea[], sex: 'female' as const },
      { ...man, priorities: ['chest'] as PriorityArea[], sex: null },
      { ...man, priorities: ['glutes', 'chest'] as PriorityArea[] },
    ]) {
      for (const { id } of SPLITS) expect(offered(prefs)).not.toContain(id);
    }
  });
});
