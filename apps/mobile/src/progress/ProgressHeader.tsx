import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { AppHeader } from '../design/AppHeader';
import { progressStyles as styles } from './progressStyles';

interface Props {
  /** Opens the app-level side menu, in whichever mode is currently active. */
  /** Achievements, from the header's award: they lived in the side menu, which went. */
  onOpenAchievements: () => void;
  /** The "PROGRESS" eyebrow's color -- the active mode's accent (Workout blue today; Progress is Workout-only). */
  accentColor: string;
  /** Optional content placed between the chrome row and the heading -- unused since the Workout/Nutrition toggle was replaced by dedicated bottom-nav tabs; kept for any future caller that wants a similar slot. */
  modeToggle?: ReactNode;
  /** Defaults to true. The Overview tab already shows its own "Your Progress" stat card right below this header, making the "Track Your Growth" heading + supporting text redundant there -- pass false to hide them, while keeping the eyebrow-less spacing otherwise identical. */
  showHeading?: boolean;
  testID?: string;
}

/**
 * Progress's own header: a centered "Progress" title row (hamburger left,
 * balanced by an equal-width empty spacer on the right -- no notification
 * bell any more, matching every page's header now; the symmetric-slot
 * centering pattern itself is unchanged, see design/AppHeader.tsx), then
 * the Workout/Nutrition mode toggle, then -- only outside the Overview
 * tab, see `showHeading` -- a compact eyebrow + heading + supporting text
 * ("PROGRESS" / "Track Your Growth" / "Consistency today. A stronger
 * tomorrow."). Progress's *internal* section navigation is the horizontal
 * UnderlineTabs row below this header, not this component -- the two are
 * unrelated concerns.
 */
export function ProgressHeader({
  onOpenAchievements,
  accentColor,
  modeToggle,
  showHeading = true,
  testID,
}: Props) {
  return (
    <View testID={testID}>
      <AppHeader
        title="Progress"
        rightAction={{
          icon: 'award',
          onPress: onOpenAchievements,
          accessibilityLabel: 'Achievements',
          testID: 'progress-open-achievements',
        }}
      />

      {modeToggle ? <View style={styles.modeToggleWrap}>{modeToggle}</View> : null}

      {showHeading ? (
        <View style={styles.headingBlock}>
          <Text style={[styles.eyebrow, { color: accentColor }]}>PROGRESS</Text>
          <Text style={styles.heading}>Track Your Growth</Text>
          <Text testID="progress-header-subtitle" style={styles.headingSupporting}>
            Consistency today.{'\n'}A stronger tomorrow.
          </Text>
        </View>
      ) : null}
    </View>
  );
}
