import { HttpStatus } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import type { SupabaseService } from '../../supabase/supabase.service';
import type { HealthDataService } from '../health-data.service';
import {
  OuraForbidden,
  OuraNotFound,
  OuraTokenRefused,
  type OuraApi,
  type OuraTokens,
} from './oura-api';
import { openState } from './oura-auth';
import type { OuraConnection, OuraConnections } from './oura-connections';
import { dayAfter, OuraService, webhookEvent } from './oura.service';

const ME = '11111111-1111-4111-8111-111111111111';
const KEY = randomBytes(32);

function connection(overrides: Partial<OuraConnection> = {}): OuraConnection {
  return {
    id: 'conn-1',
    userId: ME,
    status: 'connected',
    ouraUserId: 'oura-user-1',
    devices: ['Oura Ring Gen 3'],
    lastSyncedAt: null,
    ...overrides,
  };
}

function tokens(overrides: Partial<OuraTokens> = {}): OuraTokens {
  return {
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    expiresAt: new Date(Date.now() + 86_400_000),
    scope: 'daily spo2',
    ...overrides,
  };
}

/** Everything the service talks to, faked; `documents` is what Oura has, by collection. */
function setup(
  options: {
    sandbox?: boolean;
    collecting?: boolean;
    settings?: Record<string, unknown>;
    documents?: Record<string, { day: string; id: string; [key: string]: unknown }[]>;
    keptNights?: string[];
    keptValues?: { day: string; metric: string }[];
    conn?: OuraConnection | null;
    tokens?: OuraTokens | null;
  } = {},
) {
  const values: Record<string, unknown> = {
    PUBLIC_API_URL: 'https://api.progresso.test',
    OURA_CLIENT_ID: 'client-id',
    OURA_CLIENT_SECRET: 'client-secret',
    OURA_WEBHOOK_TOKEN: 'verify-me',
    HEALTH_TOKEN_KEY: KEY.toString('base64'),
    ...options.settings,
  };
  const config = { get: (key: string) => values[key] } as unknown as ConfigService;
  const documents = options.documents ?? {};
  const api = {
    sandbox: options.sandbox ?? false,
    list: jest.fn(async (collection: string) => documents[collection] ?? []),
    document: jest.fn(async (collection: string, id: string) => {
      const found = (documents[collection] ?? []).find((d) => d.id === id);
      if (!found) throw new OuraNotFound('gone');
      return found;
    }),
    userId: jest.fn(async () => 'oura-user-1'),
    ringHardware: jest.fn(async () => 'gen3'),
    exchangeCode: jest.fn(async () => tokens()),
    refresh: jest.fn(async () => tokens({ accessToken: 'access-2', refreshToken: 'refresh-2' })),
    revoke: jest.fn(async () => undefined),
    subscriptions: jest.fn(async () => [] as unknown[]),
    subscribe: jest.fn(async () => undefined),
    renewSubscription: jest.fn(async () => undefined),
  };
  const conn = options.conn === undefined ? connection() : options.conn;
  const connections = {
    canKeepTokens: true,
    of: jest.fn(async () => conn),
    byOuraUser: jest.fn(async (id: string) => (conn && conn.ouraUserId === id ? conn : null)),
    connect: jest.fn(async (userId: string, ouraUserId: string | null, devices: string[]) =>
      connection({ userId, ouraUserId, devices, status: 'syncing' }),
    ),
    tokens: jest.fn(async () => (options.tokens === undefined ? tokens() : options.tokens)),
    keepTokens: jest.fn(async () => undefined),
    dropTokens: jest.fn(async () => undefined),
    recordProblem: jest.fn(async () => undefined),
  };
  const healthData = {
    collecting: options.collecting ?? true,
    importOura: jest.fn(async () => ({ runId: 'run-1', upserted: 1, refused: [] })),
    deleteHealthData: jest.fn(async () => ({ deleted: 7 })),
  };
  const query = (rows: unknown[]) => {
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'gte', 'lte']) builder[method] = () => builder;
    builder.then = (ok: (r: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null }).then(ok);
    return builder;
  };
  const supabase = {
    getClient: () => ({
      from: (table: string) =>
        table === 'health_sleep_sessions'
          ? query((options.keptNights ?? []).map((source_ref) => ({ source_ref })))
          : query(options.keptValues ?? []),
    }),
  } as unknown as SupabaseService;
  const service = new OuraService(
    supabase,
    api as unknown as OuraApi,
    connections as unknown as OuraConnections,
    healthData as unknown as HealthDataService,
    config as never,
  );
  return { service, api, connections, healthData };
}

