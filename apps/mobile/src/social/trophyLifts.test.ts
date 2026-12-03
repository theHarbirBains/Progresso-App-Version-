import { heaviestTrophy, parseTrophyWeight, trophiesInOrder, trophyTitle } from './trophyLifts';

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

  it('finds the heaviest -- the first in order on a tie -- and none with none', () => {
    expect(
      heaviestTrophy([
        { lift: 'bench', weightKg: 200 },
        { lift: 'squat', weightKg: 200 },
      ]),
    ).toBe('squat');
    expect(heaviestTrophy([])).toBeNull();
    expect(trophyTitle('bench')).toBe('Bench Press');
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
