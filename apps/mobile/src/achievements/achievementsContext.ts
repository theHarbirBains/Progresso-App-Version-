import { createContext, useContext } from 'react';
import type {
  AchievementAward,
  AchievementDefinition,
  AchievementProgressRow,
} from './achievementQueries';

// The signed-in person's achievements as every component reads them. Kept apart from
// AchievementsProvider (which reads Supabase), so a component that only shows them never pulls
// the database client in with it -- the same split as the app theme and membership.

/** Levels awarded together, to show as one unlock -- with the AP before and after. */
export interface UnlockBatch {
  id: string;
  awards: { award: AchievementAward; definition: AchievementDefinition }[];
  pointsBefore: number;
  pointsAfter: number;
}

export interface AchievementsValue {
  definitions: AchievementDefinition[];
  awards: AchievementAward[];
  /** Where you stand on each, as of the last award run. */
  progress: AchievementProgressRow[];
  /** Lifetime AP: the sum of every award. */
  points: number;
  /**
   * The most lifetime AP you've ever had -- never below `points`. Rewards follow it (the frame
   * round your picture, the rank themes), so a level taken back never takes one away.
   */
  peakPoints: number;
  loading: boolean;
  error: string | null;
  /** Asks the server to award whatever's been reached since. */
  evaluate: () => Promise<void>;
  /** Unlocks waiting to be shown, oldest first. */
  unlocks: UnlockBatch[];
  dismissUnlock: () => void;
}

/** Without a provider (a test, a component on its own): nothing earned, nothing to do. */
export const AchievementsContext = createContext<AchievementsValue>({
  definitions: [],
  awards: [],
  progress: [],
  points: 0,
  peakPoints: 0,
  loading: false,
  error: null,
  evaluate: async () => undefined,
  unlocks: [],
  dismissUnlock: () => undefined,
});

export function useAchievements(): AchievementsValue {
  return useContext(AchievementsContext);
}

/**
 * Your own peak, for the frame round your own picture -- undefined until your achievements are in,
 * so a Bronze frame never shows before your own.
 */
export function useOwnRankPeak(): number | undefined {
  const { definitions, peakPoints } = useAchievements();
  return definitions.length > 0 ? peakPoints : undefined;
}
