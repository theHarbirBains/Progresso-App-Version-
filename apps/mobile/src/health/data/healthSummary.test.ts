import { fromStoredDevices, toStoredDevices } from './healthDevices';
import type { HealthDailyRow } from './healthQueries';
import {
  buildHealthSummary,
  healthWindow,
  hoursAfterSixPm,
  nightOn,
  readingFor,
  seriesOf,
  HEALTH_WINDOW_DAYS,
} from './healthSummary';
import { NO_DEVICES } from '../preview/healthCatalog';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));

// Thursday 4 December 2026, mid-morning.
const NOW = new Date(2026, 11, 4, 10, 30);
const { days } = healthWindow(NOW);
const today = days[days.length - 1]!;
const daysAgo = (n: number) => days[days.length - 1 - n]!;

function row(metric: string, day: string, value: number, device = 'Apple Watch'): HealthDailyRow {
  return { metric, day, value, source: 'apple_health', device };
}

describe('the window Health reads', () => {
  it('is the 90 days to today, oldest first', () => {
    expect(days).toHaveLength(HEALTH_WINDOW_DAYS);
    expect(today).toBe('2026-12-04');
    expect(days[0]).toBe('2026-09-06');
  });
});

describe('a day’s reading', () => {
  it('compares a day with the average of the 7 days before it', () => {
    const rows = [
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => row('hrv_sdnn_ms', daysAgo(n), 50)),
      row('hrv_sdnn_ms', today, 54),
    ];
    const reading = readingFor('hrv', buildHealthSummary(rows, [], NOW), days.length - 1);
    expect(reading.value).toBe('54');
    expect(reading.unit).toBe('ms');
    expect(reading.change).toBe('+4 ms');
    expect(reading.direction).toBe('up');
    expect(reading.asOf).toBeNull();
    expect(reading.source).toBe('Apple Watch');
  });

  it('says Same where the difference doesn’t show, and has no change with no days before', () => {
    const same = buildHealthSummary(
      [row('resting_hr_bpm', daysAgo(1), 54.2), row('resting_hr_bpm', today, 54.4)],
      [],
      NOW,
    );
    expect(readingFor('restingHr', same, days.length - 1).change).toBe('Same');
    const alone = buildHealthSummary([row('resting_hr_bpm', today, 54)], [], NOW);
    expect(readingFor('restingHr', alone, days.length - 1).change).toBeNull();
  });

  it('shows the latest figure before a day with none, and says which day it’s from', () => {
    const summary = buildHealthSummary([row('vo2max', daysAgo(3), 47.25)], [], NOW);
    const reading = readingFor('vo2max', summary, days.length - 1);
    expect(reading.value).toBe('47.3');
    expect(reading.asOf).toMatch(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/);
  });

  it('is missing -- never 0 -- where nothing was measured', () => {
    const summary = buildHealthSummary([], [], NOW);
    const reading = readingFor('sleep', summary, days.length - 1);
    expect(reading.value).toBeNull();
    expect(reading.change).toBeNull();
    expect(seriesOf(summary, 'steps').every((v) => v === null)).toBe(true);
  });

  it('formats sleep as hours and minutes, and its change signed', () => {
    const rows = [
      row('sleep_asleep_s', daysAgo(1), 7 * 3600),
      row('sleep_asleep_s', today, 7 * 3600 + 18 * 60),
    ];
    const reading = readingFor('sleep', buildHealthSummary(rows, [], NOW), days.length - 1);
    expect(reading.value).toBe('7h 18m');
    expect(reading.change).toBe('+18m');
  });

  it('leaves out a row outside the window', () => {
    const summary = buildHealthSummary([row('steps', '2025-01-01', 9000)], [], NOW);
    expect(summary.values.steps).toBeUndefined();
  });
});

describe('a night', () => {
  const night = (source: string, asleep: number) => ({
    day: today,
    source,
    device: source === 'apple_health' ? 'Apple Watch' : null,
    startedAt: new Date(2026, 11, 3, 23, 0).toISOString(),
    endedAt: new Date(2026, 11, 4, 7, 0).toISOString(),
    inBedS: 8 * 3600,
    asleepS: asleep,
    awakeS: null,
    remS: null,
    lightS: null,
    deepS: null,
  });

  it('is the source health_daily chose for that day’s sleep -- never two added together', () => {
    const summary = buildHealthSummary(
      [{ ...row('sleep_asleep_s', today, 6 * 3600), source: 'manual', device: null }],
      [night('apple_health', 7 * 3600), night('manual', 6 * 3600)],
      NOW,
    );
    expect(summary.nights).toHaveLength(1);
    expect(nightOn(summary, days.length - 1)?.asleepS).toBe(6 * 3600);
    expect(nightOn(summary, days.length - 1)?.source).toBe('Logged by you');
  });

  it('else the one with the most asleep', () => {
    const summary = buildHealthSummary(
      [],
      [night('manual', 5 * 3600), night('apple_health', 7 * 3600)],
      NOW,
    );
    expect(nightOn(summary, days.length - 1)?.source).toBe('Apple Watch');
  });

  it('sits on its chart from 6 PM the evening before', () => {
    expect(hoursAfterSixPm(new Date(2026, 11, 3, 23, 30), today)).toBe(5.5);
    expect(hoursAfterSixPm(new Date(2026, 11, 4, 7, 0), today)).toBe(13);
  });
});

describe('what someone said they use', () => {
  it('is kept as health_profiles’ devices, or none on its own', () => {
    expect(toStoredDevices({ ...NO_DEVICES, iphone: true, appleWatch: true })).toEqual([
      'iphone',
      'apple_watch',
    ]);
    expect(toStoredDevices(NO_DEVICES)).toEqual(['none']);
    expect(fromStoredDevices(['other_watch', 'iphone'])).toEqual({
      ...NO_DEVICES,
      iphone: true,
      otherWatch: true,
    });
    expect(fromStoredDevices(['none'])).toEqual(NO_DEVICES);
  });
});
