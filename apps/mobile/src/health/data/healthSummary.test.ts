import { fromStoredDevices, toStoredDevices } from './healthDevices';
import type { HealthDailyRow } from './healthQueries';
import {
  buildHealthSummary,
  healthWindow,
  hoursAfterSixPm,
  metricInfo,
  nightOn,
  readingFor,
  sourceChoice,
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

describe('a day against its usual (Phase 6)', () => {
  const last = days.length - 1;
  /** A reading on each of the 30 days before today. */
  const month = (metric: string, value: number) =>
    Array.from({ length: 30 }, (_, k) => row(metric, daysAgo(k + 1), value));

  it('is within, above or below its usual once 14 of the 30 days before have a reading', () => {
    const rows = [...month('hrv_sdnn_ms', 55), row('hrv_sdnn_ms', today, 70)];
    const reading = readingFor('hrv', buildHealthSummary(rows, [], NOW), last);
    expect(reading).toMatchObject({
      compared: 'usual',
      standing: 'above',
      change: 'Above usual',
      direction: 'up',
      learning: null,
    });
    // Every day 55 ms: at least 6 ms wide around it.
    expect(reading.usual).toMatchObject({ typical: 55, low: 52, high: 58, days: 30 });
    const within = readingFor(
      'hrv',
      buildHealthSummary([...month('hrv_sdnn_ms', 55), row('hrv_sdnn_ms', today, 57)], [], NOW),
      last,
    );
    expect(within).toMatchObject({ standing: 'within', change: 'Within usual', direction: 'flat' });
  });

  it('is against the 7 days before while it’s learned, saying how many days are in', () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, k) => row('hrv_sdnn_ms', daysAgo(k + 1), 50)),
      row('hrv_sdnn_ms', today, 54),
    ];
    const reading = readingFor('hrv', buildHealthSummary(rows, [], NOW), last);
    expect(reading).toMatchObject({
      compared: 'days',
      change: '+4 ms',
      standing: null,
      usual: null,
      learning: 10,
    });
  });

  it('is learned again for a new source, never read against the old one', () => {
    const rows = [
      ...month('resting_hr_bpm', 55),
      { ...row('resting_hr_bpm', today, 61), source: 'oura', device: null },
    ];
    const reading = readingFor('restingHr', buildHealthSummary(rows, [], NOW), last);
    expect(reading).toMatchObject({ usual: null, learning: 0, change: null, compared: null });
  });

  it('is the reading before for a metric measured now and then', () => {
    const rows = [row('vo2max', daysAgo(20), 46), row('vo2max', daysAgo(3), 47.2)];
    const reading = readingFor('vo2max', buildHealthSummary(rows, [], NOW), last);
    expect(reading).toMatchObject({
      compared: 'previous',
      change: '+1.2',
      usual: null,
      learning: null,
      standing: null,
    });
  });

  it('never calls today’s steps below their usual while the day isn’t over', () => {
    const summary = (steps: number) =>
      buildHealthSummary([...month('steps', 8000), row('steps', today, steps)], [], NOW);
    const soFar = readingFor('steps', summary(3000), last);
    expect(soFar).toMatchObject({ standing: null, change: null, compared: null });
    expect(soFar.usual?.typical).toBe(8000);
    expect(readingFor('steps', summary(12000), last).standing).toBe('above');
    // Yesterday's is a whole day.
    const yesterday = buildHealthSummary(
      [
        ...Array.from({ length: 30 }, (_, k) => row('steps', daysAgo(k + 2), 8000)),
        row('steps', daysAgo(1), 3000),
      ],
      [],
      NOW,
    );
    expect(readingFor('steps', yesterday, last - 1).standing).toBe('below');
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

describe('an Oura Ring’s own measures (Phase 4)', () => {
  const ring = (metric: string, day: string, value: number): HealthDailyRow => ({
    metric,
    day,
    value,
    source: 'oura',
    device: 'Oura Ring Gen 3',
  });

  it('shows the ring’s HRV and temperature where they’re kept -- never mixed with a watch’s', () => {
    const both = buildHealthSummary(
      [row('hrv_sdnn_ms', daysAgo(1), 58), ring('hrv_rmssd_ms', today, 41)],
      [],
      NOW,
    );
    expect(metricInfo('hrv', both).stored).toBe('hrv_rmssd_ms');
    expect(readingFor('hrv', both, days.length - 1)).toMatchObject({
      value: '41',
      source: 'Oura Ring Gen 3',
    });

    const watchOnly = buildHealthSummary([row('hrv_sdnn_ms', today, 58)], [], NOW);
    expect(metricInfo('hrv', watchOnly).stored).toBe('hrv_sdnn_ms');
    expect(metricInfo('hrv', null).stored).toBe('hrv_sdnn_ms');
  });

  it('names a ring’s temperature for what it is: a difference from its baseline, signed', () => {
    const summary = buildHealthSummary([ring('temp_deviation_c', today, -0.3)], [], NOW);
    const info = metricInfo('temperature', summary);
    expect(info).toMatchObject({ name: 'Temperature Deviation', sentence: 'temperature' });
    expect(readingFor('temperature', summary, days.length - 1).value).toBe('−0.3');
    expect(info.format(0.4)).toBe('+0.4');
    expect(info.format(0)).toBe('0.0');
  });

  it('shows Oura’s Readiness as Oura gives it -- never compared with anything', () => {
    const summary = buildHealthSummary(
      Array.from({ length: 40 }, (_, n) => ring('oura_readiness', daysAgo(n), n === 0 ? 55 : 85)),
      [],
      NOW,
    );
    expect(readingFor('readiness', summary, days.length - 1)).toMatchObject({
      value: '55',
      change: null,
      compared: null,
      standing: null,
      usual: null,
      learning: null,
      source: 'Oura Ring Gen 3',
    });
  });

  it('learns the ring’s own usual for its HRV', () => {
    const rows = Array.from({ length: 31 }, (_, n) =>
      ring('hrv_rmssd_ms', daysAgo(n), n === 0 ? 20 : 40 + (n % 5)),
    );
    expect(readingFor('hrv', buildHealthSummary(rows, [], NOW), days.length - 1)).toMatchObject({
      compared: 'usual',
      standing: 'below',
    });
  });
});

describe('which device a figure comes from (Phase 7)', () => {
  const ring = (metric: string, day: string, value: number): HealthDailyRow => ({
    metric,
    day,
    value,
    source: 'oura',
    device: 'Oura Ring Gen 3',
  });

  it('follows their choice of measure for HRV where both are kept, never a mix', () => {
    const rows = [row('hrv_sdnn_ms', today, 58), ring('hrv_rmssd_ms', today, 41)];
    expect(metricInfo('hrv', buildHealthSummary(rows, [], NOW)).stored).toBe('hrv_rmssd_ms');
    const watch = buildHealthSummary(rows, [], NOW, { hrv_sdnn_ms: 'apple_health' });
    expect(metricInfo('hrv', watch).stored).toBe('hrv_sdnn_ms');
    expect(readingFor('hrv', watch, days.length - 1).value).toBe('58');
    expect(sourceChoice('hrv', watch)).toEqual({
      sources: ['apple_health', 'oura'],
      shown: 'apple_health',
      stored: 'hrv_sdnn_ms',
    });
  });

  it('offers the other devices that measured a figure, and nothing where only one did', () => {
    const both = buildHealthSummary(
      [{ ...ring('resting_hr_bpm', today, 52), otherSources: ['apple_health'] }],
      [],
      NOW,
    );
    expect(sourceChoice('restingHr', both)).toEqual({
      sources: ['apple_health', 'oura'],
      shown: 'oura',
      stored: 'resting_hr_bpm',
    });
    const one = buildHealthSummary([ring('resting_hr_bpm', today, 52)], [], NOW);
    expect(sourceChoice('restingHr', one)).toBeNull();
    expect(
      sourceChoice('readiness', buildHealthSummary([ring('oura_readiness', today, 80)], [], NOW)),
    ).toBeNull();
  });
});

describe('naps (Phase 7)', () => {
  const sleepRow = (
    source: string,
    day: string,
    start: string,
    end: string,
    asleepS: number,
    isNap: boolean,
  ) => ({
    day,
    source,
    device: source === 'oura' ? 'Oura Ring Gen 3' : 'Apple Watch',
    startedAt: start,
    endedAt: end,
    inBedS: asleepS,
    asleepS,
    awakeS: null,
    remS: null,
    lightS: null,
    deepS: null,
    isNap,
  });

  it('keeps a day’s naps apart from its night, from the night’s own device only', () => {
    const summary = buildHealthSummary(
      [{ ...row('sleep_asleep_s', today, 25000), source: 'oura', device: 'Oura Ring Gen 3' }],
      [
        sleepRow('oura', today, '2026-12-03T23:00:00Z', '2026-12-04T07:00:00Z', 25000, false),
        sleepRow('oura', today, '2026-12-04T19:00:00Z', '2026-12-04T19:40:00Z', 2100, true),
        sleepRow('apple_health', today, '2026-12-04T19:05:00Z', '2026-12-04T19:35:00Z', 1800, true),
      ],
      NOW,
    );
    expect(summary.nights.map((n) => n.asleepS)).toEqual([25000]);
    expect(summary.naps).toEqual([
      expect.objectContaining({ day: today, source: 'Oura Ring Gen 3', asleepS: 2100 }),
    ]);
  });

  it('lists one device’s naps on a day with no night -- the ring’s first', () => {
    const summary = buildHealthSummary(
      [],
      [
        sleepRow('apple_health', today, '2026-12-04T13:00:00Z', '2026-12-04T13:30:00Z', 1800, true),
        sleepRow('oura', today, '2026-12-04T13:02:00Z', '2026-12-04T13:31:00Z', 1700, true),
      ],
      NOW,
    );
    expect(summary.nights).toEqual([]);
    expect(summary.naps.map((n) => n.source)).toEqual(['Oura Ring Gen 3']);
  });
});
