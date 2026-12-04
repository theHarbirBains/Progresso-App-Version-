import type { SupabaseService } from '../supabase/supabase.service';
import { rankPeaksFor, RankPeaksService } from './rank-peaks';

interface QueuedResult {
  data: unknown;
  error: { message: string } | null;
}

/** Each table's reads answer in turn; every chain method returns the same builder. */
function createMockClient() {
  const queues = new Map<string, QueuedResult[]>();
  const queue = (table: string, result: QueuedResult) =>
    queues.set(table, [...(queues.get(table) ?? []), result]);
  const next = (table: string): QueuedResult => {
    const result = queues.get(table)?.shift();
    if (!result && table === 'user_blocks') return { data: [], error: null };
    if (!result) throw new Error(`No queued result for table "${table}"`);
    return result;
  };
  const from = jest.fn((table: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builder: any = {};
    for (const method of ['select', 'eq', 'in', 'or']) builder[method] = jest.fn(() => builder);
    builder.then = (onFulfilled: (r: QueuedResult) => unknown, onRejected?: () => unknown) =>
      Promise.resolve()
        .then(() => next(table))
        .then(onFulfilled, onRejected);
    return builder;
  });
  return { from, queue };
}

const ME = 'me';
const FRIEND = 'friend';
const QUIET = 'quiet';
const STRANGER = 'stranger';
const OPEN = 'open';
const BLOCKED = 'blocked';

/**
 * ME follows FRIEND and QUIET (accepted); STRANGER is private and unfollowed; OPEN is public;
 * BLOCKED blocked ME. QUIET hides their rank. Both reads of users and of follows get every row:
 * each takes the fields it needs.
 */
function queueWorld(client: ReturnType<typeof createMockClient>, peaks: unknown[]) {
  client.queue('user_blocks', { data: [{ blocker_id: BLOCKED, blocked_id: ME }], error: null });
  const follows = [FRIEND, QUIET].map((id, i) => ({
    id: `f${i}`,
    follower_id: ME,
    followee_id: id,
    status: 'accepted',
  }));
  client.queue('follows', { data: follows, error: null });
  client.queue('follows', { data: [], error: null });
  const users = [
    { id: FRIEND, profile_visibility: 'private', show_rank: true },
    { id: QUIET, profile_visibility: 'private', show_rank: false },
    { id: STRANGER, profile_visibility: 'private', show_rank: true },
    { id: OPEN, profile_visibility: 'public', show_rank: true },
    { id: BLOCKED, profile_visibility: 'public', show_rank: true },
  ];
  client.queue('users', { data: users, error: null });
  client.queue('users', { data: users, error: null });
  client.queue('rank_peaks', { data: peaks, error: null });
}

const asClient = (client: ReturnType<typeof createMockClient>) =>
  client as unknown as Parameters<typeof rankPeaksFor>[0];

describe('rankPeaksFor', () => {
  it("gives each frame only to someone whose rank the viewer may see -- as their profile's rank", async () => {
    const client = createMockClient();
    queueWorld(client, [
      { user_id: ME, peak_ap: 900 },
      { user_id: FRIEND, peak_ap: 4200 },
      { user_id: QUIET, peak_ap: 16000 },
      { user_id: STRANGER, peak_ap: 30000 },
      { user_id: BLOCKED, peak_ap: 7000 },
    ]);

    const peaks = await rankPeaksFor(asClient(client), ME, [
      ME,
      FRIEND,
      QUIET,
      STRANGER,
      OPEN,
      BLOCKED,
    ]);

    expect(Object.fromEntries(peaks)).toEqual({
      // Your own, always.
      [ME]: 900,
      // Someone you follow who shows their rank.
      [FRIEND]: 4200,
      // A public profile with nothing earned yet: Bronze, at 0.
      [OPEN]: 0,
    });
    // Never someone hiding their rank, a private stranger, or anyone blocked either way.
  });

  it('is no frames at all when they cannot be read -- never a list that fails', async () => {
    const client = createMockClient();
    queueWorld(client, []);
    // The peaks' read fails.
    client.queue('rank_peaks', { data: null, error: { message: 'down' } });
    // Drop the good answer queued by queueWorld, so the failure is what's read.
    await client.from('rank_peaks');

    const peaks = await rankPeaksFor(asClient(client), ME, [ME, FRIEND]);

    expect(peaks.size).toBe(0);
  });

  it('reads nothing for nobody', async () => {
    const client = createMockClient();
    expect((await rankPeaksFor(asClient(client), ME, [])).size).toBe(0);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('is a provider for the services that list people', async () => {
    const client = createMockClient();
    queueWorld(client, [{ user_id: FRIEND, peak_ap: 4200 }]);
    const service = new RankPeaksService({ getClient: () => client } as unknown as SupabaseService);

    expect(Object.fromEntries(await service.forViewer(ME, [FRIEND]))).toEqual({ [FRIEND]: 4200 });
  });
});
