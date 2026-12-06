import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { FeedService } from '../feed/feed.service';
import { FollowsService } from '../follows/follows.service';
import type { SupabaseService } from '../supabase/supabase.service';
import { PeopleService } from './people.service';

interface QueuedResult {
  data: unknown;
  error: { code?: string; message: string } | null;
  count?: number | null;
}

const CHAIN = ['select', 'eq', 'in', 'is', 'not', 'or', 'gte', 'order', 'limit', 'range'] as const;

/** Per-table FIFO results, as in the other specs, plus counts and rpc calls. */
function createMockClient() {
  const queues = new Map<string, QueuedResult[]>();
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const queue = (key: string, result: QueuedResult) => {
    queues.set(key, [...(queues.get(key) ?? []), result]);
  };
  const next = (key: string): QueuedResult => {
    const result = queues.get(key)?.shift();
    if (!result) throw new Error(`No queued result for "${key}"`);
    return result;
  };
  const builder = (table: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = {};
    for (const method of CHAIN) {
      b[method] = jest.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return b;
      });
    }
    b.maybeSingle = jest.fn(async () => next(table));
    b.then = (ok: (r: QueuedResult) => unknown, fail?: (e: unknown) => unknown) =>
      Promise.resolve(next(table)).then(ok, fail);
    return b;
  };
  const from = jest.fn((table: string) => builder(table));
  const rpc = jest.fn(async (name: string, args: unknown) => {
    calls.push({ table: `rpc:${name}`, method: 'rpc', args: [args] });
    return next(`rpc:${name}`);
  });
  // Signed links, from the bucket named: queued as "sign:<bucket>".
  const createSignedUrls = jest.fn();
  const storage = {
    from: jest.fn((bucket: string) => ({
      createSignedUrls: createSignedUrls.mockImplementation(async () => next(`sign:${bucket}`)),
    })),
  };
  return { from, rpc, storage, createSignedUrls, queue, calls };
}

const ME = '11111111-1111-1111-1111-111111111111';
const SAM = '22222222-2222-2222-2222-222222222222';
const JO = '33333333-3333-3333-3333-333333333333';

const user = (id: string, name: string) => ({
  id,
  username: name.toLowerCase(),
  display_name: name,
  avatar_url: null,
});

function serviceWith(client: ReturnType<typeof createMockClient>, feed: Partial<FeedService> = {}) {
  const supabaseService = { getClient: () => client } as unknown as SupabaseService;
  return new PeopleService(
    supabaseService,
    new FollowsService(supabaseService),
    feed as FeedService,
  );
}

/** How ME stands with SAM: blocks, then follows either way, then whether their profile is public. */
function queueRelationship(
  client: ReturnType<typeof createMockClient>,
  follows: { id: string; follower_id: string; followee_id: string; status: string }[],
  blocks: { blocker_id: string; blocked_id: string }[] = [],
  visibility: 'private' | 'public' = 'private',
) {
  client.queue('user_blocks', { data: blocks, error: null });
  client.queue('follows', { data: follows, error: null });
  client.queue('users', { data: { profile_visibility: visibility }, error: null });
}

/** Your own profile's setting, read as your own relationship is worked out. */
function queueOwnVisibility(client: ReturnType<typeof createMockClient>) {
  client.queue('users', { data: { profile_visibility: 'private' }, error: null });
}

/** Everything a full profile of SAM reads, as someone ME follows -- awarding their achievements
 * first, unless that's to fail. */
