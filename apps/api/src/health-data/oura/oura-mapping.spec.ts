import { normaliseSleep, normaliseValues } from '../health-normalise';
import {
  clearedIn,
  daysBetween,
  mapOuraDocuments,
  ringName,
  type OuraDocuments,
  type OuraSleep,
} from './oura-mapping';

// Oura's own sandbox answers (api.ouraring.com/v2/sandbox, read 2026-12-04), trimmed to the
// fields Progresso reads.
const SANDBOX: OuraDocuments = {
  daily_activity: [
    {
      id: 'daily_activity-0-2026-11-20',
      day: '2026-11-20',
      steps: 10000,
      equivalent_walking_distance: 1000,
      active_calories: 100,
      timestamp: '2026-11-20T00:00:00.000+00:00',
    },
  ],
  daily_readiness: [
    {
      id: 'daily_readiness-0-2026-11-20',
      day: '2026-11-20',
      score: 80,
      temperature_deviation: 0.5,
      timestamp: '2026-11-20T00:00:00.000+00:00',
    },
  ],
  daily_spo2: [
    { id: 'daily_spo2-0-2026-11-20', day: '2026-11-20', spo2_percentage: { average: 97 } },
  ],
  sleep: [
    {
      id: 'sleep-0-2026-11-20',
      day: '2026-11-20',
      type: 'long_sleep',
      bedtime_start: '2026-11-20T00:00:00.000+00:00',
      bedtime_end: '2026-11-20T00:00:00.000+00:00',
      time_in_bed: 300,
      total_sleep_duration: 360,
      awake_time: 10,
      rem_sleep_duration: 60,
      light_sleep_duration: 300,
      deep_sleep_duration: 60,
      average_hrv: 70,
      lowest_heart_rate: 54,
      average_breath: 10,
    },
  ],
};

/** A night as a real ring records it (the shape Oura documents, figures made up). */
function night(overrides: Partial<OuraSleep> = {}): OuraSleep {
  return {
    id: 'night-1',
    day: '2026-12-03',
    type: 'long_sleep',
    bedtime_start: '2026-12-02T23:10:00-05:00',
    bedtime_end: '2026-12-03T06:50:00-05:00',
    time_in_bed: 27600,
    total_sleep_duration: 25200,
    awake_time: 2400,
    rem_sleep_duration: 6000,
    light_sleep_duration: 13200,
    deep_sleep_duration: 6000,
    average_hrv: 48,
    lowest_heart_rate: 51,
    average_breath: 14.4,
    ...overrides,
  };
}

