import * as Crypto from 'expo-crypto';

/**
 * Idempotency keys for the app's own writes (Harbir's quality pass, 2026-12-03: a double tap or a
 * retried request must never make a second workout or food log). A row's id is chosen here,
 * before it's sent, and the same id is sent again on a retry -- so a request that landed but
 * whose answer was lost can't land twice: the second send finds its row already there.
 */
export function newIdempotencyKey(): string {
  return Crypto.randomUUID();
}

/**
 * Whether Postgres refused a row because one with its id is there already -- an earlier send of
 * the same row landed. Only the primary key counts: any other unique rule broken is a real error.
 */
export function alreadySaved(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  return error?.code === '23505' && /_pkey\b/.test(error.message ?? '');
}
