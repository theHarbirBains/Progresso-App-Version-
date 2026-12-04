import { isLiveRecord } from '../workouts/topSetSummary';
import { everydayExerciseName, shareDisplayNames, shareTitle } from './shareNames';

describe('everydayExerciseName', () => {
  it('is the name before its variation, without a closing parenthetical', () => {
    expect(everydayExerciseName('Lat Pulldown — Wide-Grip Straight Bar')).toBe('Lat Pulldown');
    expect(everydayExerciseName('T-Bar Row — Upper Handles (Pronated Grip)')).toBe('T-Bar Row');
    expect(everydayExerciseName('Machine Shoulder Press (Double Stack)')).toBe(
      'Machine Shoulder Press',
    );
    expect(everydayExerciseName('Hack Squat -- Narrow Stance')).toBe('Hack Squat');
    expect(everydayExerciseName('Bench Press')).toBe('Bench Press');
  });

  it('keeps a hyphen that belongs to the name', () => {
    expect(everydayExerciseName('Chest-Supported T-Bar Row')).toBe('Chest-Supported T-Bar Row');
    expect(everydayExerciseName('Pull-Up')).toBe('Pull-Up');
  });

  it('never leaves a name empty', () => {
    expect(everydayExerciseName('(Custom)')).toBe('(Custom)');
  });
});

describe('shareDisplayNames', () => {
  it("shows each exercise's everyday name", () => {
    expect(
      shareDisplayNames([
        'Seated Cable Row — Close-Grip V-Handle',
        'Machine Shoulder Press (Double Stack)',
        'Bench Press',
      ]),
    ).toEqual(['Seated Cable Row', 'Machine Shoulder Press', 'Bench Press']);
  });

  it('keeps what tells two apart where they would read the same', () => {
    expect(
      shareDisplayNames([
        'Lat Pulldown — Wide-Grip Straight Bar',
        'Lat Pulldown — Close-Grip V-Handle',
        'Bench Press',
      ]),
    ).toEqual([
      'Lat Pulldown — Wide-Grip Straight Bar',
      'Lat Pulldown — Close-Grip V-Handle',
      'Bench Press',
    ]);
    expect(shareDisplayNames(['Leg Press (Wide)', 'Leg Press (Narrow)'])).toEqual([
      'Leg Press (Wide)',
      'Leg Press (Narrow)',
    ]);
    expect(shareDisplayNames(['Leg Press (Plate Loaded)', 'Leg Press'])).toEqual([
      'Leg Press (Plate Loaded)',
      'Leg Press',
    ]);
  });
});

describe('shareTitle', () => {
  it("keeps the workout's own name", () => {
    expect(shareTitle('Shoulders & Arms', ['Shoulders'], false)).toBe('Shoulders & Arms');
  });

  it('says what a workout without a real name trained', () => {
    expect(shareTitle('Workout', ['Shoulders', 'Biceps', 'Triceps'], false)).toBe(
      'Shoulders, Biceps & Triceps',
    );
    expect(shareTitle('  ', ['Chest'], false)).toBe('Chest');
    expect(shareTitle('', [], true)).toBe('Cardio');
    expect(shareTitle('', [], false)).toBe('Workout');
  });
});

describe('isLiveRecord', () => {
  const records = {
    repPRs: [{ reps: 8, weightKg: 100, sourceSetId: 's1' }] as never,
    oneRepMax: { weightKg: 120, sourceSetId: 's3' } as never,
    record: null,
  };

  it("is a weighted set only when it's the true 1RM now -- never the best at another rep count", () => {
    expect(isLiveRecord({ id: 's3', reps: 1 }, 'weight_reps', records)).toBe(true);
    expect(isLiveRecord({ id: 's1', reps: 8 }, 'weight_reps', records)).toBe(false);
    expect(isLiveRecord({ id: 's2', reps: 8 }, 'weight_reps', records)).toBe(false);
  });

  it("is a bodyweight or timed set that's the most reps or the longest now", () => {
    const most = { repPRs: [], oneRepMax: null, record: { sourceSetId: 's9' } as never };
    expect(isLiveRecord({ id: 's9', reps: 20 }, 'bodyweight', most)).toBe(true);
    expect(isLiveRecord({ id: 's8', reps: null }, 'timed', most)).toBe(false);
  });
});
