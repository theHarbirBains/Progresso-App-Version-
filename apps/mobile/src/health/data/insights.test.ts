import { addDays, dayFromKey } from '../../lib/dayKey';
import type { MetricKey } from '../preview/healthCatalog';
import type { HealthDailyRow, HealthNightRow } from './healthQueries';
import { buildHealthSummary, healthWindow } from './healthSummary';
import { insightsFor, trainingDaysOf } from './insights';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));

// Thursday 4 December 2026, mid-morning.
const NOW = new Date(2026, 11, 4, 10, 30);
const { days } = healthWindow(NOW);
const daysAgo = (n: number) => days[days.length - 1 - n]!;
const ALL: MetricKey[] = ['hrv', 'restingHr', 'respiratory', 'temperature', 'sleep', 'steps'];

function row(metric: string, n: number, value: number): HealthDailyRow {
  return { metric, day: daysAgo(n), value, source: 'apple_health', device: null };
}

/** The night ending `n` days ago, in bed at `bed` (hours on a clock, 22.5 = 10:30 PM). */
function night(n: number, asleepS: number, bed = 23): HealthNightRow {
  const morning = dayFromKey(daysAgo(n));
  const start = addDays(morning, bed >= 18 ? -1 : 0);
  start.setHours(Math.floor(bed), Math.round((bed % 1) * 60), 0, 0);
  const end = new Date(morning);
  end.setHours(7, 0, 0, 0);
  return {
    day: daysAgo(n),
    source: 'apple_health',
    device: 'Apple Watch',
    startedAt: start.toISOString(),
    endedAt: end.toISOString(),
    inBedS: asleepS + 1800,
    asleepS,
    awakeS: null,
    remS: null,
    lightS: null,
    deepS: null,
  };
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, k) => from + k);

/** Training on the days an odd number of days ago. */
const EVERY_OTHER = new Set(
  range(0, 60)
    .filter((n) => n % 2 === 1)
    .map(daysAgo),
);

function insights(
  rows: HealthDailyRow[],
  nights: HealthNightRow[] = [],
  training = new Set<string>(),
  available = ALL,
) {
  return insightsFor(buildHealthSummary(rows, nights, NOW), training, available);
}

describe('a signal outside its usual for days running', () => {
  it('is said after 3 days the same way', () => {
    const rows = [
      ...range(3, 40).map((n) => row('resting_hr_bpm', n, 55)),
      ...range(0, 2).map((n) => row('resting_hr_bpm', n, 62)),
    ];
    expect(insights(rows)).toEqual([
      {
        id: 'outside-restingHr',
        icon: 'heart',
        title: 'Resting heart rate has been above your usual for 3 days.',
        basis: 'Resting HR · 3 days against your usual',
      },
    ]);
  });

  it('isn’t said after 2, or across a day within it', () => {
    const two = [
      ...range(2, 40).map((n) => row('resting_hr_bpm', n, 55)),
      ...range(0, 1).map((n) => row('resting_hr_bpm', n, 62)),
    ];
    expect(insights(two)).toEqual([]);
    const broken = [
      ...range(3, 40).map((n) => row('resting_hr_bpm', n, 55)),
      row('resting_hr_bpm', 2, 62),
      row('resting_hr_bpm', 1, 55),
      row('resting_hr_bpm', 0, 62),
    ];
    expect(insights(broken)).toEqual([]);
  });

  it('runs up to yesterday when today’s isn’t in yet, and only for what their devices give', () => {
    const rows = [
      ...range(4, 40).map((n) => row('hrv_sdnn_ms', n, 55)),
      ...range(1, 3).map((n) => row('hrv_sdnn_ms', n, 40)),
    ];
    expect(insights(rows).map((i) => i.title)).toEqual([
      'HRV has been below your usual for 3 days.',
    ]);
    expect(insights(rows, [], new Set(), ['sleep'])).toEqual([]);
  });
});

describe('bedtimes', () => {
  // In bed at 11 PM, except two hours late on the nights given.
  const nights = (late: number[]) =>
    range(0, 60).map((n) => night(n, 7 * 3600, late.includes(n) ? 1 : 23));

  it('says the nights in bed within 30 min of the usual, this week against the last', () => {
    // The 7 days before: 4 late. These 7 days: 1 late.
    const found = insights([], nights([7, 9, 11, 12, 3]));
    expect(found).toEqual([
      {
        id: 'bedtime',
        icon: 'moon',
        title:
          'In bed within 30 min of your usual bedtime on 6 of 7 nights in the last 7 days, up from 3 of 7 the 7 days before.',
        basis: 'Sleep · 14 nights',
      },
    ]);
  });

  it('isn’t said for a change of one night, or without 5 nights a week', () => {
    expect(insights([], nights([7, 9, 3]))).toEqual([]);
    const sparse = range(0, 60)
      .filter((n) => n > 13 || n % 2 === 0)
      .map((n) => night(n, 7 * 3600, n === 8 || n === 10 ? 1 : 23));
    expect(insights([], sparse)).toEqual([]);
  });
});

describe('after training days', () => {
  it('says how much longer they slept after rest days', () => {
    // A night after a training day (an odd number of days before it) is 6h 30m, else 7h.
    const nights = range(0, 40).map((n) => night(n, n % 2 === 0 ? 6.5 * 3600 : 7 * 3600));
    expect(insights([], nights, EVERY_OTHER)).toEqual([
      {
        id: 'sleep-after-training',
        icon: 'moon',
        title:
          'Over the last 30 days you slept 30m longer after rest days than after training days.',
        basis: 'Sleep · 30 nights',
      },
    ]);
  });

  it('isn’t said for under 20 minutes, or with fewer than 5 nights after either', () => {
    const close = range(0, 40).map((n) => night(n, n % 2 === 0 ? 6.75 * 3600 : 7 * 3600));
    expect(insights([], close, EVERY_OTHER)).toEqual([]);
    const fewTraining = new Set(range(1, 4).map(daysAgo));
    const nights = range(0, 40).map((n) => night(n, n <= 3 ? 6 * 3600 : 7 * 3600));
    expect(insights([], nights, fewTraining)).toEqual([]);
  });

  it('says how HRV differed the day after training', () => {
    const rows = range(0, 40).map((n) => row('hrv_sdnn_ms', n, n % 2 === 0 ? 48 : 55));
    expect(insights(rows, [], EVERY_OTHER)).toEqual([
      {
        id: 'hrv-after-training',
        icon: 'activity',
        title:
          'Over the last 30 days your HRV was 7 ms lower the day after training than after rest days.',
        basis: 'HRV · 30 days',
      },
    ]);
    const close = range(0, 40).map((n) => row('hrv_sdnn_ms', n, n % 2 === 0 ? 50 : 55));
    expect(insights(close, [], EVERY_OTHER)).toEqual([]);
  });

  it('never says why, or what to do', () => {
    const rows = range(0, 40).map((n) => row('hrv_sdnn_ms', n, n % 2 === 0 ? 48 : 55));
    const nights = range(0, 40).map((n) => night(n, n % 2 === 0 ? 6.5 * 3600 : 7 * 3600));
    const found = insights(rows, nights, EVERY_OTHER);
    expect(found.length).toBeGreaterThan(0);
    for (const insight of found) {
      expect(insight.title).not.toMatch(/because|should|try|recover|good|bad/i);
    }
  });
});

describe('a training day', () => {
  it('is a day with a finished workout, in the phone’s time', () => {
    const late = new Date(2026, 11, 3, 23, 30);
    expect(trainingDaysOf([{ performedAt: late.toISOString() }])).toEqual(new Set(['2026-12-03']));
  });
});
