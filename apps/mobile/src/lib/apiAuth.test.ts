import {
  EXPIRY_MARGIN_MS,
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

afterEach(() => setTokenSource(null));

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

  it('is none when signed out, without a source, or when refreshing fails', async () => {
    expect(await tokenAfterRefusal('stale')).toBeNull();
    setTokenSource(source({ refreshed: jest.fn().mockResolvedValue(null) }));
    expect(await tokenAfterRefusal('stale')).toBeNull();
    setTokenSource(source({ refreshed: jest.fn().mockRejectedValue(new Error('Invalid')) }));
    expect(await tokenAfterRefusal('stale')).toBeNull();
  });
});
