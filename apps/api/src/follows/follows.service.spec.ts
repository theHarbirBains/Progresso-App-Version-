import {
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { SupabaseService } from '../supabase/supabase.service';
import type { SocialPushService } from '../notifications/social-push.service';
import type { RankPeaksService } from '../social/rank-peaks';
import { FollowsService } from './follows.service';

interface QueuedResult {
  data: unknown;
  error: { code?: string; message: string } | null;
}

const CHAIN_METHODS = [
  'select',
  'eq',
  'in',
  'ilike',
  'neq',
  'gte',
  'is',
  'not',
  'or',
  'order',
  'limit',
  'insert',
  'update',
  'delete',
] as const;

/**
 * A generic Supabase query-builder mock, scoped to this spec file: every
 * chain method (`.eq`, `.select`, ...) returns the same builder, and the
 * builder resolves -- whether awaited directly or terminated with
 * `.maybeSingle()` -- to the next queued result for that table, in call
 * order. This is used instead of the exact-shape mocks users.service.spec.ts
 * / equipment-profiles.service.spec.ts hand-roll because FollowsService's
 * methods chain many different combinations of the same handful of
 * PostgREST methods; asserting the exact chain shape isn't this service's
 * interesting behavior the way it is for those two (see the request-body
 * assertions below, which still check the arguments that matter).
 */
function createMockClient() {
  const queues = new Map<string, QueuedResult[]>();
  const calls: { table: string; method: string; args: unknown[] }[] = [];

  function queue(table: string, result: QueuedResult) {
    const existing = queues.get(table) ?? [];
    existing.push(result);
    queues.set(table, existing);
  }

  function nextResult(table: string): QueuedResult {
    const list = queues.get(table);
    const result = list?.shift();
    // No blocks unless a test queues some.
    if (!result && table === 'user_blocks') return { data: [], error: null };
    if (!result) throw new Error(`No queued result for table "${table}"`);
    return result;
  }

  function makeBuilder(table: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builder: any = {};
    for (const method of CHAIN_METHODS) {
      builder[method] = jest.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      });
    }
    builder.maybeSingle = jest.fn(() => Promise.resolve(nextResult(table)));
    builder.then = (
      onFulfilled: (r: QueuedResult) => unknown,
      onRejected?: (e: unknown) => unknown,
    ) => Promise.resolve(nextResult(table)).then(onFulfilled, onRejected);
    return builder;
  }

  const from = jest.fn((table: string) => makeBuilder(table));
  return { from, queue, calls };
}

function serviceWith(client: ReturnType<typeof createMockClient>): FollowsService {
  const supabaseService = { getClient: () => client } as unknown as SupabaseService;
  return new FollowsService(supabaseService);
}

