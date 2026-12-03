import type { Animated } from 'react-native';
import { AppHeader } from '../design/AppHeader';

interface Props {
  /** The tab's scroll: the bar's small title fades in as the page's large one folds away. */
  scrollY: Animated.Value;
  testID?: string;
}

/**
 * Progress's bar (Meet Day): the side menu's button on the left -- Achievements are in the menu
 * (Harbir's call, 2026-12-03) -- and "Progress" small in the middle once the page's own large
 * title has folded away under it (ProgressOverviewScreen's LargeTitle).
 */
export function ProgressHeader({ scrollY, testID }: Props) {
  return <AppHeader testID={testID} large scrollY={scrollY} title="Progress" menu />;
}