function queueFullProfile(
  client: ReturnType<typeof createMockClient>,
  award = true,
  showRank = true,
  figuresRead = true,
  trophiesRead = true,
) {
  queueRelationship(client, [
    { id: 'f1', follower_id: ME, followee_id: SAM, status: 'accepted' },
    { id: 'f2', follower_id: SAM, followee_id: ME, status: 'pending' },
  ]);
  client.queue('users', { data: [user(SAM, 'Sam')], error: null });
  // Who you follow comes first (for mutual friends), then the two counts.
  client.queue('follows', {
    data: [{ followee_id: SAM }, { followee_id: JO }, { followee_id: 'blocked-id' }],
    error: null,
  });
  client.queue('follows', { data: null, error: null, count: 12 });
  client.queue('follows', { data: null, error: null, count: 3 });
  client.queue('users', {
    data: {
      last_name: 'Lee',
      bio: 'Building strength.',
      show_rank: showRank,
      beta_tester: true,
      profile_title: 'first-steps',
    },
    error: null,
  });
  client.queue('follows', {
    data: [{ follower_id: JO }, { follower_id: 'blocked-id' }],
    error: null,
  });
  client.queue('user_blocks', {
    data: [{ blocker_id: 'blocked-id', blocked_id: ME }],
    error: null,
  });
  client.queue('users', { data: [user(JO, 'Jo')], error: null });
  client.queue('workouts', { data: null, error: null, count: 40 });
  client.queue('workouts', { data: null, error: null, count: 9 });
  client.queue('rpc:person_profile_totals', {
    data: [
      {
        total_volume_kg: '19400.50',
        pr_count: 24,
        best_month_workouts: 14,
        total_sets: 900,
        total_reps: 7200,
        training_minutes: 2400,
        one_rep_max_count: 3,
        exercise_count: 18,
        best_session_volume_kg: '9100.00',
        bodyweight_reps: 640,
        timed_seconds: 1800,
        group_workouts: 4,
        committed_months: 2,
        strong_weeks: 11,
        likes_received: 31,
        likes_given: 27,
      },
    ],
    error: null,
  });
  client.queue(
    'rpc:person_training_figures',
    figuresRead
      ? {
          data: {
            this_week_workouts: 2,
            this_week_sets: 31,
            this_week_volume_kg: '8400.5',
            total_sets: 900,
            plain_minutes: '2100',
            // 48 minutes with 40 of lifting and an hour of treadmill: 1h 40m in all.
            cardio_workouts: [
              {
                performed_at: '2026-11-01T10:00:00Z',
                completed_at: '2026-11-01T10:48:00Z',
                cardio_seconds: 3600,
                has_strength: true,
                set_times: [
                  '2026-11-01T10:04:00Z',
                  '2026-11-01T10:14:00Z',
                  '2026-11-01T10:24:00Z',
                  '2026-11-01T10:34:00Z',
                  '2026-11-01T10:44:00Z',
                ],
              },
            ],
            muscle_groups: [
              { group: 'chest', sets: '310' },
              { group: 'back', sets: 280 },
            ],
            best_month: { month: '2026-10', workouts: 14 },
          },
          error: null,
        }
      : { data: null, error: { message: 'function does not exist' } },
  );
  client.queue(
    'profile_trophy_lifts',
    trophiesRead
      ? {
          // As stored, in any order: shown in a meet's.
          data: [
            { lift: 'deadlift', weight_kg: '250.00', place: 1 },
            { lift: 'bench', weight_kg: 140 },
          ],
          error: null,
        }
      : { data: null, error: { message: 'relation "profile_trophy_lifts" does not exist' } },
  );
  client.queue('rpc:person_exercise_bests', {
    data: [
      {
        exercise_id: 'ex-row',
        measurement_type: 'weight_reps',
        weight_kg: '100.00',
        reps: 5,
        duration_seconds: null,
        performed_at: '2026-11-01',
        workouts: 12,
        last_performed_at: '2026-11-10',
      },
      {
        exercise_id: 'ex-plank',
        measurement_type: 'timed',
        weight_kg: null,
        reps: null,
        duration_seconds: 95,
        performed_at: '2026-11-02',
        workouts: 3,
        last_performed_at: '2026-11-02',
      },
    ],
    error: null,
  });
  client.queue('exercises', {
    data: [
      {
        id: 'ex-row',
        name: 'Seated Row',
        photo_url: 'https://example.com/row.jpg',
        gym: 'Downtown',
        grip: null,
        attachment: 'V-handle',
      },
      { id: 'ex-plank', name: 'Plank', photo_url: null, gym: null, attachment: null },
    ],
    error: null,
  });
  client.queue('achievement_definitions', {
    data: [
      {
        id: 'first-steps',
        title: 'First Steps',
        description: 'Finish your first workout',
        icon: 'play',
        category: 'workouts',
        kind: 'single',
      },
      {
        id: 'guns-blazin',
        title: "Guns Blazin'",
        description: 'Lift weight on biceps exercises',
        icon: 'zap',
        category: 'muscles',
        kind: 'levels',
      },
    ],
    error: null,
  });
  client.queue('achievement_levels', {
    data: [
      { achievement_id: 'first-steps', level: 1 },
      ...Array.from({ length: 8 }, (_, i) => ({ achievement_id: 'guns-blazin', level: i + 1 })),
      { achievement_id: 'fuel-logger', level: 1 },
    ],
    error: null,
  });
  client.queue('achievement_awards', {
    data: [
      { achievement_id: 'first-steps', level: 1, ap: 25, awarded_at: '2026-01-02T10:00:00Z' },
      { achievement_id: 'fuel-logger', level: 1, ap: 50, awarded_at: '2026-01-03T10:00:00Z' },
      { achievement_id: 'guns-blazin', level: 1, ap: 20, awarded_at: '2026-01-04T10:00:00Z' },
      { achievement_id: 'guns-blazin', level: 2, ap: 40, awarded_at: '2026-01-11T10:00:00Z' },
    ],
    error: null,
  });
  if (award) client.queue('rpc:award_achievements', { data: [], error: null });
  client.queue('rpc:achievement_summary', {
    data: [{ points: 1250, awards: 14 }],
    error: null,
  });
  client.queue('profile_montage_items', {
    data: [
      {
        id: 'm1',
        kind: 'video',
        storage_path: `${SAM}/clip.mp4`,
        width: 1080,
        height: 1920,
        duration_seconds: '12.50',
      },
      {
        id: 'm2',
        kind: 'photo',
        storage_path: `${SAM}/gym.jpg`,
        width: 1600,
        height: 1200,
        duration_seconds: null,
        frame_x: '0.3000',
        frame_y: '0.6500',
        frame_zoom: '1.50',
      },
      {
        id: 'm3',
        kind: 'photo',
        storage_path: `${SAM}/gone.jpg`,
        width: null,
        height: null,
        duration_seconds: null,
      },
    ],
    error: null,
  });
  client.queue('sign:profile-montage', {
    data: [
      { path: `${SAM}/clip.mp4`, signedUrl: 'https://cdn.test/clip?token=1', error: null },
      { path: `${SAM}/gym.jpg`, signedUrl: 'https://cdn.test/gym?token=2', error: null },
      { path: `${SAM}/gone.jpg`, signedUrl: '', error: 'Object not found' },
    ],
    error: null,
  });
}

