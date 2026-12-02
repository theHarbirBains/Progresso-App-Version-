import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../design/theme';

/**
 * The live workout's footer padding at the bottom. The tab bar steps aside during a live workout
 * (navigation/bottomNavRouting.ts's showsTabBar), so the footer -- Finish -- is the last thing on
 * the screen and clears the home indicator itself.
 */
export function useLiveFooterInset(): { paddingBottom: number } {
  const insets = useSafeAreaInsets();
  return { paddingBottom: spacing.md + insets.bottom };
}
