import { gripKindOf } from './gripAndHandle';
import { asksPalms, GRIP_WIDTH_MAX_LENGTH, joinGrip, splitGrip } from './gripChoices';

// Create Exercise's grip, asked as two answers (Harbir's call, 2026-12-04) -- which way the palms
// face, and the width or anything else -- and recorded as one.
describe('a grip as its palms and the rest', () => {
  it.each([
    ['Wide overhand', 'pronated', 'Wide'],
    ['Close neutral', 'neutral', 'Close'],
    ['Underhand', 'supinated', ''],
    ['Neutral grip', 'neutral', ''],
    ['Pronated, wide grip', 'pronated', 'wide grip'],
    ['Close grip', null, 'Close grip'],
    ['Mixed grip', null, 'Mixed grip'],
    ['', null, ''],
  ])('reads %j as %s and %j', (grip, palms, rest) => {
    expect(splitGrip(grip)).toEqual({ palms, rest });
  });

  it('records the palms first, then the rest', () => {
    expect(joinGrip('pronated', 'Wide grip')).toBe('Pronated, wide grip');
    expect(joinGrip('neutral', '')).toBe('Neutral');
    expect(joinGrip('supinated', '  ')).toBe('Supinated');
    expect(joinGrip(null, 'Close grip')).toBe('Close grip');
  });

  it('records one the Grip filter reads as the palms chosen, and the database can hold', () => {
    for (const palms of ['neutral', 'pronated', 'supinated'] as const) {
      expect(gripKindOf(joinGrip(palms, 'Wide grip'))).toBe(palms);
      expect(joinGrip(palms, 'x'.repeat(GRIP_WIDTH_MAX_LENGTH)).length).toBeLessThanOrEqual(60);
    }
  });

  it('asks the palms of every exercise held in the hands, never a leg one', () => {
    expect(asksPalms('biceps')).toBe(true);
    expect(asksPalms('back')).toBe(true);
    expect(asksPalms('quadriceps')).toBe(false);
    expect(asksPalms('calves')).toBe(false);
  });
});
