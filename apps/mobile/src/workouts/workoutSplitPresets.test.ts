import { WORKOUT_SPLIT_PRESETS } from './workoutSplitPresets';

describe('WORKOUT_SPLIT_PRESETS', () => {
  it('counts the adductors as legs: every day that trains the legs trains them too', () => {
    const legDays = WORKOUT_SPLIT_PRESETS.flatMap((preset) => preset.days).filter((day) =>
      day.muscleGroups.includes('quads'),
    );
    expect(legDays.length).toBeGreaterThan(0);
    for (const day of legDays) expect(day.muscleGroups).toContain('adductors');
  });
});
