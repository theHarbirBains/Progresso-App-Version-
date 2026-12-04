import { feedCardWorkout } from './feedCardWorkout';
import type { FeedItem } from './feedQueries';
import type { FriendsFeedItem } from '../lib/feedApi';

const base = {
  id: 'w1',
  name: 'Tuesday',
  splitDayName: 'Push',
  muscleGroups: ['chest'],
  durationMinutes: 52,
  exerciseCount: 4,
  completedSetCount: 12,
  totalVolumeKg: 4200,
  completedExerciseCount: 4,
  topSets: [],
};

describe('feedCardWorkout', () => {
  it("shows yours by its split day's name, with only what the card shows", () => {
    const card = feedCardWorkout({
      ...base,
      performedAt: '2026-12-01T10:00:00Z',
      completedAt: '2026-12-01T11:00:00Z',
      workoutSplitDayId: 'd1',
      cardio: [],
      totalMinutes: 60,
    } as unknown as FeedItem['workout']);
    expect(card).toEqual({
      id: 'w1',
      name: 'Push',
      muscleGroups: ['chest'],
      durationMinutes: 52,
      completedExerciseCount: 4,
      completedSetCount: 12,
      topSets: [],
      cardio: [],
      totalMinutes: 60,
    });
  });

  it("takes a friend's total time from an older API's activeMinutes, its own name with no day", () => {
    const friend = (extra: Partial<FriendsFeedItem['workout']>) =>
      feedCardWorkout({ ...base, splitDayName: null, ...extra } as FriendsFeedItem['workout']);
    expect(friend({ activeMinutes: 45 })).toMatchObject({ name: 'Tuesday', totalMinutes: 45 });
    expect(friend({ totalMinutes: 50, activeMinutes: 45 }).totalMinutes).toBe(50);
    expect(friend({}).totalMinutes).toBeNull();
  });
});
