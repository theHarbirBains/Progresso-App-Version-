import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TutorialKey } from './tutorials';

/** How a tutorial was left: watched (to the end, or closed part way) or skipped when offered. */
export type TutorialOutcome = 'done' | 'skipped';

export type TutorialsSeen = Partial<Record<TutorialKey, TutorialOutcome>>;

const keyFor = (userId: string) => `@progresso/tutorials/${userId}`;

/**
 * Which tutorials each person has been offered on this phone (Harbir's pick: remembered on the
 * phone, per person). Either outcome means it's never offered again, until Settings > Support &
 * About > Show Tutorials Again forgets them all. Storage that can't be read reads as nothing seen,
 * so the worst it does is offer one again.
 */
export async function readTutorialsSeen(userId: string): Promise<TutorialsSeen> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as TutorialsSeen) : {};
  } catch {
    return {};
  }
}

export async function rememberTutorial(
  userId: string,
  key: TutorialKey,
  outcome: TutorialOutcome,
): Promise<void> {
  try {
    const seen = await readTutorialsSeen(userId);
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify({ ...seen, [key]: outcome }));
  } catch {
    // Non-critical: at worst it's offered again.
  }
}

export async function forgetTutorials(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(userId));
  } catch {
    // Non-critical.
  }
}