describe('FollowsService', () => {
  describe('sendRequest', () => {
    it('rejects following yourself before touching the database', async () => {
      const client = createMockClient();
      const service = serviceWith(client);

      await expect(service.sendRequest('user-1', 'user-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(client.from).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the target user does not exist', async () => {
      const client = createMockClient();
      client.queue('users', { data: null, error: null });
      const service = serviceWith(client);

      await expect(service.sendRequest('user-1', 'missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('treats someone with no account (a tracked client, a guest) as no one', async () => {
      const client = createMockClient();
      // They never finished signing up, so the account lookup finds no one.
      client.queue('users', { data: null, error: null });
      const service = serviceWith(client);

      await expect(service.sendRequest('user-1', 'placeholder')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(client.calls).toContainEqual({
        table: 'users',
        method: 'not',
        args: ['onboarding_completed_at', 'is', null],
      });
    });

    it('creates a pending request when none exists yet', async () => {
      const client = createMockClient();
      client.queue('users', { data: { id: 'user-2' }, error: null });
      client.queue('follows', { data: null, error: null }); // no existing row
      client.queue('follows', { data: null, error: null }); // insert result
      const service = serviceWith(client);

      const result = await service.sendRequest('user-1', 'user-2');

      expect(result).toEqual({ status: 'pending' });
      const insertCall = client.calls.find((c) => c.table === 'follows' && c.method === 'insert');
      expect(insertCall?.args[0]).toEqual({
        follower_id: 'user-1',
        followee_id: 'user-2',
        status: 'pending',
      });
    });

    it('pushes the request to the person it is for', async () => {
      const client = createMockClient();
      client.queue('users', { data: { id: 'user-2' }, error: null });
      client.queue('follows', { data: null, error: null });
      client.queue('follows', { data: { id: 'f-1', status: 'pending' }, error: null });
      const push = { record: jest.fn().mockResolvedValue(undefined) };
      const service = new FollowsService(
        { getClient: () => client } as unknown as SupabaseService,
        push as unknown as SocialPushService,
      );

      await service.sendRequest('user-1', 'user-2');
      await new Promise((resolve) => setImmediate(resolve));

      expect(push.record).toHaveBeenCalledWith({
        type: 'follow_request',
        recipientId: 'user-2',
        actorId: 'user-1',
        followId: 'f-1',
      });
    });

    it('follows a public profile at once -- the database accepts it -- and tells them they have a new follower', async () => {
      const client = createMockClient();
      client.queue('users', { data: { id: 'user-2' }, error: null });
      client.queue('follows', { data: null, error: null }); // no existing row
      client.queue('follows', { data: { id: 'f-1', status: 'accepted' }, error: null }); // as written
      const push = { record: jest.fn().mockResolvedValue(undefined) };
      const service = new FollowsService(
        { getClient: () => client } as unknown as SupabaseService,
        push as unknown as SocialPushService,
      );

      await expect(service.sendRequest('user-1', 'user-2')).resolves.toEqual({
        status: 'accepted',
      });
      await new Promise((resolve) => setImmediate(resolve));

      expect(push.record).toHaveBeenCalledWith({
        type: 'new_follower',
        recipientId: 'user-2',
        actorId: 'user-1',
        followId: 'f-1',
      });
    });

    it('treats someone who blocked you as no one at all, and never writes a request', async () => {
      const client = createMockClient();
      client.queue('users', { data: { id: 'user-2' }, error: null });
      client.queue('user_blocks', {
        data: [{ blocker_id: 'user-2', blocked_id: 'user-1' }],
        error: null,
      });
      const service = serviceWith(client);

      await expect(service.sendRequest('user-1', 'user-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(client.calls.some((c) => c.method === 'insert')).toBe(false);
    });

    it('asks you to unblock someone before following them', async () => {
      const client = createMockClient();
      client.queue('users', { data: { id: 'user-2' }, error: null });
      client.queue('user_blocks', {
        data: [{ blocker_id: 'user-1', blocked_id: 'user-2' }],
        error: null,
      });
      const service = serviceWith(client);

      await expect(service.sendRequest('user-1', 'user-2')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(client.calls.some((c) => c.method === 'insert')).toBe(false);
    });

    it('is idempotent -- reports the existing status instead of erroring on a duplicate request', async () => {
      const client = createMockClient();
      client.queue('users', { data: { id: 'user-2' }, error: null });
      client.queue('follows', { data: { status: 'accepted' }, error: null });
      const service = serviceWith(client);

      await expect(service.sendRequest('user-1', 'user-2')).resolves.toEqual({
        status: 'accepted',
      });
    });
  });

  describe('respondToRequest', () => {
    it('throws NotFoundException when the request does not exist', async () => {
      const client = createMockClient();
      client.queue('follows', { data: null, error: null });
      const service = serviceWith(client);

      await expect(service.respondToRequest('user-2', 'follow-1', 'accept')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('only lets the recipient (followee) respond', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: { id: 'follow-1', followee_id: 'user-2', status: 'pending' },
        error: null,
      });
      const service = serviceWith(client);

      await expect(
        service.respondToRequest('someone-else', 'follow-1', 'accept'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects responding twice to the same request', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: { id: 'follow-1', followee_id: 'user-2', status: 'accepted' },
        error: null,
      });
      const service = serviceWith(client);

      await expect(service.respondToRequest('user-2', 'follow-1', 'accept')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('accepting sets status to accepted', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: { id: 'follow-1', followee_id: 'user-2', status: 'pending' },
        error: null,
      });
      client.queue('follows', { data: null, error: null }); // update result
      const service = serviceWith(client);

      await service.respondToRequest('user-2', 'follow-1', 'accept');

      const updateCall = client.calls.find((c) => c.table === 'follows' && c.method === 'update');
      expect((updateCall?.args[0] as { status: string }).status).toBe('accepted');
    });

    it('rejecting deletes the row instead of leaving a rejected record', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: { id: 'follow-1', followee_id: 'user-2', status: 'pending' },
        error: null,
      });
      client.queue('follows', { data: null, error: null }); // delete result
      const service = serviceWith(client);

      await service.respondToRequest('user-2', 'follow-1', 'reject');

      expect(client.calls.some((c) => c.table === 'follows' && c.method === 'delete')).toBe(true);
    });
  });

  describe('unfollow', () => {
    it('deletes the follow row and is a no-op error-wise if nothing matched', async () => {
      const client = createMockClient();
      client.queue('follows', { data: null, error: null });
      const service = serviceWith(client);

      await expect(service.unfollow('user-1', 'user-2')).resolves.toBeUndefined();
    });
  });

  describe('search', () => {
    it('finds only people with an account -- never a tracked client or a guest', async () => {
      const client = createMockClient();
      client.queue('users', { data: [], error: null });
      client.queue('users', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.search('user-1', 'john')).resolves.toEqual([]);
      // Both the username and the display-name search.
      expect(
        client.calls.filter(
          (c) =>
            c.table === 'users' &&
            c.method === 'not' &&
            c.args[0] === 'onboarding_completed_at' &&
            c.args[2] === null,
        ),
      ).toHaveLength(2);
    });

    it('excludes the caller and reports follow status per result', async () => {
      const client = createMockClient();
      client.queue('users', {
        data: [{ id: 'user-2', username: 'harbir', display_name: 'Harbir', avatar_url: null }],
        error: null,
      });
      client.queue('users', { data: [], error: null });
      client.queue('follows', {
        data: [{ followee_id: 'user-2', status: 'pending' }],
        error: null,
      });
      const service = serviceWith(client);

      const results = await service.search('user-1', 'harb');

      expect(results).toEqual([
        {
          user: { id: 'user-2', username: 'harbir', displayName: 'Harbir', avatarUrl: null },
          status: 'pending',
        },
      ]);
    });

    it('leaves out anyone you blocked or who blocked you', async () => {
      const client = createMockClient();
      client.queue('users', {
        data: [
          { id: 'user-2', username: 'blocked_one', display_name: null, avatar_url: null },
          { id: 'user-3', username: 'blocker_one', display_name: null, avatar_url: null },
          { id: 'user-4', username: 'fine_one', display_name: null, avatar_url: null },
        ],
        error: null,
      });
      client.queue('users', { data: [], error: null });
      client.queue('user_blocks', {
        data: [
          { blocker_id: 'user-1', blocked_id: 'user-2' },
          { blocker_id: 'user-3', blocked_id: 'user-1' },
        ],
        error: null,
      });
      client.queue('follows', { data: [], error: null });
      const service = serviceWith(client);

      const results = await service.search('user-1', 'one');

      expect(results.map((r) => r.user.id)).toEqual(['user-4']);
      const blockFilter = client.calls.find((c) => c.table === 'user_blocks' && c.method === 'or');
      expect(blockFilter?.args[0]).toBe('blocker_id.eq.user-1,blocked_id.eq.user-1');
    });

    it('returns an empty list without querying follow status when no user matches', async () => {
      const client = createMockClient();
      client.queue('users', { data: [], error: null });
      client.queue('users', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.search('user-1', 'nobody')).resolves.toEqual([]);
    });

    it('throws InternalServerErrorException when the query errors', async () => {
      const client = createMockClient();
      client.queue('users', { data: null, error: { message: 'connection lost' } });
      client.queue('users', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.search('user-1', 'harb')).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe('listNotifications', () => {
    it('merges pending requests and recently-accepted follows, newest first', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: [{ id: 'follow-1', follower_id: 'user-2', created_at: '2026-01-01T00:00:00Z' }],
        error: null,
      });
      client.queue('follows', {
        data: [{ id: 'follow-2', followee_id: 'user-3', responded_at: '2026-01-05T00:00:00Z' }],
        error: null,
      });
      // No new followers; and Jane, who asked, isn't followed back.
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('users', {
        data: [{ id: 'user-2', username: 'jane', display_name: 'Jane', avatar_url: null }],
        error: null,
      });
      client.queue('users', {
        data: [{ id: 'user-3', username: 'bob', display_name: 'Bob', avatar_url: null }],
        error: null,
      });
      // No recent workouts: no likes or comments to read.
      client.queue('workouts', { data: [], error: null });
      const service = serviceWith(client);

      const result = await service.listNotifications('user-1', { followers: true });

      expect(result).toEqual([
        {
          kind: 'accepted',
          followId: 'follow-2',
          at: '2026-01-05T00:00:00Z',
          user: { id: 'user-3', username: 'bob', displayName: 'Bob', avatarUrl: null },
        },
        {
          kind: 'request',
          followId: 'follow-1',
          at: '2026-01-01T00:00:00Z',
          user: { id: 'user-2', username: 'jane', displayName: 'Jane', avatarUrl: null },
          followingBack: 'none',
        },
      ]);
    });

    it('keeps a request you accepted as a new follower, saying whether you follow back', async () => {
      const client = createMockClient();
      // Jane is still asking -- and you already follow her; Bob and Ana you accepted.
      client.queue('follows', {
        data: [{ id: 'follow-1', follower_id: 'user-2', created_at: '2026-01-01T00:00:00Z' }],
        error: null,
      });
      client.queue('follows', { data: [], error: null });
      client.queue('follows', {
        data: [
          { id: 'follow-3', follower_id: 'user-3', responded_at: '2026-01-06T00:00:00Z' },
          { id: 'follow-4', follower_id: 'user-4', responded_at: '2026-01-04T00:00:00Z' },
        ],
        error: null,
      });
      client.queue('follows', {
        data: [
          { followee_id: 'user-2', status: 'accepted' },
          { followee_id: 'user-4', status: 'pending' },
        ],
        error: null,
      });
      client.queue('users', {
        data: [{ id: 'user-2', username: 'jane', display_name: 'Jane', avatar_url: null }],
        error: null,
      });
      client.queue('users', {
        data: [
          { id: 'user-3', username: 'bob', display_name: 'Bob', avatar_url: null },
          { id: 'user-4', username: 'ana', display_name: 'Ana', avatar_url: null },
        ],
        error: null,
      });
      client.queue('workouts', { data: [], error: null });
      const service = serviceWith(client);

      const result = await service.listNotifications('user-1', { followers: true });

      expect(
        result.map((item) => [
          item.kind,
          item.user.id,
          'followingBack' in item ? item.followingBack : null,
        ]),
      ).toEqual([
        ['follower', 'user-3', 'none'],
        ['follower', 'user-4', 'pending'],
        ['request', 'user-2', 'accepted'],
      ]);
      // Your new followers are the ones who follow you -- read by followee.
      expect(client.calls).toContainEqual({
        table: 'follows',
        method: 'select',
        args: ['id, follower_id, responded_at'],
      });
    });

    it("leaves new followers out for an app that doesn't ask for them", async () => {
      const client = createMockClient();
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('workouts', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.listNotifications('user-1')).resolves.toEqual([]);
      expect(client.calls).not.toContainEqual({
        table: 'follows',
        method: 'select',
        args: ['id, follower_id, responded_at'],
      });
    });

    it('returns an empty list when there is nothing pending or recently accepted', async () => {
      const client = createMockClient();
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('workouts', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.listNotifications('user-1', { followers: true })).resolves.toEqual([]);
    });

    it("adds others' likes and comments on your workouts -- nothing from someone blocked", async () => {
      const client = createMockClient();
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('workouts', { data: [{ id: 'w1', name: 'Push Day' }], error: null });
      client.queue('workout_likes', {
        data: [
          { workout_id: 'w1', user_id: 'user-2', created_at: '2026-01-03T00:00:00Z' },
          { workout_id: 'w1', user_id: 'blocked', created_at: '2026-01-04T00:00:00Z' },
        ],
        error: null,
      });
      client.queue('workout_comments', {
        data: [
          {
            id: 'c1',
            workout_id: 'w1',
            user_id: 'user-3',
            body: 'Strong!',
            created_at: '2026-01-05T00:00:00Z',
          },
        ],
        error: null,
      });
      client.queue('user_blocks', {
        data: [{ blocker_id: 'user-1', blocked_id: 'blocked' }],
        error: null,
      });
      client.queue('users', {
        data: [
          { id: 'user-2', username: 'jane', display_name: 'Jane', avatar_url: null },
          { id: 'user-3', username: 'bob', display_name: 'Bob', avatar_url: null },
        ],
        error: null,
      });
      const service = serviceWith(client);

      const result = await service.listNotifications('user-1', { followers: true });

      expect(result).toEqual([
        expect.objectContaining({
          kind: 'comment',
          id: 'c1',
          workoutId: 'w1',
          workoutName: 'Push Day',
          body: 'Strong!',
          user: expect.objectContaining({ id: 'user-3' }),
        }),
        expect.objectContaining({
          kind: 'like',
          workoutId: 'w1',
          user: expect.objectContaining({ id: 'user-2' }),
        }),
      ]);
    });
  });

  describe('listSuggested', () => {
    it('excludes users already followed or requested, and always reports status "none"', async () => {
      const client = createMockClient();
      client.queue('follows', { data: [{ followee_id: 'user-2' }], error: null });
      client.queue('users', {
        data: [
          {
            id: 'user-2',
            username: 'already',
            display_name: 'Already Following',
            avatar_url: null,
          },
          { id: 'user-3', username: 'new', display_name: 'New Person', avatar_url: null },
        ],
        error: null,
      });
      const service = serviceWith(client);

      const results = await service.listSuggested('user-1');

      expect(results).toEqual([
        {
          user: { id: 'user-3', username: 'new', displayName: 'New Person', avatarUrl: null },
          status: 'none',
        },
      ]);
      // Only people with an account -- never a tracked client or a guest.
      expect(client.calls).toContainEqual({
        table: 'users',
        method: 'not',
        args: ['onboarding_completed_at', 'is', null],
      });
    });

    it('overfetches by the excluded count so the final list can still reach the limit', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: [{ followee_id: 'user-2' }, { followee_id: 'user-3' }],
        error: null,
      });
      client.queue('users', { data: [], error: null });
      const service = serviceWith(client);

      await service.listSuggested('user-1');

      const limitCall = client.calls.find((c) => c.table === 'users' && c.method === 'limit');
      expect(limitCall?.args[0]).toBe(22); // SUGGESTED_LIMIT (20) + 2 excluded
    });

    it('suggests no one blocked either way', async () => {
      const client = createMockClient();
      client.queue('follows', { data: [], error: null });
      client.queue('user_blocks', {
        data: [{ blocker_id: 'user-9', blocked_id: 'user-1' }],
        error: null,
      });
      client.queue('users', {
        data: [
          { id: 'user-9', username: 'blocker', display_name: null, avatar_url: null },
          { id: 'user-3', username: 'new', display_name: null, avatar_url: null },
        ],
        error: null,
      });
      const service = serviceWith(client);

      const results = await service.listSuggested('user-1');

      expect(results.map((r) => r.user.id)).toEqual(['user-3']);
    });

    it('returns an empty list when there is nothing left to suggest', async () => {
      const client = createMockClient();
      client.queue('follows', { data: [], error: null });
      client.queue('users', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.listSuggested('user-1')).resolves.toEqual([]);
    });
  });

  describe('listAcceptedFolloweeIds', () => {
    it('returns just the followee ids', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: [{ followee_id: 'user-2' }, { followee_id: 'user-3' }],
        error: null,
      });
      const service = serviceWith(client);

      await expect(service.listAcceptedFolloweeIds('user-1')).resolves.toEqual([
        'user-2',
        'user-3',
      ]);
    });
  });

  describe('frames', () => {
    it('gives each person in a list the frame the one asking may see, and nobody else one', async () => {
      const client = createMockClient();
      client.queue('follows', {
        data: [{ followee_id: 'user-2' }, { followee_id: 'user-3' }],
        error: null,
      });
      client.queue('users', {
        data: [
          { id: 'user-2', username: 'sam', display_name: 'Sam', avatar_url: null },
          { id: 'user-3', username: 'jo', display_name: 'Jo', avatar_url: null },
        ],
        error: null,
      });
      // user-3 hides their rank, so there's no peak for them.
      const rankPeaks = { forViewer: jest.fn().mockResolvedValue(new Map([['user-2', 4200]])) };
      const service = new FollowsService(
        { getClient: () => client } as unknown as SupabaseService,
        undefined,
        rankPeaks as unknown as RankPeaksService,
      );

      const following = await service.listFollowing('user-1');

      expect(rankPeaks.forViewer).toHaveBeenCalledWith('user-1', ['user-2', 'user-3']);
      expect(following.map((user) => [user.id, user.rankPeak])).toEqual([
        ['user-2', 4200],
        ['user-3', undefined],
      ]);
    });
  });
});
