import { toProfileTraining, type TrainingFiguresRow } from './training-figures';

const row = (extra: Partial<TrainingFiguresRow> = {}): TrainingFiguresRow => ({
  this_week_workouts: 0,
  this_week_sets: 0,
  this_week_volume_kg: 0,
  total_sets: 0,
  plain_minutes: 0,
  cardio_workouts: [],
  muscle_groups: [],
  ...extra,
});

/** Sets every five minutes from `from` to `to` (ISO, inclusive). */
function everyFive(from: string, to: string): string[] {
  const times: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += 5 * 60_000) {
    times.push(new Date(at).toISOString());
  }
  return times;
}

describe('toProfileTraining', () => {
  it('reads the figures, numbers given as text included', () => {
    expect(
      toProfileTraining(
        row({
          this_week_workouts: 3,
          this_week_sets: 42,
          this_week_volume_kg: '10250.5',
          total_sets: 1200,
          plain_minutes: '3000',
          muscle_groups: [
            { group: 'back', sets: '410' },
            { group: 'chest', sets: 390 },
          ],
          best_month: { month: '2026-10', workouts: '14' },
        }),
      ),
    ).toEqual({
      thisWeek: { workouts: 3, sets: 42, volumeKg: 10250.5 },
      totalSets: 1200,
      totalMinutes: 3000,
      muscleGroups: [
        { group: 'back', sets: 410 },
        { group: 'chest', sets: 390 },
      ],
      bestMonth: { month: '2026-10', workouts: 14 },
    });
    // None yet, or a database from before the month was named.
    expect(toProfileTraining(row({ best_month: null })).bestMonth).toBeNull();
    expect(toProfileTraining(row()).bestMonth).toBeNull();
  });

  it("counts a workout with cardio at its total time, as the app does (CLAUDE.md's examples)", () => {
    // An hour with 25 minutes on the treadmill within it: 35 of lifting -- an hour in all.
    const hour = {
      performed_at: '2026-11-01T10:00:00Z',
      completed_at: '2026-11-01T11:00:00Z',
      cardio_seconds: 25 * 60,
      has_strength: true,
      set_times: everyFive('2026-11-01T10:25:00Z', '2026-11-01T11:00:00Z'),
    };
    // 40 minutes of lifting in a 48-minute workout, an hour of treadmill typed in: 1h 40m.
    const longRun = {
      performed_at: '2026-11-02T10:00:00Z',
      completed_at: '2026-11-02T10:48:00Z',
      cardio_seconds: 3600,
      has_strength: true,
      set_times: everyFive('2026-11-02T10:04:00Z', '2026-11-02T10:44:00Z'),
    };
    // Cardio alone: its cardio's time.
    const cardioOnly = {
      performed_at: '2026-11-03T10:00:00Z',
      completed_at: '2026-11-03T10:31:00Z',
      cardio_seconds: 1800,
      has_strength: false,
      set_times: [],
    };
    expect(toProfileTraining(row({ cardio_workouts: [hour] })).totalMinutes).toBe(60);
    expect(toProfileTraining(row({ cardio_workouts: [longRun] })).totalMinutes).toBe(100);
    expect(toProfileTraining(row({ cardio_workouts: [cardioOnly] })).totalMinutes).toBe(30);
    expect(
      toProfileTraining(row({ plain_minutes: 45, cardio_workouts: [hour, longRun, cardioOnly] }))
        .totalMinutes,
    ).toBe(45 + 60 + 100 + 30);
  });
});
