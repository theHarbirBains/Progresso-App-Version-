import { announceWorkoutFinished } from './notificationsApi';
import { request } from './apiClient';

jest.mock('./apiClient', () => ({ request: jest.fn() }));

describe('announceWorkoutFinished', () => {
  it('tells the server a workout of yours finished, for your trainers -- and never throws', async () => {
    jest.mocked(request).mockRejectedValueOnce(new Error('Not found'));
    expect(() => announceWorkoutFinished('token', 'w1')).not.toThrow();
    expect(request).toHaveBeenCalledWith('/api/v1/notifications/workout-finished', 'token', {
      method: 'POST',
      body: JSON.stringify({ workoutId: 'w1' }),
    });
    await Promise.resolve();
  });

  it('asks nothing signed out', () => {
    jest.mocked(request).mockClear();
    announceWorkoutFinished(undefined, 'w1');
    expect(request).not.toHaveBeenCalled();
  });
});
