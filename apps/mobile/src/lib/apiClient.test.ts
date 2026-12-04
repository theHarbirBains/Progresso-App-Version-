import { setTokenSource } from './apiAuth';
import { ApiError, request, RequestTimeoutError } from './apiClient';

jest.mock('./sentry', () => ({ recordApiRequestOutcome: jest.fn() }));

const API = 'https://api.example.test';

function jwtExpiringAt(expiresAt: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'ES256' })}.${encode({ exp: Math.floor(expiresAt / 1000) })}.sig`;
}

function reply(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

const REFUSED = { message: { message: 'Invalid or expired token', statusCode: 401 } };

let fetchMock: jest.Mock;
const sentWith = (call: number) =>
  (fetchMock.mock.calls[call]![1] as RequestInit & { headers: Record<string, string> }).headers
    .Authorization;

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = API;
  fetchMock = jest.fn();
  global.fetch = fetchMock;
});

afterEach(() => setTokenSource(null));

describe('an API call’s sign-in token', () => {
  it('is refreshed and the call sent once more when the API refuses it', async () => {
    const refreshed = jest.fn().mockResolvedValue('fresh-token');
    setTokenSource({ current: jest.fn(), refreshed });
    fetchMock
      .mockResolvedValueOnce(reply(401, REFUSED))
      .mockResolvedValueOnce(reply(200, { id: 1 }));

    await expect(request('/v1/people/me', 'old-token')).resolves.toEqual({ id: 1 });
    expect(refreshed).toHaveBeenCalledWith('old-token');
    expect(sentWith(0)).toBe('Bearer old-token');
    expect(sentWith(1)).toBe('Bearer fresh-token');
  });

  it('is tried again once only, for any method -- a refusal changes nothing on the server', async () => {
    setTokenSource({
      current: jest.fn(),
      refreshed: jest.fn().mockResolvedValue('fresh-token'),
    });
    fetchMock.mockResolvedValue(reply(401, REFUSED));

    const sent = request('/v1/follows', 'old-token', { method: 'POST', body: '{}' });
    await expect(sent).rejects.toThrow('Invalid or expired token');
    await expect(sent).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('says what the API said when there’s no newer token to try', async () => {
    fetchMock.mockResolvedValue(reply(401, REFUSED));
    const sent = request('/v1/people/me', 'old-token');
    await expect(sent).rejects.toMatchObject({ message: 'Invalid or expired token', status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is swapped for the session’s current one before sending when it has expired', async () => {
    const current = jest.fn().mockResolvedValue('current-token');
    setTokenSource({ current, refreshed: jest.fn() });
    fetchMock.mockResolvedValue(reply(200, {}));

    await request('/v1/feed', jwtExpiringAt(Date.now() - 60_000));
    expect(sentWith(0)).toBe('Bearer current-token');

    const fresh = jwtExpiringAt(Date.now() + 30 * 60_000);
    await request('/v1/feed', fresh);
    expect(sentWith(1)).toBe(`Bearer ${fresh}`);
    expect(current).toHaveBeenCalledTimes(1);
  });

  it('isn’t refreshed for any other refusal', async () => {
    const refreshed = jest.fn().mockResolvedValue('fresh-token');
    setTokenSource({ current: jest.fn(), refreshed });
    fetchMock.mockResolvedValue(reply(403, { message: 'Follow them to see their workouts' }));

    await expect(request('/v1/people/x/workouts', 'token')).rejects.toMatchObject({
      message: 'Follow them to see their workouts',
      status: 403,
    });
    expect(refreshed).not.toHaveBeenCalled();
  });
});

describe('a slow API', () => {
  it('still has a timed-out read tried once more', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener('abort', () =>
              reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
            ),
          ),
      );
      const sent = request('/v1/feed', 'token', undefined, { timeoutMs: 100 });
      const caught = sent.catch((err: unknown) => err);
      await jest.advanceTimersByTimeAsync(100);
      await jest.advanceTimersByTimeAsync(1000);
      await jest.advanceTimersByTimeAsync(100);
      expect(await caught).toBeInstanceOf(RequestTimeoutError);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});
