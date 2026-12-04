import { createHash, createHmac, randomBytes } from 'node:crypto';
import { openState, ouraSignatureValid, pkcePair, sealState } from './oura-auth';

const KEY = randomBytes(32);
const NOW = Date.UTC(2026, 11, 4, 12, 0);

describe('signing in to Oura', () => {
  it('makes a PKCE pair Oura can check: the challenge is the verifier’s SHA-256, base64url', () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expected = createHash('sha256')
      .update(verifier)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(challenge).toBe(expected);
    expect(pkcePair().verifier).not.toBe(verifier);
  });

  it('seals who’s connecting into the state, safe in a URL, and opens it again', () => {
    const state = sealState(
      { userId: 'user-1', verifier: 'v'.repeat(43), expiresAt: NOW + 1 },
      KEY,
    );
    expect(state).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(openState(state, KEY, NOW)).toEqual({
      userId: 'user-1',
      verifier: 'v'.repeat(43),
      expiresAt: NOW + 1,
    });
  });

  it('refuses a state that has run out, been changed, or isn’t ours', () => {
    const state = sealState({ userId: 'user-1', verifier: 'v', expiresAt: NOW - 1 }, KEY);
    expect(openState(state, KEY, NOW)).toBeNull();
    const fresh = sealState({ userId: 'user-1', verifier: 'v', expiresAt: NOW + 60_000 }, KEY);
    const middle = Math.floor(fresh.length / 2);
    const changed = `${fresh.slice(0, middle)}${fresh[middle] === 'A' ? 'B' : 'A'}${fresh.slice(middle + 1)}`;
    expect(openState(changed, KEY, NOW)).toBeNull();
    expect(openState(fresh, randomBytes(32), NOW)).toBeNull();
    expect(openState('not-a-state', KEY, NOW)).toBeNull();
  });
});

describe('a webhook from Oura', () => {
  const SECRET = 'client-secret';
  const body = { event_type: 'update', data_type: 'sleep', object_id: 'abc', user_id: 'u1' };
  const raw = Buffer.from(JSON.stringify(body));
  const sign = (timestamp: string, text: string, secret = SECRET) =>
    createHmac('sha256', secret)
      .update(timestamp + text)
      .digest('hex')
      .toUpperCase();

  it('is Oura’s when its signature is the HMAC of its timestamp and body', () => {
    const signature = sign('1733313600', raw.toString());
    expect(ouraSignatureValid(signature, '1733313600', raw, body, SECRET)).toBe(true);
    expect(ouraSignatureValid(signature.toLowerCase(), '1733313600', raw, body, SECRET)).toBe(true);
  });

  it('is checked against the body as parsed too, should the bytes differ by whitespace', () => {
    const spaced = Buffer.from(JSON.stringify(body, null, 2));
    const signature = sign('1733313600', JSON.stringify(body));
    expect(ouraSignatureValid(signature, '1733313600', spaced, body, SECRET)).toBe(true);
  });

  it('isn’t Oura’s with another secret, timestamp or body, or without the headers', () => {
    const signature = sign('1733313600', raw.toString());
    expect(
      ouraSignatureValid(
        sign('1733313600', raw.toString(), 'other'),
        '1733313600',
        raw,
        body,
        SECRET,
      ),
    ).toBe(false);
    expect(ouraSignatureValid(signature, '1733313601', raw, body, SECRET)).toBe(false);
    expect(ouraSignatureValid(signature, '1733313600', Buffer.from('{}'), {}, SECRET)).toBe(false);
    expect(ouraSignatureValid(undefined, '1733313600', raw, body, SECRET)).toBe(false);
    expect(ouraSignatureValid(signature, undefined, raw, body, SECRET)).toBe(false);
    expect(ouraSignatureValid(signature, '1733313600', raw, body, '')).toBe(false);
  });
});
