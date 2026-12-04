import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Opening the Notification Centre clears the Feed bell's counter (Harbir's call, 2026-12-04):
 * everything in it is read as it opens (NotificationsScreen), and its setup reminders -- no workout
 * split, no nutrition targets -- stop counting once they've been shown there. This is what the
 * bell needs to know of a visit, shared between the two pages:
 *
 * - when the centre was last opened this session, so Feed reads its counter again on coming back
 *   rather than waiting out its staleness window (lib/focusFreshness.ts) -- the visit is one hop
 *   away and changes it;
 * - the request reading everything, so that read waits for it and never counts what it's reading;
 * - which reminders were shown, kept on the phone per person: a reminder counts only until it's
 *   been seen, and again only once it has gone away and come back.
 */

/** A setup reminder the centre shows, by key. */
export type CentreReminder = 'no-split' | 'no-nutrition-goals';

const storageKey = (userId: string) => `@progresso/notificationCentre/${userId}`;

const openedAt = new Map<string, number>();
const reading = new Map<string, Promise<unknown>>();
const seen = new Map<string, Set<CentreReminder>>();

/** The centre has opened, reading everything in it with `read`. */
export function noteCentreOpened(userId: string, read: Promise<unknown>): void {
  openedAt.set(userId, Date.now());
  reading.set(
    userId,
    read.catch(() => undefined),
  );
}

/** Whether the centre has been opened since `since` (never read: any time). */
export function centreOpenedSince(userId: string, since: number | null): boolean {
  const at = openedAt.get(userId);
  return at !== undefined && (since === null || at >= since);
}

/** Settles once the centre's last read-everything has (at once without one). */
export function afterCentreRead(userId: string): Promise<unknown> {
  return reading.get(userId) ?? Promise.resolve();
}

/** The reminders the centre is showing now: these have been seen, and only these. */
export async function noteRemindersShown(
  userId: string,
  reminders: CentreReminder[],
): Promise<void> {
  seen.set(userId, new Set(reminders));
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(reminders));
  } catch {
    // Kept for this session at least; counted again next time the app opens.
  }
}

/** The reminders seen in the centre -- none if it's never been opened on this phone. */
export async function seenReminders(userId: string): Promise<Set<CentreReminder>> {
  const known = seen.get(userId);
  if (known) return known;
  try {
    const stored = await AsyncStorage.getItem(storageKey(userId));
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    const reminders = new Set(
      (Array.isArray(parsed) ? parsed : []).filter(
        (key): key is CentreReminder => key === 'no-split' || key === 'no-nutrition-goals',
      ),
    );
    // A visit made while this was read wins.
    if (!seen.has(userId)) seen.set(userId, reminders);
    return seen.get(userId) ?? reminders;
  } catch {
    return new Set();
  }
}

/** Forgets every visit in memory (tests; sign-out leaves the phone's record for next time). */
export function forgetCentreVisits(): void {
  openedAt.clear();
  reading.clear();
  seen.clear();
}
