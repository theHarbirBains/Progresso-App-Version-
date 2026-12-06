import { outranksTopSet, topSetCandidates } from './top-set';

const set = (weightKg: number, reps: number) => ({ weightKg, reps });

// The app's topLoggedSet, as the friends feed and a friend's workout judge it.
describe('a top set', () => {
  const range = { min: 8, max: 12 };

  it('is picked from the sets reaching the range -- past its top included (Harbir, 2026-12-05)', () => {
    const past = set(200, 13);
    const inside = set(200, 10);
    const short = set(250, 3);
    expect(topSetCandidates([past, inside, short], range)).toEqual([past, inside]);
    // None reaching it: all of them; no range: all of them.
    expect(topSetCandidates([short], range)).toEqual([short]);
    expect(topSetCandidates([past, short], null)).toEqual([past, short]);
  });

  it('is the heavier, as heavy going to more reps', () => {
    expect(outranksTopSet(set(200, 13), set(200, 10))).toBe(true);
    expect(outranksTopSet(set(180, 9), set(180, 13))).toBe(false);
    expect(outranksTopSet(set(210, 6), set(200, 12))).toBe(true);
    // A full tie keeps the first.
    expect(outranksTopSet(set(200, 10), set(200, 10))).toBe(false);
  });
});
