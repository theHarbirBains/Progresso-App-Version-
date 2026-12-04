import { AUTH_TIMEOUT_MS, DATA_TIMEOUT_MS, supabaseFetch, timeoutFor } from './supabaseFetch';

const BASE = 'https://project.supabase.co';

let fetchMock: jest.Mock;

/** A request that never answers until it's aborted. */
function hangs(_url: unknown, init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () =>
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
    );
  });
}

beforeEach(() => {
  fetchMock = jest.fn();
  global.fetch = fetchMock;
});

afterEach(() => jest.useRealTimers());

describe('how long a Supabase request may take', () => {
  it('is short for sign-in, longer for the database, unlimited for storage', () => {
    expect(timeoutFor(`${BASE}/auth/v1/token?grant_type=refresh_token`)).toBe(AUTH_TIMEOUT_MS);
    expect(timeoutFor(`${BASE}/rest/v1/workouts?select=*`)).toBe(DATA_TIMEOUT_MS);
    expect(timeoutFor(`${BASE}/rest/v1/rpc/award_my_achievements`)).toBe(DATA_TIMEOUT_MS);
    expect(timeoutFor(`${BASE}/storage/v1/object/profile-montage/a.mp4`)).toBeNull();
  });

  it('cuts off a token refresh that never answers, so Supabase can try again', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(hangs);
    const sent = supabaseFetch(`${BASE}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
    });
    const caught = sent.catch((err: Error) => err);
    await jest.advanceTimersByTimeAsync(AUTH_TIMEOUT_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(((await caught) as Error).name).toBe('AbortError');
  });

  it('answers as fetch does when the request comes back in time', async () => {
    const response = { ok: true } as Response;
    fetchMock.mockResolvedValue(response);
    await expect(supabaseFetch(`${BASE}/rest/v1/users?select=id`)).resolves.toBe(response);
  });

  it('leaves an upload to take as long as it takes', async () => {
    const response = { ok: true } as Response;
    fetchMock.mockResolvedValue(response);
    const init = { method: 'POST' };
    await supabaseFetch(`${BASE}/storage/v1/object/profile-montage/a.mp4`, init);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/storage/v1/object/profile-montage/a.mp4`, init);
  });

  it('still stops when the caller aborts it', async () => {
    fetchMock.mockImplementation(hangs);
    const caller = new AbortController();
    const sent = supabaseFetch(`${BASE}/rest/v1/users?select=id`, { signal: caller.signal });
    caller.abort();
    await expect(sent).rejects.toMatchObject({ name: 'AbortError' });
  });
});
