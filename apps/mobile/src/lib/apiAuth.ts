/**
 * The sign-in token an API call sends, kept current.
 *
 * Screens hand the API client the token from the app's auth state, which can be a moment behind:
 * back from the background, the token there may have expired while Supabase is still refreshing
 * it, and the API refuses an expired one ("Invalid or expired token"). AuthProvider says where the
 * session's own token comes from (`setTokenSource`); the API client asks it for the current one when
 * the token it was given is about to expire, and for a refreshed one if the API refuses a token
 * anyway -- then tries once more. Without a source (tests, signed out) the token given is sent.
 */

export interface TokenSource {
  /** The session's token, refreshed first if it's about to expire; null when signed out. */
  current(): Promise<string | null>;
  /** A token newer than `stale` -- the session's own if it's already moved on, else a refresh. */
  refreshed(stale: string): Promise<string | null>;
}

let source: TokenSource | null = null;

export function setTokenSource(next: TokenSource | null): void {
  source = next;
}

/** A token within this of expiring is swapped for the session's current one before it's sent. */
export const EXPIRY_MARGIN_MS = 60_000;

function decodeBase64Url(part: string): string {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  return atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
}

/** When a sign-in token (a JWT) expires, in ms; null for anything that isn't one. */
export function tokenExpiresAt(token: string): number | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const claims: unknown = JSON.parse(decodeBase64Url(payload));
    const exp = (claims as { exp?: unknown } | null)?.exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** The token to send: the one given, or the session's current one where that's about to expire. */
export async function tokenToSend(given: string, now: number = Date.now()): Promise<string> {
  const expiresAt = tokenExpiresAt(given);
  if (!source || expiresAt === null || expiresAt - now > EXPIRY_MARGIN_MS) return given;
  const current = await source.current().catch(() => null);
  return current ?? given;
}

/** A token to try again with after the API refused `stale`; null when there's none newer. */
export async function tokenAfterRefusal(stale: string): Promise<string | null> {
  if (!source) return null;
  const next = await source.refreshed(stale).catch(() => null);
  return next && next !== stale ? next : null;
}
