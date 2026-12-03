import { Animated, StyleSheet } from 'react-native';
import { AppHeader, TITLE_COLLAPSED_AT } from '../design/AppHeader';
import { Text } from '../design/Text';
import { colors, typeScale } from '../design/theme';

interface Props {
  /** The section's scroll: the title eases smaller as it scrolls. */
  scrollY: Animated.Value;
  testID?: string;
}

/**
 * Progress's bar (Meet Day): the side menu's button on the left -- Achievements are in the menu
 * (Harbir's call, 2026-12-03) -- and "Progress" large and centred in the bar itself, at the very
 * top of the page (his call the same day: under the bar it sat too low). It eases a little smaller
 * as the section scrolls, and stretches a touch on a pull past the top.
 */
export function ProgressHeader({ scrollY, testID }: Props) {
  const scale = scrollY.interpolate({
    inputRange: [-160, 0, TITLE_COLLAPSED_AT],
    outputRange: [1.1, 1, 0.72],
    extrapolate: 'clamp',
  });
  return (
    <AppHeader
      testID={testID}
      large
      scrollY={scrollY}
      title="Progress"
      menu
      titleContent={
        <Animated.View testID="progress-title" style={{ transform: [{ scale }] }}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            Progress
          </Text>
        </Animated.View>
      }
    />
  );
}

const styles = StyleSheet.create({
  title: {
    ...typeScale.largeTitle,
    color: colors.textPrimary,
  },
});