describe('what Oura sends, as Progresso keeps it', () => {
  it('maps each collection onto its metrics, each from its own document, on the ring', () => {
    const { values } = mapOuraDocuments(SANDBOX, 'Oura Ring Gen 3');
    const byMetric = Object.fromEntries(values.map((v) => [v.metric, v]));
    expect(byMetric).toMatchObject({
      steps: { day: '2026-11-20', value: 10000, sourceRef: 'daily_activity-0-2026-11-20' },
      distance_m: { value: 1000 },
      active_energy_kcal: { value: 100 },
      oura_readiness: { value: 80, sourceRef: 'daily_readiness-0-2026-11-20' },
      temp_deviation_c: { value: 0.5 },
      spo2_pct: { value: 97, sourceRef: 'daily_spo2-0-2026-11-20' },
      hrv_rmssd_ms: { value: 70, sourceRef: 'sleep-0-2026-11-20' },
      resting_hr_bpm: { value: 54 },
      respiratory_rate: { value: 10 },
    });
    expect(values.every((v) => v.device === 'Oura Ring Gen 3')).toBe(true);
    // Oura's HRV is RMSSD: never stored as Apple Watch's SDNN.
    expect(byMetric.hrv_sdnn_ms).toBeUndefined();
  });

  it('every mapped figure passes the import’s own checks for Oura', () => {
    const { values } = mapOuraDocuments(SANDBOX, null);
    const { rows, refused } = normaliseValues('oura', values, new Date('2026-12-04T12:00:00Z'));
    expect(refused).toEqual([]);
    expect(rows).toHaveLength(values.length);
  });

  it('leaves out a figure Oura doesn’t have -- never a 0', () => {
    const { values } = mapOuraDocuments(
      {
        daily_readiness: [{ id: 'r', day: '2026-12-03', score: 77, temperature_deviation: null }],
        daily_spo2: [{ id: 's', day: '2026-12-03', spo2_percentage: null }],
      },
      null,
    );
    expect(values.map((v) => v.metric)).toEqual(['oura_readiness']);
  });

  it('keeps the night, with its stages; naps apart; rejected and deleted sleeps not at all', () => {
    const { sleep, values } = mapOuraDocuments(
      {
        sleep: [
          night(),
          night({ id: 'nap', type: 'sleep', total_sleep_duration: 1800 }),
          night({ id: 'late-nap', type: 'late_nap' }),
          night({ id: 'rejected', type: 'rest' }),
          night({ id: 'gone', type: 'deleted' }),
        ],
      },
      'Oura Ring Gen 4',
    );
    expect(sleep.map((s) => [s.sourceRef, s.isNap])).toEqual([
      ['nap', true],
      ['late-nap', true],
      ['night-1', false],
    ]);
    expect(sleep.find((s) => s.sourceRef === 'nap')).toEqual({
      sourceRef: 'nap',
      startedAt: '2026-12-02T23:10:00-05:00',
      endedAt: '2026-12-03T06:50:00-05:00',
      inBedS: 27600,
      asleepS: 1800,
      awakeS: 2400,
      isNap: true,
      device: 'Oura Ring Gen 4',
    });
    expect(sleep.filter((s) => !s.isNap)).toEqual([
      {
        sourceRef: 'night-1',
        startedAt: '2026-12-02T23:10:00-05:00',
        endedAt: '2026-12-03T06:50:00-05:00',
        inBedS: 27600,
        asleepS: 25200,
        awakeS: 2400,
        remS: 6000,
        lightS: 13200,
        deepS: 6000,
        isNap: false,
        device: 'Oura Ring Gen 4',
      },
    ]);
    expect(values.every((v) => v.sourceRef === 'night-1')).toBe(true);
  });

  it('a night split in two keeps both, and the day’s heart figures are the longest one’s', () => {
    const { sleep, values } = mapOuraDocuments(
      {
        sleep: [
          night({ id: 'first', total_sleep_duration: 9000, average_hrv: 40 }),
          night({ id: 'second', total_sleep_duration: 16000, average_hrv: 55 }),
        ],
      },
      null,
    );
    expect(sleep.map((s) => s.sourceRef)).toEqual(['first', 'second']);
    expect(values.find((v) => v.metric === 'hrv_rmssd_ms')).toMatchObject({
      value: 55,
      sourceRef: 'second',
    });
    expect(values.filter((v) => v.metric === 'hrv_rmssd_ms')).toHaveLength(1);
  });

  it('a real night passes the sleep checks, on the morning it ended', () => {
    const { sleep } = mapOuraDocuments({ sleep: [night()] }, null);
    const { rows, refused } = normaliseSleep(
      sleep,
      'America/Toronto',
      new Date('2026-12-04T12:00:00Z'),
    );
    expect(refused).toEqual([]);
    expect(rows[0]).toMatchObject({ day: '2026-12-03', asleep_s: 25200, deep_s: 6000 });
  });

  it('the sandbox’s made-up night (no length at all) is refused by the same checks', () => {
    const { sleep } = mapOuraDocuments(SANDBOX, null);
    const { rows, refused } = normaliseSleep(sleep, null, new Date('2026-12-04T12:00:00Z'));
    expect(rows).toEqual([]);
    expect(refused[0]?.reason).toBe('it ends before it starts');
  });

  it('names the ring by its generation', () => {
    expect(ringName('gen3')).toBe('Oura Ring Gen 3');
    expect(ringName('gen4')).toBe('Oura Ring Gen 4');
    expect(ringName(null)).toBe('Oura Ring');
    expect(ringName('mystery')).toBe('Oura Ring');
  });
});

describe('what a re-read no longer has', () => {
  it('lists the days in a window', () => {
    expect(daysBetween('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
  });

  it('clears a metric on the days it’s missing, but never one with nothing at all', () => {
    const mapped = mapOuraDocuments(
      {
        daily_readiness: [
          { id: 'a', day: '2026-12-02', score: 70, temperature_deviation: null },
          { id: 'b', day: '2026-12-03', score: 72, temperature_deviation: null },
        ],
      },
      null,
    );
    expect(clearedIn(['daily_readiness'], mapped, '2026-12-01', '2026-12-03')).toEqual([
      { day: '2026-12-01', metric: 'oura_readiness' },
    ]);
  });

  it('clears nothing for a collection that wasn’t read', () => {
    const mapped = mapOuraDocuments(SANDBOX, null);
    expect(clearedIn([], mapped, '2026-11-19', '2026-11-20')).toEqual([]);
  });
});
