import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import type { FollowsService, FollowUserSummary } from '../follows/follows.service';
import type { SupabaseService } from '../supabase/supabase.service';
import { LeaderboardService } from './leaderboard.service';

interface QueuedResult {
  data: unknown;
  error: { message: string } | null;
}

const CHAIN = ['select', 'eq', 'in', 'or', 'order', 'limit'] as const;

/** Per-table FIFO results, and every rpc call. */
function createMockClient() {
  const queues = new Map<string, QueuedResult[]>();
  const queue = (key: string, result: QueuedResult) =>
    queues.set(key, [...(queues.get(key) ?? []), result]);
  const next = (key: string): QueuedResult => {
    const result = queues.get(key)?.shift();
    if (!result) throw new Error(`No queued result for "${key}"`);
    return result;
  };
  const builder = (table: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = {};
    for (const method of CHAIN) b[method] = jest.fn(() => b);
    b.maybeSingle = jest.fn(async () => next(table));
    b.then = (ok: (r: QueuedResult) => unknown, fail?: (e: unknown) => unknown) =>
      Promise.resolve(next(table)).then(ok, fail);
    return b;
  };
  const from = jest.fn((table: string) => builder(table));
  const rpc = jest.fn(async (name: string) => next(`rpc:${name}`));
  return { from, rpc, queue };
}

const ME = 'me-id';
const SAM = 'sam-id';
const JO = 'jo-id';
const BLOCKED = 'blocked-id';
const QUIET = 'quiet-id';

const person = (id: string, displayName: string): FollowUserSummary => ({
  id,
  username: displayName.toLowerCase(),
  displayName,
  avatarUrl: null,
});

function serviceWith(client: ReturnType<typeof createMockClient>) {
  const supabaseService = { getClient: () => client } as unknown as SupabaseService;
  const followsService = {
    getUserSummaries: jest.fn(
      async (ids: string[]) =>
        new Map(
          ids.map((id) => [
            id,
            person(id, { [ME]: 'Me', [SAM]: 'Sam', [JO]: 'Jo', [QUIET]: 'Quiet' }[id] ?? id),
          ]),
        ),
    ),
  } as unknown as FollowsService;
  return new LeaderboardService(supabaseService, followsService);
}

/** You follow Sam, Jo, Quiet and someone blocked; your zone is Toronto. */
function queuePeople(client: ReturnType<typeof createMockClient>) {
  client.queue('follows', {
    data: [
      { followee_id: SAM },
      { followee_id: JO },
      { followee_id: QUIET },
      { followee_id: BLOCKED },
    ],
    error: null,
  });
  client.queue('user_blocks', { data: [{ blocker_id: BLOCKED, blocked_id: ME }], error: null });
  client.queue('users', { data: { time_zone: 'America/Toronto' }, error: null });
}

describe('LeaderboardService', () => {
  it('ranks you and the people you follow -- never anyone blocked -- the most first, a tie sharing a place', async () => {
    const client = createMockClient();
    queuePeople(client);
    client.queue('rpc:leaderboard_figures', {
      data: [
        { user_id: ME, value: '41900', shows_rank: true },
        { user_id: SAM, value: 48210, shows_rank: true },
        { user_id: JO, value: 41900, shows_rank: true },
        { user_id: QUIET, value: 0, shows_rank: false },
      ],
      error: null,
    });

    const board = await serviceWith(client).board(ME, 'volume', 'month');

    expect(client.rpc).toHaveBeenCalledWith('leaderboard_figures', {
      p_people: [ME, SAM, JO, QUIET],
      p_viewer: ME,
      p_metric: 'volume',
      p_this_month: true,
      p_zone: 'America/Toronto',
      p_muscle: null,
    });
    expect(board).toEqual({
      metric: 'volume',
      period: 'month',
      muscle: null,
      entries: [
        { place: 1, user: person(SAM, 'Sam'), value: 48210, isYou: false },
        // A tie shares a place, then goes by name.
        { place: 2, user: person(JO, 'Jo'), value: 41900, isYou: false },
        { place: 2, user: person(ME, 'Me'), value: 41900, isYou: true },
        // Hiding a rank keeps no one off a workout board.
        { place: 4, user: person(QUIET, 'Quiet'), value: 0, isYou: false },
      ],
    });
  });

  it('leaves anyone hiding their rank off the Rank board -- you always on yours -- and Rank is lifetime', async () => {
    const client = createMockClient();
    queuePeople(client);
    client.queue('rpc:leaderboard_figures', {
      data: [
        { user_id: ME, value: 75, shows_rank: false },
        { user_id: SAM, value: 2250, shows_rank: true },
        { user_id: QUIET, value: 9000, shows_rank: false },
      ],
      error: null,
    });

    const board = await serviceWith(client).board(ME, 'ap', 'month');

    expect(client.rpc).toHaveBeenCalledWith(
      'leaderboard_figures',
      expect.objectContaining({ p_metric: 'ap', p_this_month: false }),
    );
    expect(board.period).toBe('all');
    expect(board.entries.map((entry) => [entry.place, entry.user.id])).toEqual([
      [1, SAM],
      [2, ME],
    ]);
  });

  it('ranks one muscle group, which it needs to be told', async () => {
    const client = createMockClient();
    queuePeople(client);
    client.queue('rpc:leaderboard_figures', {
      data: [{ user_id: ME, value: 12, shows_rank: true }],
      error: null,
    });

    const board = await serviceWith(client).board(ME, 'muscle', 'all', 'chest');

    expect(client.rpc).toHaveBeenCalledWith(
      'leaderboard_figures',
      expect.objectContaining({ p_metric: 'muscle', p_muscle: 'chest', p_this_month: false }),
    );
    expect(board).toMatchObject({ metric: 'muscle', period: 'all', muscle: 'chest' });
    await expect(serviceWith(createMockClient()).board(ME, 'muscle', 'all')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('is just you when you follow nobody, in your zone or UTC', async () => {
    const client = createMockClient();
    client.queue('follows', { data: [], error: null });
    client.queue('user_blocks', { data: [], error: null });
    client.queue('users', { data: null, error: null });
    client.queue('rpc:leaderboard_figures', {
      data: [{ user_id: ME, value: 3, shows_rank: true }],
      error: null,
    });

    const board = await serviceWith(client).board(ME, 'workouts', 'all');

    expect(client.rpc).toHaveBeenCalledWith(
      'leaderboard_figures',
      expect.objectContaining({ p_people: [ME], p_zone: 'UTC' }),
    );
    expect(board.entries).toEqual([{ place: 1, user: person(ME, 'Me'), value: 3, isYou: true }]);
  });

  it("says so when the figures can't be read", async () => {
    const client = createMockClient();
    queuePeople(client);
    client.queue('rpc:leaderboard_figures', { data: null, error: { message: 'boom' } });

    await expect(serviceWith(client).board(ME, 'sets', 'month')).rejects.toThrow(
      InternalServerErrorException,
    );
  });
});