/** Lets work started in the background (`void`) finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

const TODAY = new Date().toISOString().slice(0, 10);

describe('whether Oura can be connected', () => {
  it('is off without health data collected, or without the Oura application set up', () => {
    expect(setup({ collecting: false }).service.mode).toBe('off');
    expect(setup({ settings: { OURA_CLIENT_SECRET: '' } }).service.mode).toBe('off');
    expect(setup({ settings: { PUBLIC_API_URL: '' } }).service.mode).toBe('off');
    expect(setup({ settings: { HEALTH_TOKEN_KEY: '' } }).service.mode).toBe('off');
    expect(setup().service.mode).toBe('live');
    expect(setup({ sandbox: true, settings: { OURA_CLIENT_ID: '' } }).service.mode).toBe('sandbox');
  });

  it('says so when someone tries while it’s off', async () => {
    await expect(setup({ collecting: false }).service.startConnect(ME)).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
  });
});

describe('connecting an Oura Ring', () => {
  it('opens Oura’s sign-in asking only for the daily summaries and SpO2, with PKCE', async () => {
    const { url } = await setup().service.startConnect(ME);
    const address = new URL(url!);
    expect(`${address.origin}${address.pathname}`).toBe(
      'https://cloud.ouraring.com/oauth/authorize',
    );
    const query = Object.fromEntries(address.searchParams);
    expect(query).toMatchObject({
      response_type: 'code',
      client_id: 'client-id',
      redirect_uri: 'https://api.progresso.test/api/v1/health-data/oura/callback',
      scope: 'daily spo2',
      code_challenge_method: 'S256',
    });
    expect(query.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(openState(query.state!, KEY, Date.now())?.userId).toBe(ME);
  });

  it('finishes: tokens kept, their Oura account and ring saved, 90 days read -- then back to the app', async () => {
    const { service, api, connections, healthData } = setup({
      documents: {
        daily_readiness: [{ id: 'r1', day: TODAY, score: 81, temperature_deviation: -0.2 }],
      },
    });
    const { url } = await service.startConnect(ME);
    const state = new URL(url!).searchParams.get('state')!;

    await expect(service.finishConnect({ code: 'code-1', state })).resolves.toBe('connected');
    await settle();

    const verifier = openState(state, KEY, Date.now())!.verifier;
    expect(api.exchangeCode).toHaveBeenCalledWith(
      'code-1',
      verifier,
      'https://api.progresso.test/api/v1/health-data/oura/callback',
    );
    expect(connections.connect).toHaveBeenCalledWith(ME, 'oura-user-1', ['Oura Ring Gen 3']);
    expect(connections.keepTokens).toHaveBeenCalledWith(
      'conn-1',
      expect.objectContaining({ accessToken: 'access-1', refreshToken: 'refresh-1' }),
    );
    const [, , from] = api.list.mock.calls[0] as unknown as [string, string, string, string];
    const daysBack = (Date.parse(TODAY) - Date.parse(from)) / 86_400_000;
    expect(daysBack).toBe(90);
    expect(healthData.importOura).toHaveBeenCalledWith(
      ME,
      'connect',
      expect.objectContaining({
        values: expect.arrayContaining([
          expect.objectContaining({ metric: 'oura_readiness', value: 81, sourceRef: 'r1' }),
        ]),
        cleared: [],
        granted: ['daily_activity', 'daily_readiness', 'daily_spo2', 'sleep'],
      }),
    );
  });

  it('goes back to the app saying no, or that it failed, without saving anything', async () => {
    const { service, connections } = setup();
    await expect(service.finishConnect({ error: 'access_denied' })).resolves.toBe('denied');
    await expect(service.finishConnect({ code: 'c', state: 'forged' })).resolves.toBe('failed');
    expect(connections.connect).not.toHaveBeenCalled();
  });

  it('connects the development sandbox ring at once, with Oura’s made-up history', async () => {
    const { service, connections, api, healthData } = setup({ sandbox: true });
    await expect(service.startConnect(ME)).resolves.toEqual({ url: null });
    await settle();
    expect(connections.connect).toHaveBeenCalledWith(ME, null, ['Oura Ring Gen 3 (sandbox)']);
    expect(api.list).toHaveBeenCalledWith(
      'sleep',
      'sandbox',
      expect.any(String),
      expect.any(String),
    );
    expect(connections.tokens).not.toHaveBeenCalled();
    expect(healthData.importOura).toHaveBeenCalledWith(ME, 'connect', expect.anything());
  });
});

describe('keeping it up to date', () => {
  it('re-reads the last two days as Health opens -- at most every 15 minutes', async () => {
    const recent = setup({ conn: connection({ lastSyncedAt: new Date(Date.now() - 5 * 60_000) }) });
    await expect(recent.service.syncRecent(ME, 'app_open')).resolves.toEqual({ synced: false });
    expect(recent.api.list).not.toHaveBeenCalled();

    const { service, api } = setup({
      conn: connection({ lastSyncedAt: new Date(Date.now() - 20 * 60_000) }),
    });
    await expect(service.syncRecent(ME, 'app_open')).resolves.toEqual({ synced: true });
    const [, , from, to] = api.list.mock.calls[0] as unknown as [string, string, string, string];
    expect((Date.parse(TODAY) - Date.parse(from)) / 86_400_000).toBe(2);
    // Asked one day past the window: Oura's end date may be exclusive.
    expect(to).toBe(dayAfter(dayAfter(TODAY)));
  });

  it('Sync Now always reads', async () => {
    const { service, api } = setup({ conn: connection({ lastSyncedAt: new Date() }) });
    await expect(service.syncRecent(ME, 'manual')).resolves.toEqual({ synced: true });
    expect(api.list).toHaveBeenCalled();
  });

  it('clears what Oura no longer has in the window -- a figure, a night', async () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const { service, healthData } = setup({
      documents: { daily_activity: [{ id: 'a', day: TODAY, steps: 4000 }] },
      keptNights: ['night-gone'],
    });
    await service.syncRecent(ME, 'manual');
    const sync = (
      healthData.importOura.mock.calls[0] as unknown as [
        string,
        string,
        {
          cleared: { day: string; metric: string }[];
          clearedSleep: string[];
        },
      ]
    )[2];
    expect(sync.cleared).toContainEqual({ day: yesterday, metric: 'steps' });
    expect(sync.cleared).not.toContainEqual({ day: TODAY, metric: 'steps' });
    expect(sync.clearedSleep).toEqual(['night-gone']);
  });

  it('refreshes a token about to run out first, keeping the new refresh token', async () => {
    const { service, api, connections } = setup({
      tokens: tokens({ expiresAt: new Date(Date.now() + 60_000) }),
    });
    await service.syncRecent(ME, 'manual');
    expect(api.refresh).toHaveBeenCalledWith('refresh-1');
    expect(connections.keepTokens).toHaveBeenCalledWith(
      'conn-1',
      expect.objectContaining({ accessToken: 'access-2', refreshToken: 'refresh-2' }),
    );
    expect(api.list).toHaveBeenCalledWith(
      'daily_activity',
      'access-2',
      expect.any(String),
      expect.any(String),
    );
  });

  it('asks to reconnect once Oura refuses their access, and drops the dead tokens', async () => {
    const { service, api, connections, healthData } = setup();
    api.list.mockRejectedValueOnce(new OuraTokenRefused('revoked'));
    await expect(service.syncRecent(ME, 'manual')).resolves.toEqual({ synced: false });
    expect(connections.dropTokens).toHaveBeenCalledWith('conn-1');
    expect(connections.recordProblem).toHaveBeenCalledWith(
      ME,
      'manual',
      'permission_required',
      'Oura access was removed. Reconnect Oura to sync again.',
    );
    expect(healthData.importOura).not.toHaveBeenCalled();
  });

  it('says an Oura Membership is needed when Oura shares nothing at all', async () => {
    const { service, api, connections } = setup();
    api.list.mockRejectedValue(new OuraForbidden('membership'));
    await service.syncRecent(ME, 'manual');
    expect(connections.recordProblem).toHaveBeenCalledWith(
      ME,
      'manual',
      'error',
      'Oura needs an active Oura Membership to share your data.',
    );
  });

  it('reads what they shared when they left a data type out', async () => {
    const { service, api, healthData } = setup();
    api.list.mockImplementation(async (collection: string) => {
      if (collection === 'daily_spo2') throw new OuraForbidden('not shared');
      return [];
    });
    await service.syncRecent(ME, 'manual');
    expect(healthData.importOura).toHaveBeenCalledWith(
      ME,
      'manual',
      expect.objectContaining({ granted: ['daily_activity', 'daily_readiness', 'sleep'] }),
    );
  });

  it('never syncs a connection that needs reconnecting, or none at all', async () => {
    await expect(
      setup({ conn: connection({ status: 'permission_required' }) }).service.syncRecent(
        ME,
        'manual',
      ),
    ).resolves.toEqual({ synced: false });
    await expect(setup({ conn: null }).service.syncRecent(ME, 'manual')).resolves.toEqual({
      synced: false,
    });
  });
});

describe('Oura’s webhooks', () => {
  it('only acts on the collections Progresso reads', () => {
    const event = { event_type: 'update', data_type: 'sleep', object_id: 'n1', user_id: 'u' };
    expect(webhookEvent(event)).toEqual(event);
    expect(webhookEvent({ ...event, data_type: 'tag' })).toBeNull();
    expect(webhookEvent({ ...event, event_type: 'sneeze' })).toBeNull();
    expect(webhookEvent({ ...event, object_id: '' })).toBeNull();
    expect(webhookEvent('nope')).toBeNull();
  });

  it('a change reads that document’s whole day again', async () => {
    const day = '2026-12-03';
    const { service, api, healthData } = setup({
      documents: {
        sleep: [
          {
            id: 'n1',
            day,
            type: 'long_sleep',
            bedtime_start: '2026-12-02T23:00:00-05:00',
            bedtime_end: '2026-12-03T07:00:00-05:00',
            total_sleep_duration: 25000,
            average_hrv: 50,
          },
        ],
      },
    });
    await service.handleWebhook({
      event_type: 'update',
      data_type: 'sleep',
      object_id: 'n1',
      user_id: 'oura-user-1',
    });
    expect(api.list).toHaveBeenCalledWith('sleep', 'access-1', day, dayAfter(day));
    expect(healthData.importOura).toHaveBeenCalledWith(
      ME,
      'webhook',
      expect.objectContaining({
        sleep: [expect.objectContaining({ sourceRef: 'n1' })],
        granted: null,
      }),
    );
  });

  it('a deletion takes exactly that document’s figures and night', async () => {
    const { service, healthData, api } = setup({
      keptValues: [{ day: '2026-12-03', metric: 'hrv_rmssd_ms' }],
      keptNights: ['n1'],
    });
    await service.handleWebhook({
      event_type: 'delete',
      data_type: 'sleep',
      object_id: 'n1',
      user_id: 'oura-user-1',
    });
    expect(api.list).not.toHaveBeenCalled();
    expect(healthData.importOura).toHaveBeenCalledWith(ME, 'webhook', {
      values: [],
      cleared: [{ day: '2026-12-03', metric: 'hrv_rmssd_ms' }],
      sleep: [],
      clearedSleep: ['n1'],
      devices: null,
      granted: null,
    });
  });

  it('is ignored for an Oura account nobody here has connected', async () => {
    const { service, healthData, connections } = setup();
    await service.handleWebhook({
      event_type: 'update',
      data_type: 'daily_activity',
      object_id: 'a',
      user_id: 'someone-else',
    });
    expect(connections.byOuraUser).toHaveBeenCalledWith('someone-else');
    expect(healthData.importOura).not.toHaveBeenCalled();
  });

  it('keeps Oura’s subscriptions: makes the missing, renews the running out, leaves the rest', async () => {
    const { service, api } = setup();
    const hook = 'https://api.progresso.test/api/v1/health-data/oura/webhook';
    const soon = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const later = new Date(Date.now() + 60 * 86_400_000).toISOString();
    api.subscriptions.mockResolvedValue([
      {
        id: 's1',
        callback_url: hook,
        data_type: 'sleep',
        event_type: 'create',
        expiration_time: soon,
      },
      {
        id: 's2',
        callback_url: hook,
        data_type: 'sleep',
        event_type: 'update',
        expiration_time: later,
      },
      {
        id: 'x',
        callback_url: 'https://elsewhere.test/hook',
        data_type: 'sleep',
        event_type: 'delete',
        expiration_time: soon,
      },
    ]);
    await service.keepSubscriptions();
    expect(api.renewSubscription).toHaveBeenCalledTimes(1);
    expect(api.renewSubscription).toHaveBeenCalledWith('s1');
    // 4 collections x 3 events, less the two already there.
    expect(api.subscribe).toHaveBeenCalledTimes(10);
    expect(api.subscribe).toHaveBeenCalledWith(hook, 'verify-me', 'sleep', 'delete');
  });
});

describe('disconnecting', () => {
  it('withdraws access and deletes the ring’s history (Harbir’s call)', async () => {
    const { service, healthData } = setup();
    await expect(service.disconnect(ME)).resolves.toEqual({ disconnected: true, deleted: 7 });
    expect(healthData.deleteHealthData).toHaveBeenCalledWith(ME, { source: 'oura' });
  });
});
