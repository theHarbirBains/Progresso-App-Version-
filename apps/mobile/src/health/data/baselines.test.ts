import {
  percentile,
  standingOf,
  STANDING_SHORT,
  USUAL_DAYS,
  USUAL_MIN_DAYS,
  usualBefore,
  usualOf,
  usualSpec,
} from './baselines';

const HRV = usualSpec('hrv_sdnn_ms')!;

describe('your usual', () => {
  it('is the 30 days before a day, with at least 14 readings', () => {
    expect(USUAL_DAYS).toBe(30);
    expect(USUAL_MIN_DAYS).toBe(14);
    expect(
      usualOf(
        Array.from({ length: 13 }, () => 50),
        HRV,
      ),
    ).toBeNull();
    expect(
      usualOf(
        Array.from({ length: 14 }, () => 50),
        HRV,
      ),
    ).not.toBeNull();
  });

  it('is the median, and the middle 80% -- the 10th to the 90th percentile', () => {
    // 20 readings, 40 to 59 ms.
    const values = Array.from({ length: 20 }, (_, i) => 40 + i);
    const usual = usualOf(values, HRV)!;
    expect(usual.typical).toBeCloseTo(49.5);
    expect(usual.low).toBeCloseTo(percentile(values, 0.1));
    expect(usual.high).toBeCloseTo(percentile(values, 0.9));
    expect(usual.low).toBeCloseTo(41.9);
    expect(usual.high).toBeCloseTo(57.1);
    expect(usual.days).toBe(20);
  });

  it('isn’t stretched by one odd day', () => {
    const steady = Array.from({ length: 20 }, () => 55);
    const withAnOddNight = [...steady.slice(1), 20];
    expect(usualOf(withAnOddNight, HRV)!.low).toBeCloseTo(usualOf(steady, HRV)!.low);
  });

  it('is never narrower than the metric’s minimum width, widened around the typical value', () => {
    const usual = usualOf(
      Array.from({ length: 20 }, () => 55),
      HRV,
    )!;
    expect(usual.low).toBe(52);
    expect(usual.high).toBe(58);
    const steps = usualOf(
      Array.from({ length: 20 }, () => 8000),
      usualSpec('steps')!,
    )!;
    expect([steps.low, steps.high]).toEqual([7500, 8500]);
  });

  it('has none for a metric measured now and then', () => {
    expect(usualSpec('vo2max')).toBeNull();
    expect(usualSpec('hr_recovery_bpm')).toBeNull();
    expect(usualSpec('hrv_sdnn_ms')).not.toBeNull();
  });
});

describe('the usual for a day', () => {
  const series = (length: number, fill: (i: number) => number | null) =>
    Array.from({ length }, (_, i) => fill(i));

  it('leaves the day itself out, and anything more than 30 days before', () => {
    // 40 days: the first ten 100, then 50, today 90.
    const values = series(41, (i) => (i < 10 ? 100 : i === 40 ? 90 : 50));
    const { usual, days } = usualBefore(values, 40, HRV);
    expect(days).toBe(30);
    expect(usual!.typical).toBe(50);
    expect(usual!.high).toBe(53);
  });

  it('counts only the days with a reading -- a missing day is never 0', () => {
    const values = series(31, (i) => (i % 2 === 0 ? 50 : null));
    const { usual, days } = usualBefore(values, 30, HRV);
    expect(days).toBe(15);
    expect(usual!.low).toBe(47);
  });

  it('is still being learned with fewer than 14 readings', () => {
    const values = series(31, (i) => (i >= 20 ? 50 : null));
    expect(usualBefore(values, 30, HRV)).toEqual({ usual: null, days: 10 });
  });

  it('counts only readings from the day’s own source, so a new device learns its own', () => {
    const values = series(31, () => 50);
    const sources = Array.from({ length: 31 }, (_, i) => (i >= 25 ? 'oura' : 'apple_health'));
    expect(usualBefore(values, 30, HRV, sources)).toEqual({ usual: null, days: 5 });
    expect(usualBefore(values, 24, HRV, sources).days).toBe(24);
  });
});

describe('where a figure sits', () => {
  const usual = { typical: 58, low: 52.4, high: 64.4, days: 30 };

  it('is within, above or below its usual', () => {
    expect(standingOf(58, usual, HRV)).toBe('within');
    expect(standingOf(70, usual, HRV)).toBe('above');
    expect(standingOf(45, usual, HRV)).toBe('below');
    expect(STANDING_SHORT.above).toBe('Above usual');
  });

  it('compares the figure and its range as they read, so 64 is never above "52–64"', () => {
    expect(standingOf(64.3, usual, HRV)).toBe('within');
    expect(standingOf(64.6, usual, HRV)).toBe('above');
    expect(standingOf(51.6, usual, HRV)).toBe('within');
  });
});
