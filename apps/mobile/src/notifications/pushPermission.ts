import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Push Notifications follows iPhone's own answer (Harbir's call, 2026-12-04): allowing Progresso's
// notifications -- in iPhone's prompt, or later in iPhone Settings -- turns Push Notifications on.
// It never overrides someone who turned it off in Progresso's Settings while iPhone allowed it: the
// phone remembers what it last saw for each person, so only a change to Allow turns it on.

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

const keyFor = (userId: string) => `@progresso/notificationPermission/${userId}`;

/**
 * Whether Push Notifications should be turned on: iPhone allows Progresso's notifications and it
 * isn't on -- because they've just allowed it (not allowed when last seen on this phone), or they've
 * never answered at all. With nothing seen before on this phone, an answer already given stands.
 */
export function turnsPushOn(
  status: NotificationPermission,
  lastSeen: NotificationPermission | null,
  optIn: boolean | null,
): boolean {
  if (status !== 'granted' || optIn === true) return false;
  if (lastSeen === null) return optIn === null;
  return lastSeen !== 'granted';
}

/** iPhone's answer for Progresso's notifications; null off iPhone or where it can't be read. */
export async function notificationPermission(): Promise<NotificationPermission | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted' || status === 'denied' ? status : 'undetermined';
  } catch {
    return null;
  }
}

/** What was last seen on this phone for them; null if nothing yet (or storage can't be read). */
export async function lastSeenPermission(userId: string): Promise<NotificationPermission | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    return raw === 'granted' || raw === 'denied' || raw === 'undetermined' ? raw : null;
  } catch {
    return null;
  }
}

export async function rememberPermission(
  userId: string,
  status: NotificationPermission,
): Promise<void> {
  try {
    await AsyncStorage.setItem(keyFor(userId), status);
  } catch {
    // At worst it's looked at afresh next time.
  }
}