describe('PeopleService', () => {
  describe('getProfile', () => {
    it('shows someone you follow in full: counts, workout figures and every exercise', async () => {
      const client = createMockClient();
      queueFullProfile(client);
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, SAM);

      expect(profile).toEqual({
        user: { id: SAM, username: 'sam', displayName: 'Sam', avatarUrl: null },
        isSelf: false,
        followStatus: 'accepted',
        followsYou: false,
        requestId: 'f2',
        isPublic: false,
        followerCount: 12,
        followingCount: 3,
        // Their last name, after their first.
        lastName: 'Lee',
        betaTester: true,
        // Not the creator: only the server ever sets it.
        creator: false,
        // The achievement they picked as their title, by its name.
        title: 'First Steps',
        bio: 'Building strength.',
        // Jo: followed by you, following Sam -- never Sam, never anyone blocked.
        mutuals: {
          count: 1,
          people: [{ id: JO, username: 'jo', displayName: 'Jo', avatarUrl: null }],
        },
        canSeeActivity: true,
        stats: {
          workouts: 40,
          lastThirtyDays: 9,
          totalVolumeKg: 19400.5,
          prCount: 24,
          bestMonthWorkouts: 14,
          totalSets: 900,
          totalReps: 7200,
          trainingMinutes: 2400,
          oneRepMaxCount: 3,
          exerciseCount: 18,
          bestSessionVolumeKg: 9100,
          bodyweightReps: 640,
          timedSeconds: 1800,
          groupWorkouts: 4,
          committedMonths: 2,
          strongWeeks: 11,
          likesReceived: 31,
          likesGiven: 27,
        },
        // What their Stats tab shows, as their own app works it out.
        training: {
          thisWeek: { workouts: 2, sets: 31, volumeKg: 8400.5 },
          totalSets: 900,
          totalMinutes: 2100 + 100,
          muscleGroups: [
            { group: 'chest', sets: 310 },
            { group: 'back', sets: 280 },
          ],
          bestMonth: { month: '2026-10', workouts: 14 },
        },
        // Their trophy case, as they typed it, in a meet's order -- each where they put it
        // (20270119100000), or null for the places left by weight.
        trophies: [
          { lift: 'bench', weightKg: 140, place: null },
          { lift: 'deadlift', weightKg: 250, place: 1 },
        ],
        // App versions before every exercise: the heaviest weighted lifts alone.
        bestLifts: [
          {
            exerciseId: 'ex-row',
            exerciseName: 'Seated Row',
            photoUrl: 'https://example.com/row.jpg',
            gym: 'Downtown',
            grip: null,
            attachment: 'V-handle',
            weightKg: 100,
            reps: 5,
            performedAt: '2026-11-01',
          },
        ],
        exercises: [
          {
            exerciseId: 'ex-row',
            exerciseName: 'Seated Row',
            photoUrl: 'https://example.com/row.jpg',
            gym: 'Downtown',
            grip: null,
            attachment: 'V-handle',
            measurementType: 'weight_reps',
            weightKg: 100,
            reps: 5,
            durationSeconds: null,
            performedAt: '2026-11-01',
            workouts: 12,
            lastPerformedAt: '2026-11-10',
          },
          {
            exerciseId: 'ex-plank',
            exerciseName: 'Plank',
            photoUrl: null,
            gym: null,
            grip: null,
            attachment: null,
            measurementType: 'timed',
            weightKg: null,
            reps: null,
            durationSeconds: 95,
            performedAt: '2026-11-02',
            workouts: 3,
            lastPerformedAt: '2026-11-02',
          },
        ],
        rank: { points: 1250, awards: 14 },
        // The latest first, each at the level reached with the AP its levels brought -- never a
        // nutrition one.
        achievements: [
          {
            id: 'guns-blazin',
            title: "Guns Blazin'",
            description: 'Lift weight on biceps exercises',
            icon: 'zap',
            category: 'muscles',
            kind: 'levels',
            level: 2,
            levels: 8,
            ap: 60,
            firstAwardedAt: '2026-01-04T10:00:00Z',
            lastAwardedAt: '2026-01-11T10:00:00Z',
          },
          {
            id: 'first-steps',
            title: 'First Steps',
            description: 'Finish your first workout',
            icon: 'play',
            category: 'workouts',
            kind: 'single',
            level: 1,
            levels: 1,
            ap: 25,
            firstAwardedAt: '2026-01-02T10:00:00Z',
            lastAwardedAt: '2026-01-02T10:00:00Z',
          },
        ],
        // Their montage in their order, each with an hour's link -- a file without one left out.
        montage: [
          {
            id: 'm1',
            kind: 'video',
            url: 'https://cdn.test/clip?token=1',
            width: 1080,
            height: 1920,
            durationSeconds: 12.5,
            frame: null,
          },
          {
            id: 'm2',
            kind: 'photo',
            url: 'https://cdn.test/gym?token=2',
            width: 1600,
            height: 1200,
            durationSeconds: null,
            // Where its owner placed it in its panel.
            frame: { x: 0.3, y: 0.65, zoom: 1.5 },
          },
        ],
      });
      expect(client.calls).toContainEqual({
        table: 'profile_montage_items',
        method: 'order',
        args: ['position'],
      });
      expect(client.createSignedUrls).toHaveBeenCalledWith(
        [`${SAM}/clip.mp4`, `${SAM}/gym.jpg`, `${SAM}/gone.jpg`],
        3600,
      );
      expect(client.calls).toContainEqual({
        table: 'achievement_definitions',
        method: 'eq',
        args: ['visibility', 'public'],
      });
      // A trainer's logging for them counts like any other workout, for followers too.
      expect(client.calls).not.toContainEqual({
        table: 'workouts',
        method: 'is',
        args: ['logged_by', null],
      });
      expect(client.rpc).toHaveBeenCalledWith('person_profile_totals', {
        p_owner: SAM,
        p_include_trainer_logged: true,
      });
      expect(client.rpc).toHaveBeenCalledWith('person_exercise_bests', {
        p_owner: SAM,
        p_include_trainer_logged: true,
      });
      // In their own time zone (none saved: UTC).
      expect(client.rpc).toHaveBeenCalledWith('person_training_figures', {
        p_owner: SAM,
        p_include_trainer_logged: true,
        p_zone: 'UTC',
      });
      // Their achievements as of now, before they're read.
      expect(client.rpc).toHaveBeenCalledWith('award_achievements', { p_user: SAM, p_zone: 'UTC' });
    });

    it('shows only who someone is, and their counts, until they accept your follow -- not their bio or rank', async () => {
      const client = createMockClient();
      queueRelationship(client, [
        { id: 'f1', follower_id: ME, followee_id: SAM, status: 'pending' },
      ]);
      client.queue('users', { data: [user(SAM, 'Sam')], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: null, error: null, count: 12 });
      client.queue('follows', { data: null, error: null, count: 3 });
      client.queue('users', {
        data: {
          bio: 'Building strength.',
          beta_tester: true,
          creator: true,
          profile_title: 'first-steps',
        },
        error: null,
      });
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, SAM);

      // Who they are and their counts -- but nothing of their own words or training.
      expect(profile).toMatchObject({
        followStatus: 'pending',
        isPublic: false,
        followerCount: 12,
        followingCount: 3,
        bio: null,
        mutuals: { count: 0, people: [] },
        canSeeActivity: false,
        // Who they are, the badges included -- never their training, nor the title they picked.
        betaTester: true,
        creator: true,
        title: null,
        stats: null,
        training: null,
        trophies: null,
        bestLifts: null,
        exercises: null,
        rank: null,
        achievements: null,
        montage: null,
      });
      expect(client.rpc).not.toHaveBeenCalled();
      expect(client.from).not.toHaveBeenCalledWith('workouts');
      expect(client.from).not.toHaveBeenCalledWith('achievement_awards');
      expect(client.from).not.toHaveBeenCalledWith('profile_montage_items');
      expect(client.from).not.toHaveBeenCalledWith('profile_trophy_lifts');
      expect(client.storage.from).not.toHaveBeenCalled();
    });

    it("leaves the Stats tab's figures out when they can't be read -- the profile still opens", async () => {
      const client = createMockClient();
      queueFullProfile(client, true, true, false);
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, SAM);

      expect(profile.canSeeActivity).toBe(true);
      expect(profile.training).toBeNull();
      expect(profile.stats).not.toBeNull();
    });

    it("leaves the trophy case out when it can't be read -- the profile still opens", async () => {
      const client = createMockClient();
      queueFullProfile(client, true, true, true, false);
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, SAM);

      expect(profile.canSeeActivity).toBe(true);
      expect(profile.trophies).toBeNull();
      expect(profile.training).not.toBeNull();
    });

    it('shows a public profile in full to anyone, no follow needed', async () => {
      const client = createMockClient();
      queueRelationship(client, [], [], 'public');
      client.queue('users', { data: [user(SAM, 'Sam')], error: null });
      client.queue('follows', { data: [], error: null });
      client.queue('follows', { data: null, error: null, count: 12 });
      client.queue('follows', { data: null, error: null, count: 3 });
      client.queue('users', { data: { bio: 'Building strength.' }, error: null });
      // Their training as a follower would see it: figures, exercises, achievements, rank, montage.
      client.queue('workouts', { data: null, error: null, count: 40 });
      client.queue('workouts', { data: null, error: null, count: 9 });
      client.queue('rpc:person_profile_totals', { data: [], error: null });
      client.queue('rpc:person_exercise_bests', { data: [], error: null });
      client.queue('achievement_definitions', { data: [], error: null });
      client.queue('achievement_levels', { data: [], error: null });
      client.queue('achievement_awards', { data: [], error: null });
      client.queue('rpc:award_achievements', { data: [], error: null });
      client.queue('rpc:achievement_summary', { data: [{ points: 640, awards: 9 }], error: null });
      client.queue('profile_montage_items', { data: [], error: null });
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, SAM);

      expect(profile).toMatchObject({
        followStatus: 'none',
        isPublic: true,
        canSeeActivity: true,
        bio: 'Building strength.',
        rank: { points: 640, awards: 9 },
      });
      expect(profile.stats).not.toBeNull();
      expect(profile.exercises).toEqual([]);
    });

    it('still shows the profile when bringing their achievements up to date fails', async () => {
      const client = createMockClient();
      // Nothing queued for award_achievements: it fails.
      queueFullProfile(client, false);
      const service = serviceWith(client);

      await expect(service.getProfile(ME, SAM)).resolves.toMatchObject({
        canSeeActivity: true,
        rank: { points: 1250, awards: 14 },
      });
    });

    it("brings someone's achievements up to date at most every 10 minutes", async () => {
      const now = jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 4, 12, 0));
      try {
        const client = createMockClient();
        const service = serviceWith(client);
        const awardRuns = () =>
          client.rpc.mock.calls.filter(([name]) => name === 'award_achievements').length;

        queueFullProfile(client, true);
        await service.getProfile(ME, SAM);
        expect(awardRuns()).toBe(1);

        // Nine minutes on: read as it is.
        now.mockReturnValue(Date.UTC(2026, 11, 4, 12, 9));
        queueFullProfile(client, false);
        await expect(service.getProfile(ME, SAM)).resolves.toMatchObject({
          rank: { points: 1250, awards: 14 },
        });
        expect(awardRuns()).toBe(1);

        // Ten minutes on: brought up to date again.
        now.mockReturnValue(Date.UTC(2026, 11, 4, 12, 10));
        queueFullProfile(client, true);
        await service.getProfile(ME, SAM);
        expect(awardRuns()).toBe(2);
      } finally {
        now.mockRestore();
      }
    });

    it('tries again on the next view when bringing them up to date failed', async () => {
      const client = createMockClient();
      const service = serviceWith(client);
      const awardRuns = () =>
        client.rpc.mock.calls.filter(([name]) => name === 'award_achievements').length;

      client.queue('rpc:award_achievements', { data: null, error: { message: 'timeout' } });
      queueFullProfile(client, false);
      await service.getProfile(ME, SAM);
      queueFullProfile(client, true);
      await service.getProfile(ME, SAM);

      expect(awardRuns()).toBe(2);
    });

    it('hides the rank of someone who chose to hide it, even from a follower', async () => {
      const client = createMockClient();
      queueFullProfile(client, true, false);
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, SAM);

      expect(profile.canSeeActivity).toBe(true);
      expect(profile.rank).toBeNull();
      expect(client.rpc).not.toHaveBeenCalledWith('achievement_summary', expect.anything());
    });

    it("counts a trainer's logging on your own profile, with no mutual friends", async () => {
      const client = createMockClient();
      queueOwnVisibility(client);
      client.queue('users', { data: [user(ME, 'Me')], error: null });
      client.queue('follows', { data: null, error: null, count: 2 });
      client.queue('follows', { data: null, error: null, count: 5 });
      client.queue('users', {
        data: { bio: null, show_rank: false, time_zone: 'America/Toronto' },
        error: null,
      });
      client.queue('workouts', { data: null, error: null, count: 3 });
      client.queue('workouts', { data: null, error: null, count: 1 });
      client.queue('rpc:person_profile_totals', { data: [], error: null });
      client.queue('rpc:person_training_figures', {
        data: {
          this_week_workouts: 0,
          this_week_sets: 0,
          this_week_volume_kg: 0,
          total_sets: 0,
          plain_minutes: 0,
          cardio_workouts: [],
          muscle_groups: [],
        },
        error: null,
      });
      client.queue('rpc:person_exercise_bests', { data: [], error: null });
      client.queue('achievement_definitions', { data: [], error: null });
      client.queue('achievement_levels', { data: [], error: null });
      client.queue('achievement_awards', { data: [], error: null });
      client.queue('rpc:achievement_summary', { data: [{ points: 75, awards: 2 }], error: null });
      // A montage that can't be read never keeps the profile from opening.
      client.queue('profile_montage_items', {
        data: null,
        error: { message: 'relation "profile_montage_items" does not exist' },
      });
      const service = serviceWith(client);

      const profile = await service.getProfile(ME, ME);

      expect(profile).toMatchObject({
        isSelf: true,
        mutuals: { count: 0, people: [] },
        stats: { workouts: 3, totalVolumeKg: 0, prCount: 0, bestMonthWorkouts: 0, totalSets: 0 },
        exercises: [],
        // Your own rank shows to you, even hidden from others.
        rank: { points: 75, awards: 2 },
        achievements: [],
        montage: [],
      });
      // Your own app brings your achievements up to date; your own profile never waits on it.
      expect(client.rpc).not.toHaveBeenCalledWith('award_achievements', expect.anything());
      expect(client.rpc).toHaveBeenCalledWith('person_profile_totals', {
        p_owner: ME,
        p_include_trainer_logged: true,
      });
      // Your own figures in your own zone, a trainer's logging for you included.
      expect(client.rpc).toHaveBeenCalledWith('person_training_figures', {
        p_owner: ME,
        p_include_trainer_logged: true,
        p_zone: 'America/Toronto',
      });
      expect(profile.training).toEqual({
        thisWeek: { workouts: 0, sets: 0, volumeKg: 0 },
        totalSets: 0,
        totalMinutes: 0,
        muscleGroups: [],
        bestMonth: null,
      });
    });

    it('is not found for someone blocked either way', async () => {
      const client = createMockClient();
      queueRelationship(client, [], [{ blocker_id: SAM, blocked_id: ME }]);
      const service = serviceWith(client);

      await expect(service.getProfile(ME, SAM)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getExercise', () => {
    const EX = '44444444-4444-4444-4444-444444444444';
    const following = [{ id: 'f1', follower_id: ME, followee_id: SAM, status: 'accepted' }];

    it("shows a friend's top set from each workout and every record they hold on it", async () => {
      const client = createMockClient();
      queueRelationship(client, following);
      client.queue('rpc:person_exercise_history', {
        data: [
          {
            workout_id: 'w2',
            performed_at: '2026-11-10',
            measurement_type: 'weight_reps',
            weight_kg: '110.00',
            reps: 3,
            duration_seconds: null,
          },
          {
            workout_id: 'w1',
            performed_at: '2026-11-03',
            measurement_type: 'weight_reps',
            weight_kg: '100.00',
            reps: 5,
            duration_seconds: null,
          },
        ],
        error: null,
      });
      client.queue('rpc:person_exercise_records', {
        data: [
          { kind: 'max', reps: 1, weight_kg: '120.00', duration_seconds: null, achieved_at: 'a1' },
          { kind: 'rep', reps: 5, weight_kg: '100.00', duration_seconds: null, achieved_at: 'a5' },
          { kind: 'rep', reps: 3, weight_kg: '110.00', duration_seconds: null, achieved_at: 'a3' },
        ],
        error: null,
      });
      client.queue('exercises', {
        data: [{ id: EX, name: 'Bench Press', photo_url: null, gym: 'Downtown', attachment: null }],
        error: null,
      });
      const service = serviceWith(client);

      const exercise = await service.getExercise(ME, SAM, EX);

      expect(exercise).toEqual({
        exercise: {
          exerciseId: EX,
          exerciseName: 'Bench Press',
          photoUrl: null,
          gym: 'Downtown',
          grip: null,
          attachment: null,
          measurementType: 'weight_reps',
        },
        topSets: [
          {
            workoutId: 'w2',
            performedAt: '2026-11-10',
            weightKg: 110,
            reps: 3,
            durationSeconds: null,
          },
          {
            workoutId: 'w1',
            performedAt: '2026-11-03',
            weightKg: 100,
            reps: 5,
            durationSeconds: null,
          },
        ],
        repPRs: [
          { reps: 3, weightKg: 110, achievedAt: 'a3' },
          { reps: 5, weightKg: 100, achievedAt: 'a5' },
        ],
        oneRepMax: { weightKg: 120, achievedAt: 'a1' },
        mostReps: null,
        longest: null,
      });
      // Every workout of theirs, a trainer's logging for them included.
      expect(client.rpc).toHaveBeenCalledWith('person_exercise_history', {
        p_owner: SAM,
        p_exercise: EX,
        p_include_trainer_logged: true,
        p_limit: 100,
      });
    });

    it("counts a trainer's logging on your own, with a bodyweight exercise's most reps", async () => {
      const client = createMockClient();
      queueOwnVisibility(client);
      client.queue('rpc:person_exercise_history', {
        data: [
          {
            workout_id: 'w1',
            performed_at: '2026-11-10',
            measurement_type: 'bodyweight',
            weight_kg: null,
            reps: 25,
            duration_seconds: null,
          },
        ],
        error: null,
      });
      client.queue('rpc:person_exercise_records', {
        data: [
          {
            kind: 'most_reps',
            reps: 25,
            weight_kg: null,
            duration_seconds: null,
            achieved_at: 'b',
          },
        ],
        error: null,
      });
      client.queue('exercises', {
        data: [{ id: EX, name: 'Push-Up', photo_url: null, gym: null, attachment: null }],
        error: null,
      });
      const service = serviceWith(client);

      const exercise = await service.getExercise(ME, ME, EX);

      expect(exercise).toMatchObject({
        exercise: { measurementType: 'bodyweight' },
        repPRs: [],
        oneRepMax: null,
        mostReps: { reps: 25, achievedAt: 'b' },
      });
      expect(client.rpc).toHaveBeenCalledWith(
        'person_exercise_records',
        expect.objectContaining({ p_include_trainer_logged: true }),
      );
    });

    it("refuses someone you don't follow", async () => {
      const client = createMockClient();
      queueRelationship(client, [
        { id: 'f1', follower_id: ME, followee_id: SAM, status: 'pending' },
      ]);
      const service = serviceWith(client);

      await expect(service.getExercise(ME, SAM, EX)).rejects.toBeInstanceOf(ForbiddenException);
      expect(client.rpc).not.toHaveBeenCalled();
    });

    it("is not found for an exercise they haven't done", async () => {
      const client = createMockClient();
      queueRelationship(client, following);
      client.queue('rpc:person_exercise_history', { data: [], error: null });
      client.queue('rpc:person_exercise_records', { data: [], error: null });
      const service = serviceWith(client);

      await expect(service.getExercise(ME, SAM, EX)).rejects.toBeInstanceOf(NotFoundException);
      expect(client.from).not.toHaveBeenCalledWith('exercises');
    });

    it('is not found for someone blocked either way', async () => {
      const client = createMockClient();
      queueRelationship(client, [], [{ blocker_id: SAM, blocked_id: ME }]);
      const service = serviceWith(client);

      await expect(service.getExercise(ME, SAM, EX)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getWorkouts', () => {
    it("pages someone you follow's workouts, a trainer's logging for them included", async () => {
      const client = createMockClient();
      queueRelationship(client, [
        { id: 'f1', follower_id: ME, followee_id: SAM, status: 'accepted' },
      ]);
      const getPersonWorkouts = jest.fn().mockResolvedValue({ items: [], hasMore: false });
      const service = serviceWith(client, { getPersonWorkouts });

      await service.getWorkouts(ME, SAM, 2);

      expect(getPersonWorkouts).toHaveBeenCalledWith(ME, SAM, 2);
    });

    it("refuses someone you don't follow", async () => {
      const client = createMockClient();
      queueRelationship(client, []);
      const service = serviceWith(client);

      await expect(service.getWorkouts(ME, SAM, 0)).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('listFollowers', () => {
    it('lists who follows them, with your own follow of each -- nobody blocked', async () => {
      const client = createMockClient();
      queueRelationship(client, [
        { id: 'f1', follower_id: ME, followee_id: SAM, status: 'accepted' },
      ]);
      client.queue('follows', {
        data: [{ follower_id: JO }, { follower_id: ME }, { follower_id: 'blocked-id' }],
        error: null,
      });
      client.queue('user_blocks', {
        data: [{ blocker_id: ME, blocked_id: 'blocked-id' }],
        error: null,
      });
      client.queue('users', { data: [user(JO, 'Jo'), user(ME, 'Me')], error: null });
      client.queue('follows', { data: [{ followee_id: JO, status: 'pending' }], error: null });
      const service = serviceWith(client);

      const followers = await service.listFollowers(ME, SAM);

      expect(followers).toEqual([
        { user: expect.objectContaining({ id: JO }), status: 'pending' },
        { user: expect.objectContaining({ id: ME }), status: 'none' },
      ]);
    });
  });

  describe('matchContacts', () => {
    it('matches hashed contact emails, never returning yourself', async () => {
      const client = createMockClient();
      const hash = 'A'.repeat(64);
      client.queue('rpc:find_users_by_email_hashes', {
        data: [{ user_id: SAM }, { user_id: ME }],
        error: null,
      });
      client.queue('user_blocks', { data: [], error: null });
      client.queue('users', { data: [user(SAM, 'Sam')], error: null });
      client.queue('follows', { data: [], error: null });
      const service = serviceWith(client);

      const found = await service.matchContacts(ME, [hash, hash.toLowerCase()]);

      expect(found).toEqual([{ user: expect.objectContaining({ id: SAM }), status: 'none' }]);
      // Lower-cased and each once.
      expect(client.rpc).toHaveBeenCalledWith('find_users_by_email_hashes', {
        p_hashes: ['a'.repeat(64)],
      });
      // No phone numbers sent (an older app), none asked about.
      expect(client.rpc).not.toHaveBeenCalledWith('find_users_by_phone_hashes', expect.anything());
    });

    it('matches hashed phone numbers too, each person once', async () => {
      const client = createMockClient();
      client.queue('rpc:find_users_by_email_hashes', { data: [{ user_id: SAM }], error: null });
      client.queue('rpc:find_users_by_phone_hashes', {
        data: [{ user_id: SAM }, { user_id: JO }],
        error: null,
      });
      client.queue('user_blocks', { data: [], error: null });
      client.queue('users', { data: [user(SAM, 'Sam'), user(JO, 'Jo')], error: null });
      client.queue('follows', { data: [], error: null });
      const service = serviceWith(client);

      const found = await service.matchContacts(ME, ['a'.repeat(64)], ['B'.repeat(64)]);

      expect(found.map((person) => person.user.id).sort()).toEqual([JO, SAM].sort());
      expect(client.rpc).toHaveBeenCalledWith('find_users_by_phone_hashes', {
        p_hashes: ['b'.repeat(64)],
      });
    });

    it('matches by phone number alone', async () => {
      const client = createMockClient();
      client.queue('rpc:find_users_by_phone_hashes', { data: [{ user_id: JO }], error: null });
      client.queue('user_blocks', { data: [], error: null });
      client.queue('users', { data: [user(JO, 'Jo')], error: null });
      client.queue('follows', { data: [], error: null });
      const service = serviceWith(client);

      const found = await service.matchContacts(ME, [], ['b'.repeat(64)]);

      expect(found).toEqual([{ user: expect.objectContaining({ id: JO }), status: 'none' }]);
      expect(client.rpc).not.toHaveBeenCalledWith('find_users_by_email_hashes', expect.anything());
    });
  });
});
