import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { decryptHealthToken, encryptHealthToken } from '../health-token-crypto';

// Signing in to Oura (OAuth2 with PKCE) and checking what Oura sends us. Pure functions, so each
// is tested on its own; the service puts them together.

/** How long someone has to finish signing in to Oura. */
export const SIGN_IN_WINDOW_MS = 10 * 60_000;

/** What the sign-in state carries: who's connecting, and the PKCE verifier for the code. */
export interface SignInState {
  userId: string;
  verifier: string;
  expiresAt: number;
}

// The state is sealed with HEALTH_TOKEN_KEY, bound to this purpose (never a connection's id), so
// it can't be read, forged, or swapped for a stored token.
const STATE_PURPOSE = 'oura-sign-in-state';

function base64url(bytes: Buffer): string {
  return bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A PKCE pair: the verifier kept by us, the challenge sent to Oura (S256). */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function sealState(state: SignInState, key: Buffer): string {
  const sealed = encryptHealthToken(
    JSON.stringify({ u: state.userId, v: state.verifier, e: state.expiresAt }),
    key,
    STATE_PURPOSE,
  );
  return base64url(Buffer.from(sealed, 'utf8'));
}

/** The state Oura sent back, or null if it isn't one of ours or has run out. */
export function openState(raw: string, key: Buffer, now: number): SignInState | null {
  try {
    const sealed = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(
      'utf8',
    );
    const parsed = JSON.parse(decryptHealthToken(sealed, key, STATE_PURPOSE)) as {
      u?: unknown;
      v?: unknown;
      e?: unknown;
    };
    if (
      typeof parsed.u !== 'string' ||
      typeof parsed.v !== 'string' ||
      typeof parsed.e !== 'number'
    ) {
      return null;
    }
    if (parsed.e < now) return null;
    return { userId: parsed.u, verifier: parsed.v, expiresAt: parsed.e };
  } catch {
    return null;
  }
}

/**
 * Whether a webhook really came from Oura: an HMAC-SHA256 of its timestamp and body with the
 * client secret, in hex. Checked against the bytes received, and against the body re-serialised as
 * Oura's own example does, in case the two differ by whitespace.
 */
export function ouraSignatureValid(
  signature: string | undefined,
  timestamp: string | undefined,
  rawBody: Buffer | undefined,
  parsedBody: unknown,
  clientSecret: string,
): boolean {
  if (!signature || !timestamp || !clientSecret) return false;
  const bodies = new Set<string>();
  if (rawBody) bodies.add(rawBody.toString('utf8'));
  if (parsedBody !== undefined) bodies.add(JSON.stringify(parsedBody));
  const given = Buffer.from(signature.trim().toUpperCase(), 'utf8');
  for (const body of bodies) {
    const expected = Buffer.from(
      createHmac('sha256', clientSecret)
        .update(timestamp + body)
        .digest('hex')
        .toUpperCase(),
      'utf8',
    );
    if (expected.length === given.length && timingSafeEqual(expected, given)) return true;
  }
  return false;
}
