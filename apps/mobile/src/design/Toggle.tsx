import { Switch } from 'react-native';
import { haptic } from './haptics';
import { colors } from './theme';
import { useAppTheme } from '../theme/appThemeContext';

interface Props {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  /** Defaults to the app theme's accent. */
  accentColor?: string;
  /**
   * The thumb color while ON. Defaults to colors.background -- a plain dark
   * dot, safe against any accent. Pass the theme's own `onAccent` (already
   * computed to contrast against `accentColor`) when a screen has one --
   * without it, a white/near-white accent (the app's own default Workout
   * and Nutrition theme -- see accentColor.ts) makes an ON toggle nearly
   * unreadable: a white thumb on a white track, with no visible circle at
   * all. onAccent is guaranteed dark-on-light or light-on-dark against
   * `accentColor`, so the thumb reads as a distinct dot in either case.
   */
  onAccentColor?: string;
  accessibilityLabel: string;
  testID?: string;
}

// Component Logic: a thin theme wrapper around React Native's own Switch --
// no custom Animated/gesture implementation, since the native control
// already gives correct platform animation, disabled dimming, and
// accessibility switch semantics for free.
export function Toggle({
  value,
  onValueChange,
  disabled,
  accentColor: accentColorProp,
  onAccentColor: onAccentColorProp,
  accessibilityLabel,
  testID,
}: Props) {
  // Unless told otherwise, the app theme's accent and the ink that reads on it.
  const themeAccent = useAppTheme().accent;
  const accentColor = accentColorProp ?? themeAccent.accent;
  const onAccentColor = onAccentColorProp ?? themeAccent.onAccent;
  return (
    <Switch
      testID={testID}
      value={value}
      // Toggle tick (Harbir's pick for section 8): a soft tick as it flips, every switch alike.
      onValueChange={(next) => {
        haptic('selection');
        onValueChange(next);
      }}
      disabled={disabled}
      trackColor={{ false: colors.divider, true: accentColor }}
      thumbColor={value ? onAccentColor : colors.textPrimary}
      ios_backgroundColor={colors.divider}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled), checked: value }}
    />
  );
}
