import type { ShareCardData } from './shareCardData';
import {
  isShareTemplateId,
  SHARE_TEMPLATES,
  spotlightHeadline,
  templateStats,
} from './shareTemplates';

const data = (overrides: Partial<ShareCardData> = {}): ShareCardData => ({
  workoutName: 'Push Day',
  title: 'Push Day',
  performedAt: '2026-01-01T10:00:00Z',
  musclesTrained: 'Chest',
  durationMinutes: 41,
  cardio: [],
  cardioSeconds: 0,
  exerciseCount: 1,
  totalSets: 1,
  totalReps: 5,
  totalVolumeKg: 578.33,
  recordCount: 0,
  topSets: [],
  ...overrides,
});

describe('share templates', () => {
  it('are Top Sets at the front, then his four references, in that order', () => {
    expect(SHARE_TEMPLATES.map((t) => t.name)).toEqual([
      'Top Sets',
      'Spotlight',
      'Band',
      'Stack',
      'Footer',
    ]);
    expect(isShareTemplateId('band')).toBe(true);
    expect(isShareTemplateId('poster')).toBe(false);
  });

  it("show each reference's figures, in its order, in the person's unit", () => {
    const values = (template: Parameters<typeof templateStats>[0], unit: 'kg' | 'lb') =>
      templateStats(template, data(), unit).map((stat) => `${stat.label}: ${stat.value}`);
    expect(values('band', 'lb')).toEqual([
      'Weight Lifted: 1,275 lb',
      'Reps Logged: 5 reps',
      'Sets Logged: 1 set',
    ]);
    expect(values('stack', 'lb')).toEqual([
      'Weight Lifted: 1,275 lb',
      'Reps Logged: 5 reps',
      'Sets Logged: 1 set',
      'Workout Time: 41 min',
    ]);
    expect(values('footer', 'kg')).toEqual([
      'Weight Lifted: 578 kg',
      'Workout Time: 41 min',
      'Reps Logged: 5 reps',
      'Sets Logged: 1 set',
    ]);
  });

  it('fill a figure a workout has not got with the next -- never a 0 or a duration not logged', () => {
    const cardioOnly = data({
      totalVolumeKg: 0,
      totalReps: 0,
      totalSets: 0,
      durationMinutes: null,
      cardioSeconds: 1800,
    });
    expect(templateStats('footer', cardioOnly, 'lb').map((stat) => stat.key)).toEqual(['cardio']);
  });

  it('puts one figure in Spotlight: the weight lifted, else what the workout did', () => {
    expect(spotlightHeadline(data(), 'lb')).toEqual({ figure: '1,275', words: 'pounds lifted' });
    expect(spotlightHeadline(data(), 'kg')).toEqual({ figure: '578', words: 'kilograms lifted' });
    expect(spotlightHeadline(data({ totalVolumeKg: 0, totalReps: 40 }), 'lb')).toEqual({
      figure: '40',
      words: 'reps logged',
    });
    expect(
      spotlightHeadline(data({ totalVolumeKg: 0, totalReps: 0, cardioSeconds: 2700 }), 'lb'),
    ).toEqual({ figure: '45', words: 'minutes of cardio' });
  });
});
