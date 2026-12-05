import {
  EXPIRY_MARGIN_MS,
  forgetRefreshes,
  REFRESH_GAP_MS,
  setTokenSource,
  tokenAfterRefusal,
  tokenExpiresAt,
  tokenToSend,
  type TokenSource,
} from './apiAuth';

const NOW = Date.UTC(2026, 11, 4, 12, 0);

/** A JWT-shaped token expiring at `expiresAt` (ms) -- only its claims matter here. */
function jwtExpiringAt(expiresAt: number, label = 'a'): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'ES256', typ: 'JWT' })}.${encode({ sub: label, exp: Math.floor(expiresAt / 1000) })}.sig`;
}

function source(overrides: Partial<TokenSource> = {}): TokenSource {
  return {
    current: jest.fn().mockResolvedValue('current-token'),
    refreshed: jest.fn().mockResolvedValue('refreshed-token'),
    ...overrides,
  };
}

afterEach(() => {
  setTokenSource(null);
  forgetRefreshes();
});

describe('when a sign-in token expires', () => {
  it('reads it from the token itself', () => {
    expect(tokenExpiresAt(jwtExpiringAt(NOW + 3_600_000))).toBe(NOW + 3_600_000);
  });

  it('is unknown for anything that isn’t a token', () => {
    expect(tokenExpiresAt('token-abc')).toBeNull();
    expect(tokenExpiresAt('a.%%%.c')).toBeNull();
    expect(tokenExpiresAt('')).toBeNull();
  });
});

describe('the token an API call sends', () => {
  it('is the one given while it has a while to run', async () => {
    const tokens = source();
    setTokenSource(tokens);
    const fresh = jwtExpiringAt(NOW + 30 * 60_000);
    expect(await tokenToSend(fresh, NOW)).toBe(fresh);
    expect(tokens.current).not.toHaveBeenCalled();
  });

  it('is the session’s current one where the one given has expired or nearly', async () => {
    setTokenSource(source());
    expect(await tokenToSend(jwtExpiringAt(NOW - 60_000), NOW)).toBe('current-token');
    expect(await tokenToSend(jwtExpiringAt(NOW + EXPIRY_MARGIN_MS - 1000), NOW)).toBe(
      'current-token',
    );
  });

  it('stays the one given with no session to ask, or when asking fails', async () => {
    const expired = jwtExpiringAt(NOW - 60_000);
    expect(await tokenToSend(expired, NOW)).toBe(expired);
    setTokenSource(source({ current: jest.fn().mockRejectedValue(new Error('offline')) }));
    expect(await tokenToSend(expired, NOW)).toBe(expired);
    setTokenSource(source({ current: jest.fn().mockResolvedValue(null) }));
    expect(await tokenToSend(expired, NOW)).toBe(expired);
  });
});

describe('a token to try again with after the API refused one', () => {
  it('is a newer one, never the same', async () => {
    setTokenSource(source());
    expect(await tokenAfterRefusal('stale')).toBe('refreshed-token');
    setTokenSource(source({ refreshed: jest.fn().mockResolvedValue('stale') }));
    expect(await tokenAfterRefusal('stale')).toBeNull();
  });

  it('is one refresh for refusals arriving together', async () => {
    let done: (token: string) => void = () => undefined;
    const refreshed = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          done = resolve;
        }),
    );
    setTokenSource(source({ refreshed }));

    const both = Promise.all([tokenAfterRefusal('stale'), tokenAfterRefusal('stale')]);
    done('refreshed-token');

    expect(await both).toEqual(['refreshed-token', 'refreshed-token']);
    expect(refreshed).toHaveBeenCalledTimes(1);
  });

  it('never refreshes again straight away when the token it handed out is refused too', async () => {
    let now = NOW;
    const clock = () => now;
    const refreshed = jest.fn().mockResolvedValueOnce('token-2').mockResolvedValueOnce('token-3');
    setTokenSource(source({ refreshed }));

    expect(await tokenAfterRefusal('token-1', clock)).toBe('token-2');
    // The API refuses the new one as well: another refresh wouldn't help, and would churn.
    now += 1_000;
    expect(await tokenAfterRefusal('token-2', clock)).toBeNull();
    expect(refreshed).toHaveBeenCalledTimes(1);

    // A while later, it's worth one more try.
    now += REFRESH_GAP_MS;
    expect(await tokenAfterRefusal('token-2', clock)).toBe('token-3');
  });

  it('is none when signed out, without a source, or when refreshing fails', async () => {
    expect(await tokenAfterRefusal('stale')).toBeNull();
    setTokenSource(source({ refreshed: jest.fn().mockResolvedValue(null) }));
    expect(await tokenAfterRefusal('stale')).toBeNull();
    setTokenSource(source({ refreshed: jest.fn().mockRejectedValue(new Error('Invalid')) }));
    expect(await tokenAfterRefusal('stale')).toBeNull();
  });
});
