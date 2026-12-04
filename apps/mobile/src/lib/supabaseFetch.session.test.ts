import { createClient } from '@supabase/supabase-js';
import { AUTH_TIMEOUT_MS, supabaseFetch } from './supabaseFetch';

// The real Supabase client, with an expired session and a token refresh that never answers -- what
// an iPhone back from the background can be left with.

const PROJECT = 'https://project.supabase.co';
const STORAGE_KEY = 'sb-project-auth-token';
const NOW = Date.UTC(2026, 11, 4, 12, 0);
const USER = {
  id: '00000000-0000-0000-0000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'someone@example.test',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};

class MemoryStorage {
  items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

function expiredSession(): MemoryStorage {
  const storage = new MemoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      access_token: 'expired-access',
      refresh_token: 'refresh-1',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor((NOW - 5 * 60_000) / 1000),
      user: USER,
    }),
  );
  return storage;
}

/** Never answers until it's aborted. */
function hangs(_url: unknown, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () =>
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
    );
  });
}

function refreshed(): Response {
  const body = {
    access_token: 'new-access',
    refresh_token: 'refresh-2',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(NOW / 1000) + 3600,
    user: USER,
  };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function client(storage: MemoryStorage, fetch?: typeof globalThis.fetch) {
  return createClient(PROJECT, 'anon-key', {
    auth: { storage, autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
    ...(fetch ? { global: { fetch } } : {}),
  });
}

let fetchMock: jest.Mock;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  fetchMock = jest.fn();
  global.fetch = fetchMock;
});

afterEach(() => jest.useRealTimers());

describe('a token refresh that never answers', () => {
  it('held up every read waiting on the session, with no time limit', async () => {
    fetchMock.mockImplementation(hangs);
    const storage = expiredSession();
    let settled = false;
    void client(storage, (url, init) => fetchMock(url, init))
      .auth.getSession()
      .then(() => {
        settled = true;
      });
    await jest.advanceTimersByTimeAsync(55_000);
    expect(settled).toBe(false);
  });

  it('is cut off and tried again, and the session comes back refreshed -- never signed out', async () => {
    fetchMock.mockImplementationOnce(hangs).mockResolvedValueOnce(refreshed());
    const storage = expiredSession();
    const supabase = client(storage, supabaseFetch);

    const pending = supabase.auth.getSession();
    await jest.advanceTimersByTimeAsync(AUTH_TIMEOUT_MS + 1000);
    const { data, error } = await pending;

    expect(error).toBeNull();
    expect(data.session?.access_token).toBe('new-access');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('/auth/v1/token');
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).refresh_token).toBe('refresh-2');
  });

  it('keeps the session when every try is cut off, for the next refresh to restore', async () => {
    fetchMock.mockImplementation(hangs);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = expiredSession();
    const supabase = client(storage, supabaseFetch);

    const pending = supabase.auth.getSession();
    await jest.advanceTimersByTimeAsync(40_000);
    const { data, error } = await pending;

    // Supabase says the refresh couldn't be made, as a retryable failure -- not a refused token.
    expect(error?.name).toBe('AuthRetryableFetchError');
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ name: 'AuthRetryableFetchError' }));
    warn.mockRestore();
    // Three tries in Supabase's 30 s, each cut off at 10 s.
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(data.session).toBeNull();
    // Still stored, so the person stays signed in and the next refresh can restore it.
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).refresh_token).toBe('refresh-1');
  });
});
