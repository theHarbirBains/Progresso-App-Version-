/**
 * The fetch the Supabase client uses: sign-in and database requests give up after a while instead
 * of waiting on iOS's own minute-long timeout.
 *
 * Why: an iPhone back from the background can be left holding a connection that never answers.
 * Supabase makes no time limit of its own, and every read that needs the session waits on a token
 * refresh already under way -- so one refresh stuck like that held up every page, while the
 * expired token the app still had was refused by the API ("Invalid or expired token"). Cut off,
 * a refresh is a retryable failure: Supabase tries it again and keeps the person signed in.
 * Uploads and downloads in Storage take as long as they take.
 */

/** A token refresh or sign-in answers in well under a second when the network's there. */
export const AUTH_TIMEOUT_MS = 10_000;

/**
 * A database read or write: the database itself stops any statement after 8 s for a signed-in
 * person (Supabase's default), so this only ever cuts off a request that's stuck.
 */
export const DATA_TIMEOUT_MS = 20_000;

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

/** How long a request to this address may take; null for one with no limit. */
export function timeoutFor(url: string): number | null {
  if (url.includes('/auth/v1/')) return AUTH_TIMEOUT_MS;
  if (url.includes('/rest/v1/')) return DATA_TIMEOUT_MS;
  return null;
}

export function supabaseFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const limit = timeoutFor(urlOf(input));
  if (limit === null) return fetch(input, init);
  const controller = new AbortController();
  // A caller's own abort still aborts it.
  const callerSignal = init?.signal;
  if (callerSignal?.aborted) controller.abort();
  else callerSignal?.addEventListener('abort', () => controller.abort(), { once: true });
  const timer = setTimeout(() => controller.abort(), limit);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}
