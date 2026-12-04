import {
  parseTrophyWeight,
  podiumOrder,
  podiumPlaces,
  trophiesInOrder,
  trophyTitle,
  trophyTotal,
} from './trophyLifts';

describe('trophyLifts', () => {
  it("puts the lifts in a meet's order, each once, nothing else", () => {
    expect(
      trophiesInOrder([
        { lift: 'deadlift', weightKg: 250 },
        { lift: 'squat', weightKg: 180 },
        { lift: 'deadlift', weightKg: 1 },
        { lift: 'curl' as never, weightKg: 50 },
        { lift: 'bench', weightKg: 0 },
      ]),
    ).toEqual([
      { lift: 'squat', weightKg: 180 },
      { lift: 'deadlift', weightKg: 250 },
    ]);
  });

  it("places the heaviest first -- a tie to the first in a meet's order -- and stands them 2, 1, 3", () => {
    const placed = podiumPlaces([
      { lift: 'bench', weightKg: 200 },
      { lift: 'deadlift', weightKg: 250 },
      { lift: 'squat', weightKg: 200 },
    ]);
    expect(placed.map(({ lift, place }) => [lift.lift, place])).toEqual([
      ['deadlift', 1],
      ['squat', 2],
      ['bench', 3],
    ]);
    expect(podiumOrder(placed).map(({ lift }) => lift.lift)).toEqual([
      'squat',
      'deadlift',
      'bench',
    ]);
    // Two: second on the left; one stands alone.
    expect(
      podiumOrder(
        podiumPlaces([
          { lift: 'squat', weightKg: 180 },
          { lift: 'bench', weightKg: 120 },
        ]),
      ).map(({ lift, place }) => [lift.lift, place]),
    ).toEqual([
      ['bench', 2],
      ['squat', 1],
    ]);
    expect(podiumPlaces([])).toEqual([]);
    expect(trophyTitle('bench')).toBe('Bench Press');
  });

  it('adds up a total from the figures shown, only with all three', () => {
    const lifts = [
      { lift: 'squat' as const, weightKg: 142.88 },
      { lift: 'bench' as const, weightKg: 102.06 },
      { lift: 'deadlift' as const, weightKg: 183.7 },
    ];
    // 315 + 225 + 405, exactly as they read.
    expect(trophyTotal(lifts, 'lb')).toBe(945);
    // 142.9 + 102.1 + 183.7, as each reads in kg.
    expect(trophyTotal(lifts, 'kg')).toBe(428.7);
    expect(trophyTotal(lifts.slice(1), 'lb')).toBeNull();
  });

  it("reads what was typed in the person's unit, kept in kilograms", () => {
    expect(parseTrophyWeight(' 140 ', 'kg')).toEqual({ kg: 140 });
    expect(parseTrophyWeight('142,5', 'kg')).toEqual({ kg: 142.5 });
    expect(parseTrophyWeight('315', 'lb')).toEqual({ kg: 142.88 });
    // Left empty: it comes off the case.
    expect(parseTrophyWeight('', 'lb')).toEqual({ kg: null });
  });

  it('says what is wrong with a weight it cannot keep', () => {
    expect(parseTrophyWeight('0', 'kg')).toEqual({ error: 'Enter a weight above 0.' });
    expect(parseTrophyWeight('abc', 'kg')).toEqual({ error: 'Enter a weight above 0.' });
    expect(parseTrophyWeight('701', 'kg')).toEqual({ error: 'Enter 700 kg or less.' });
    expect(parseTrophyWeight('1600', 'lb')).toEqual({ error: 'Enter 1543 lb or less.' });
  });
});
