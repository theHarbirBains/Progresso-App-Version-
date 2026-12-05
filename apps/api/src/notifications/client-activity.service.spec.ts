import type { SupabaseService } from '../supabase/supabase.service';
import { ClientActivityService } from './client-activity.service';
import type { SocialPushService } from './social-push.service';

const CLIENT = '11111111-1111-4111-8111-111111111111';
const TRAINER = '22222222-2222-4222-8222-222222222222';
const OTHER_TRAINER = '33333333-3333-4333-8333-333333333333';
const WORKOUT = '44444444-4444-4444-8444-444444444444';
const GROUP = '55555555-5555-4555-8555-555555555555';

type Tables = Record<string, unknown>;

/** A Supabase client whose every read of a table answers with that table's rows. */
function setup(tables: Tables) {
  const from = jest.fn((table: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = {};
    for (const method of ['select', 'eq', 'is', 'not', 'in', 'gt', 'limit']) {
      b[method] = jest.fn(() => b);
    }
    const result = () => ({ data: tables[table] ?? null, error: null });
    b.maybeSingle = jest.fn(async () => result());
    b.then = (ok: (r: unknown) => unknown) => Promise.resolve(result()).then(ok);
    return b;
  });
  const push = { record: jest.fn(async () => undefined) };
  const service = new ClientActivityService(
    { getClient: () => ({ from }) } as unknown as SupabaseService,
    push as unknown as SocialPushService,
  );
  return { service, push };
}

const finished = {
  id: WORKOUT,
  user_id: CLIENT,
  completed_at: '2026-12-05T10:00:00Z',
  deleted_at: null,
  logged_by: null,
  group_id: null,
};

const base: Tables = {
  workouts: finished,
  // Two sets of one exercise, one of them unilateral (both sides): two sets.
  sets: [
    { workout_exercise_id: 'we1', set_index: 0 },
    { workout_exercise_id: 'we1', set_index: 1 },
    { workout_exercise_id: 'we1', set_index: 1 },
  ],
  workout_cardio: [],
  trainer_clients: [{ trainer_id: TRAINER }, { trainer_id: OTHER_TRAINER }],
  // Only TRAINER's subscription is active.
  subscriptions: [{ user_id: TRAINER }],
  workout_group_members: [],
};

describe('ClientActivityService', () => {
  it("tells each trainer with an active subscription about a client's finished workout", async () => {
    const { service, push } = setup(base);
    await expect(service.workoutFinished(CLIENT, WORKOUT)).resolves.toEqual({ notified: 1 });
    expect(push.record).toHaveBeenCalledWith({
      type: 'client_workout',
      recipientId: TRAINER,
      actorId: CLIENT,
      workoutId: WORKOUT,
      sets: 2,
    });
  });

  it("tells nobody of someone else's workout, one unfinished or deleted, or one a trainer logged", async () => {
    for (const workout of [
      { ...finished, user_id: OTHER_TRAINER },
      { ...finished, completed_at: null },
      { ...finished, deleted_at: '2026-12-05T11:00:00Z' },
      { ...finished, logged_by: TRAINER },
      null,
    ]) {
      const { service, push } = setup({ ...base, workouts: workout });
      await expect(service.workoutFinished(CLIENT, WORKOUT)).resolves.toEqual({ notified: 0 });
      expect(push.record).not.toHaveBeenCalled();
    }
  });

  it('tells nobody of a workout with nothing in it, but does of cardio alone', async () => {
    const empty = setup({ ...base, sets: [] });
    await expect(empty.service.workoutFinished(CLIENT, WORKOUT)).resolves.toEqual({ notified: 0 });
    const cardio = setup({ ...base, sets: [], workout_cardio: [{ id: 'c1' }] });
    await expect(cardio.service.workoutFinished(CLIENT, WORKOUT)).resolves.toEqual({
      notified: 1,
    });
  });

  it('never tells a trainer who was in the group the workout was done in', async () => {
    const { service, push } = setup({
      ...base,
      workouts: { ...finished, group_id: GROUP },
      workout_group_members: [{ user_id: TRAINER }, { user_id: CLIENT }],
    });
    await expect(service.workoutFinished(CLIENT, WORKOUT)).resolves.toEqual({ notified: 0 });
    expect(push.record).not.toHaveBeenCalled();
  });

  it('ignores an id that is not one, and never fails the caller', async () => {
    const { service } = setup(base);
    await expect(service.workoutFinished(CLIENT, 'nope')).resolves.toEqual({ notified: 0 });
    const broken = new ClientActivityService(
      {
        getClient: () => {
          throw new Error('down');
        },
      } as unknown as SupabaseService,
      { record: jest.fn() } as unknown as SocialPushService,
    );
    await expect(broken.workoutFinished(CLIENT, WORKOUT)).resolves.toEqual({ notified: 0 });
  });
});
