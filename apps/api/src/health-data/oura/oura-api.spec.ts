import type { ConfigService } from '@nestjs/config';
import {
  OuraApi,
  OuraForbidden,
  OuraNotFound,
  OuraTokenRefused,
  OuraUnavailable,
} from './oura-api';

function api(settings: Record<string, unknown> = {}): OuraApi {
  const values: Record<string, unknown> = {
    OURA_SANDBOX: false,
    OURA_CLIENT_ID: 'client-id',
    OURA_CLIENT_SECRET: 'client-secret',
    ...settings,
  };
  return new OuraApi({ get: (key: string) => values[key] } as unknown as ConfigService as never);
}

function reply(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

let fetchMock: jest.Mock;
const sent = (call: number) =>
  fetchMock.mock.calls[call] as [string, RequestInit & { headers: Record<string, string> }];

beforeEach(() => {
  fetchMock = jest.fn();
  global.fetch = fetchMock;
});

afterEach(() => jest.useRealTimers());

describe('reading from Oura', () => {
  it('reads every page, naming the app and sending the person’s token', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { data: [{ id: 'a' }], next_token: 'page-2' }))
      .mockResolvedValueOnce(reply(200, { data: [{ id: 'b' }], next_token: null }));
    const docs = await api().list('daily_activity', 'token-1', '2026-11-01', '2026-11-03');
    expect(docs).toEqual([{ id: 'a' }, { id: 'b' }]);
    const [url, init] = sent(0);
    expect(url).toBe(
      'https://api.ouraring.com/v2/usercollection/daily_activity?start_date=2026-11-01&end_date=2026-11-03',
    );
    expect(init.headers['user-agent']).toBe('Progresso/1.0');
    expect(init.headers.authorization).toBe('Bearer token-1');
    expect(sent(1)[0]).toContain('next_token=page-2');
  });

  it('reads Oura’s made-up data in sandbox mode, and asks no one’s id there', async () => {
    fetchMock.mockResolvedValue(reply(200, { data: [] }));
    const sandbox = api({ OURA_SANDBOX: true });
    await sandbox.list('sleep', 'sandbox', '2026-11-01', '2026-11-02');
    expect(sent(0)[0]).toContain('/v2/sandbox/usercollection/sleep?');
    await expect(sandbox.userId('sandbox')).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('says why Oura refused: the token, the data, or no such document', async () => {
    fetchMock.mockResolvedValueOnce(reply(401));
    await expect(api().list('sleep', 't', 'a', 'b')).rejects.toBeInstanceOf(OuraTokenRefused);
    fetchMock.mockResolvedValueOnce(reply(403));
    await expect(api().list('sleep', 't', 'a', 'b')).rejects.toBeInstanceOf(OuraForbidden);
    fetchMock.mockResolvedValueOnce(reply(404));
    await expect(api().document('sleep', 'x', 't')).rejects.toBeInstanceOf(OuraNotFound);
  });

  it('waits as long as Oura says when asked to slow down, then tries once more', async () => {
    jest.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(reply(429, {}, { 'retry-after': '3' }))
      .mockResolvedValueOnce(reply(200, { data: [{ id: 'a' }] }));
    const reading = api().list('sleep', 't', 'a', 'b');
    await jest.advanceTimersByTimeAsync(2999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(reading).resolves.toEqual([{ id: 'a' }]);
  });

  it('gives up rather than wait longer than 20 seconds', async () => {
    fetchMock.mockResolvedValueOnce(reply(429, {}, { 'retry-after': '600' }));
    await expect(api().list('sleep', 't', 'a', 'b')).rejects.toBeInstanceOf(OuraUnavailable);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads the person’s Oura id, and their ring', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 'oura-user-1', age: 30 }))
      .mockResolvedValueOnce(
        reply(200, { data: [{ hardware_type: 'gen3' }, { hardware_type: 'gen4' }] }),
      );
    await expect(api().userId('t')).resolves.toBe('oura-user-1');
    await expect(api().ringHardware('t')).resolves.toBe('gen4');
  });
});

describe('Oura’s sign-in tokens', () => {
  it('exchanges the code with the PKCE verifier and the app’s own id and secret', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        access_token: 'a1',
        refresh_token: 'r1',
        expires_in: 86400,
        token_type: 'bearer',
      }),
    );
    const before = Date.now();
    const tokens = await api().exchangeCode('code-1', 'verifier-1', 'https://api.test/cb');
    const [url, init] = sent(0);
    expect(url).toBe('https://api.ouraring.com/oauth/token');
    expect(init.method).toBe('POST');
    const form = new URLSearchParams(init.body as string);
    expect(Object.fromEntries(form)).toEqual({
      grant_type: 'authorization_code',
      code: 'code-1',
      redirect_uri: 'https://api.test/cb',
      code_verifier: 'verifier-1',
      client_id: 'client-id',
      client_secret: 'client-secret',
    });
    expect(tokens).toMatchObject({ accessToken: 'a1', refreshToken: 'r1', scope: null });
    expect(tokens.expiresAt!.getTime()).toBeGreaterThanOrEqual(before + 86_400_000);
  });

  it('says a used or revoked refresh token was refused', async () => {
    fetchMock.mockResolvedValueOnce(reply(400, { error: 'invalid_grant' }));
    await expect(api().refresh('used')).rejects.toBeInstanceOf(OuraTokenRefused);
    const form = new URLSearchParams(sent(0)[1].body as string);
    expect(form.get('grant_type')).toBe('refresh_token');
    expect(form.get('refresh_token')).toBe('used');
  });

  it('withdraws access without ever failing what asked', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(api().revoke('a1')).resolves.toBeUndefined();
    expect(sent(0)[0]).toBe('https://api.ouraring.com/oauth/revoke?access_token=a1');
  });
});

describe('Oura’s webhook subscriptions', () => {
  it('are managed with the app’s own id and secret', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, [{ id: 's1' }]))
      .mockResolvedValueOnce(reply(201, {}))
      .mockResolvedValueOnce(reply(200, {}));
    const oura = api();
    await expect(oura.subscriptions()).resolves.toEqual([{ id: 's1' }]);
    await oura.subscribe('https://api.test/hook', 'verify-me', 'sleep', 'create');
    await oura.renewSubscription('s1');
    for (const call of [0, 1, 2]) {
      expect(sent(call)[1].headers['x-client-id']).toBe('client-id');
      expect(sent(call)[1].headers['x-client-secret']).toBe('client-secret');
    }
    expect(JSON.parse(sent(1)[1].body as string)).toEqual({
      callback_url: 'https://api.test/hook',
      verification_token: 'verify-me',
      event_type: 'create',
      data_type: 'sleep',
    });
    expect(sent(2)[0]).toBe('https://api.ouraring.com/v2/webhook/subscription/renew/s1');
    expect(sent(2)[1].method).toBe('PUT');
  });
});
