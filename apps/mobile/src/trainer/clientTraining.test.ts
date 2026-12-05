import { lastTrainedText, trainingFrom, weekSpoken } from './clientTraining';

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));

// Thursday 3 December 2026, mid-afternoon (local); trainer mode's week began Sunday 29 November.
const NOW = new Date(2026, 11, 3, 15, 0);
const at = (month: number, day: number, hour = 9) => new Date(2026, month, day, hour).toISOString();

describe('trainingFrom', () => {
  it('lights each day this week a client finished a workout, and counts their week and month', () => {
    const training = trainingFrom(
      [
        { userId: 'sam', performedAt: at(10, 30) }, // Monday
        { userId: 'sam', performedAt: at(10, 30, 18) }, // Monday again
        { userId: 'sam', performedAt: at(11, 3) }, // today
        { userId: 'sam', performedAt: at(10, 20) }, // a fortnight back
        { userId: 'sam', performedAt: at(9, 1) }, // over 30 days back
        { userId: 'stranger', performedAt: at(11, 2) },
      ],
      ['sam', 'pat'],
      NOW,
    );

    expect(training.get('sam')).toEqual({
      // Sunday first: Monday is the week's second day, Thursday its fifth.
      week: [false, true, false, false, true, false, false],
      thisWeek: 3,
      last30: 4,
      lastTrainedAt: at(11, 3),
    });
    // Asked about and quiet: there, all empty. Never anyone not asked about.
    expect(training.get('pat')).toEqual({
      week: [false, false, false, false, false, false, false],
      thisWeek: 0,
      last30: 0,
      lastTrainedAt: null,
    });
    expect(training.has('stranger')).toBe(false);
  });

  it('starts the week on Sunday, so Sunday is this week and last Saturday last week', () => {
    const sunday = trainingFrom([{ userId: 'sam', performedAt: at(10, 29, 20) }], ['sam'], NOW);
    expect(sunday.get('sam')?.thisWeek).toBe(1);
    expect(sunday.get('sam')?.week[0]).toBe(true);
    const saturday = trainingFrom([{ userId: 'sam', performedAt: at(10, 28, 20) }], ['sam'], NOW);
    expect(saturday.get('sam')?.thisWeek).toBe(0);
    expect(saturday.get('sam')?.week.some(Boolean)).toBe(false);
  });
});

describe('lastTrainedText', () => {
  it('says how long ago, in days and then weeks', () => {
    expect(lastTrainedText(at(11, 3), NOW)).toBe('Today');
    expect(lastTrainedText(at(11, 2, 23), NOW)).toBe('Yesterday');
    expect(lastTrainedText(at(10, 29), NOW)).toBe('4 days ago');
    expect(lastTrainedText(at(10, 12), NOW)).toBe('3 weeks ago');
    expect(lastTrainedText(null, NOW)).toBe('Not in 90 days');
  });
});

describe('weekSpoken', () => {
  it('names the days trained for VoiceOver', () => {
    expect(weekSpoken([true, false, true, false, false, false, true])).toBe(
      'Trained Sunday, Tuesday and Saturday this week',
    );
    expect(weekSpoken([false, true, false, false, false, false, false])).toBe(
      'Trained Monday this week',
    );
    expect(weekSpoken(Array(7).fill(false))).toBe('No workouts yet this week');
  });
});
