import { anythingRead, figuresFor, steadinessWhen } from './iphoneHealthFigures';
import { IPHONE_DAYS, type IPhoneHealthRead } from './iphoneHealthRead';

const NOW = new Date(2026, 11, 4, 14, 0);

function series(fill: (daysAgo: number) => number | null): (number | null)[] {
  return Array.from({ length: IPHONE_DAYS }, (_, i) => fill(IPHONE_DAYS - 1 - i));
}

function read(overrides: Partial<IPhoneHealthRead['days']> = {}): IPhoneHealthRead {
  const nothing = series(() => null);
  return {
    days: {
      steps: nothing,
      distanceKm: nothing,
      flights: nothing,
      walkingSpeedKmh: nothing,
      asymmetryPct: nothing,
      doubleSupportPct: nothing,
      ...overrides,
    },
    hours: { steps: [0, 100, 300], distanceKm: [0, 0.1, 0.2], flights: [0, 1, 0] },
    steadiness: null,
  };
}

describe('iPhone-only Health’s figures', () => {
  it('compares today’s steps with your typical day once there’s a usual, its hours charted', () => {
    const figures = figuresFor(
      'steps',
      'day',
      read({ steps: series((d) => (d === 0 ? 8640 : 8000)) }),
      NOW,
    );
    expect(figures.value).toBe(8640);
    expect(figures.ratio).toBeCloseTo(1.08);
    expect(figures.ratioLabel).toBe('of your typical day');
    expect(figures.change).toEqual({ direction: 'up', text: '640 more than your typical day' });
    expect(figures.chart).toEqual([0, 100, 300]);
    expect(figures.axis[2]).toBe('Now');
  });

  it('a count part way through the day is against the typical day, never "below your usual"', () => {
    const figures = figuresFor(
      'steps',
      'day',
      read({ steps: series((d) => (d === 0 ? 2000 : 8000)) }),
      NOW,
    );
    expect(figures.change).toEqual({
      direction: 'down',
      text: '6,000 fewer than your typical day',
    });
    expect(figures.change?.text).not.toMatch(/usual/);
  });

  it('compares with the 7-day average while the usual is learned (under 14 days)', () => {
    const figures = figuresFor(
      'steps',
      'day',
      read({ steps: series((d) => (d === 0 ? 8640 : d <= 10 ? 8000 : null)) }),
      NOW,
    );
    expect(figures.ratioLabel).toBe('of your 7-day average');
    expect(figures.change).toEqual({ direction: 'up', text: '640 more than your 7-day average' });
  });

  it('gives a week’s daily average and total, against the 7 days before as a share', () => {
    const figures = figuresFor(
      'steps',
      'week',
      read({ steps: series((d) => (d < 7 ? 9000 : 10000)) }),
      NOW,
    );
    expect(figures.value).toBe(9000);
    expect(figures.total).toBe(63000);
    expect(figures.chart).toHaveLength(7);
    expect(figures.change).toEqual({ direction: 'down', text: '10% fewer than the 7 days before' });
    expect(figures.axis[2]).toBe('Today');
    // Its days drawn over your usual range.
    // Typical 10,000: at least 1,000 wide around it, so the top is 10,500.
    expect(figures.band).toEqual([9000, 10500]);
  });

  it('averages only the days with a figure -- a day with nothing is never 0', () => {
    const figures = figuresFor(
      'walkingSpeed',
      'month',
      read({ walkingSpeedKmh: series((d) => (d % 2 === 0 ? 4.8 : null)) }),
      NOW,
    );
    expect(figures.value).toBeCloseTo(4.8);
    expect(figures.chart.filter((v) => v === null).length).toBeGreaterThan(0);
  });

  it('says why a figure is missing, and doesn’t compare it', () => {
    const today = figuresFor('asymmetry', 'day', read(), NOW);
    expect(today.value).toBeNull();
    expect(today.change).toBeNull();
    expect(today.missing).toBe('Not measured yet today');
    expect(figuresFor('steps', 'day', read(), NOW).missing).toBe('Nothing counted yet today');
    expect(figuresFor('doubleSupport', 'week', read(), NOW).missing).toMatch(/walking/);
  });

  it('reads today’s walking against your usual range, never good or bad', () => {
    const figures = figuresFor(
      'walkingSpeed',
      'day',
      read({ walkingSpeedKmh: series((d) => (d === 0 ? 5.1 : 4.8)) }),
      NOW,
    );
    // Every day 4.8: the range is widened to its minimum width (0.2 km/h) around it.
    expect(figures.change).toEqual({ direction: 'up', text: 'Above your usual · 4.7–4.9 km/h' });
    const level = figuresFor(
      'doubleSupport',
      'day',
      read({ doubleSupportPct: series(() => 27.4) }),
      NOW,
    );
    expect(level.change).toEqual({ direction: 'same', text: 'Within your usual · 26.4–28.4%' });
  });

  it('words a mobility change in its unit against the 7 days before while the usual is learned', () => {
    const figures = figuresFor(
      'walkingSpeed',
      'day',
      read({ walkingSpeedKmh: series((d) => (d === 0 ? 5.1 : d <= 8 ? 4.8 : null)) }),
      NOW,
    );
    expect(figures.change).toEqual({ direction: 'up', text: '0.3 km/h above your 7-day average' });
    expect(figures.band).toBeUndefined();
  });

  it('knows when nothing came back at all', () => {
    expect(anythingRead(read())).toBe(false);
    expect(anythingRead(read({ flights: series((d) => (d === 3 ? 4 : null)) }))).toBe(true);
    expect(anythingRead({ ...read(), steadiness: { pct: 92, at: NOW } })).toBe(true);
  });

  it('says when steadiness was worked out', () => {
    expect(steadinessWhen(new Date(2026, 11, 4, 8), NOW)).toBe('Worked out today');
    expect(steadinessWhen(new Date(2026, 11, 3, 8), NOW)).toBe('Worked out yesterday');
    expect(steadinessWhen(new Date(2026, 10, 20, 8), NOW)).toBe('Worked out Nov 20');
  });
});
