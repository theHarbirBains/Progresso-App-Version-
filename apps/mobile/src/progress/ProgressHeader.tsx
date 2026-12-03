import type { Animated } from 'react-native';
import { AppHeader } from '../design/AppHeader';

interface Props {
  /** Achievements, from the header's award: Progress is their hub. */
  onOpenAchievements: () => void;
  /** The tab's scroll: the bar's small title fades in as the page's large one folds away. */
  scrollY: Animated.Value;
  testID?: string;
}

/**
 * Progress's bar (Meet Day): the award on the right, and "Progress" small in the middle once the
 * page's own large title has folded away under it (ProgressOverviewScreen's LargeTitle).
 */
export function ProgressHeader({ onOpenAchievements, scrollY, testID }: Props) {
  return (
    <AppHeader
      testID={testID}
      large
      scrollY={scrollY}
      title="Progress"
      rightAction={{
        icon: 'award',
        onPress: onOpenAchievements,
        accessibilityLabel: 'Achievements',
        testID: 'progress-open-achievements',
      }}
    />
  );
}
