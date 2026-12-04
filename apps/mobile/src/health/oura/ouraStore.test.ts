import * as WebBrowser from 'expo-web-browser';
import {
  disconnectOura as disconnectOuraOnServer,
  startOuraConnect,
  syncOura as syncOuraOnServer,
} from '../../lib/healthDataApi';
import {
  connectOura,
  disconnectOura,
  OURA_RETURN_URL,
  ouraConnected,
  ouraState,
  refreshOura,
  setOuraAuth,
  syncOura,
} from './ouraStore';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('../../lib/healthDataApi', () => ({
  startOuraConnect: jest.fn(),
  syncOura: jest.fn(),
  disconnectOura: jest.fn(),
}));

/** What the server keeps: the Oura connection, answered in turn; and the week's figures. */
let mockConnections: (Record<string, unknown> | null)[] = [];
let mockLatest: Record<string, unknown>[] = [];
jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'gte', 'order']) builder[method] = () => builder;
      builder.maybeSingle = async () => ({
        data: mockConnections.length > 1 ? mockConnections.shift() : mockConnections[0],
        error: null,
      });
      builder.limit = async () => ({
        data: table === 'health_daily_metrics' ? mockLatest : [],
        error: null,
      });
      return builder;
    },
  },
}));

const CONNECTED = {
  status: 'connected',
  devices: ['Oura Ring Gen 3'],
  granted: ['sleep'],
  last_synced_at: '2026-12-04T12:00:00Z',
  last_error: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockConnections = [null];
  mockLatest = [];
  setOuraAuth(null);
  setOuraAuth({ userId: 'user-1', accessToken: 'token-1' });
});

describe('connecting an Oura Ring', () => {
  it('signs in to Oura in the in-app browser, then follows the first 90 days in', async () => {
    jest
      .mocked(startOuraConnect)
      .mockResolvedValue({ url: 'https://cloud.ouraring.com/oauth/authorize?x=1' });
    jest
      .mocked(WebBrowser.openAuthSessionAsync)
      .mockResolvedValue({ type: 'success', url: 'progresso://oura?result=connected' });
    mockConnections = [{ ...CONNECTED }];
    mockLatest = [{ metric: 'oura_readiness', day: '2026-12-04', value: 82 }];

    await expect(connectOura()).resolves.toBe(true);
    expect(startOuraConnect).toHaveBeenCalledWith('token-1');
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'https://cloud.ouraring.com/oauth/authorize?x=1',
      OURA_RETURN_URL,
    );
    expect(ouraConnected()).toBe(true);
    expect(ouraState()).toMatchObject({
      phase: 'idle',
      error: null,
      latest: [{ metric: 'oura_readiness', value: 82 }],
    });
  });

  it('connects the development sandbox ring with no sign-in at all', async () => {
    jest.mocked(startOuraConnect).mockResolvedValue({ url: null });
    mockConnections = [{ ...CONNECTED }];
    await expect(connectOura()).resolves.toBe(true);
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
  });

  it('is nothing when they back out or say no -- and says so when Oura’s sign-in fails', async () => {
    jest.mocked(startOuraConnect).mockResolvedValue({ url: 'https://oura.test' });
    jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValueOnce({ type: 'cancel' } as never);
    await expect(connectOura()).resolves.toBe(false);
    expect(ouraState().error).toBeNull();

    jest
      .mocked(WebBrowser.openAuthSessionAsync)
      .mockResolvedValueOnce({ type: 'success', url: 'progresso://oura?result=denied' });
    await expect(connectOura()).resolves.toBe(false);
    expect(ouraState().error).toBeNull();

    jest
      .mocked(WebBrowser.openAuthSessionAsync)
      .mockResolvedValueOnce({ type: 'success', url: 'progresso://oura?result=failed' });
    await expect(connectOura()).resolves.toBe(false);
    expect(ouraState().error).toMatch(/couldn’t be connected/);
    expect(ouraState().phase).toBe('idle');
  });

  it('says why when the server can’t start it', async () => {
    jest
      .mocked(startOuraConnect)
      .mockRejectedValue(new Error('Oura isn’t set up on this server yet'));
    await expect(connectOura()).resolves.toBe(false);
    expect(ouraState().error).toBe('Oura isn’t set up on this server yet');
  });
});

describe('keeping it current', () => {
  it('Sync Now re-reads, and tells Health once something came in', async () => {
    mockConnections = [{ ...CONNECTED }];
    await refreshOura();
    jest.mocked(syncOuraOnServer).mockResolvedValue({ synced: true });
    await syncOura('manual');
    expect(syncOuraOnServer).toHaveBeenCalledWith('token-1', 'manual');
    expect(ouraState().lastSyncAt).not.toBeNull();
  });

  it('never syncs without a connection, and is quiet when the app-open re-read fails', async () => {
    await refreshOura();
    await syncOura('app_open');
    expect(syncOuraOnServer).not.toHaveBeenCalled();

    mockConnections = [{ ...CONNECTED }];
    await refreshOura();
    jest.mocked(syncOuraOnServer).mockRejectedValue(new Error('Offline'));
    await syncOura('app_open');
    expect(ouraState().error).toBeNull();
  });

  it('disconnecting withdraws access and tells Health its data is gone', async () => {
    mockConnections = [{ ...CONNECTED }];
    await refreshOura();
    mockConnections = [{ ...CONNECTED, status: 'disconnected', devices: [] }];
    jest.mocked(disconnectOuraOnServer).mockResolvedValue({ disconnected: true, deleted: 40 });
    await expect(disconnectOura()).resolves.toBe(true);
    expect(disconnectOuraOnServer).toHaveBeenCalledWith('token-1');
    expect(ouraConnected()).toBe(false);
    expect(ouraState().lastSyncAt).not.toBeNull();
  });

  it('starts from nothing for someone else signing in', async () => {
    mockConnections = [{ ...CONNECTED }];
    await refreshOura();
    setOuraAuth({ userId: 'user-2', accessToken: 'token-2' });
    expect(ouraState().connection).toBeNull();
    expect(ouraState().loaded).toBe(false);
  });
});
