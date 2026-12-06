import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { Feather } from '@expo/vector-icons';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { Press } from '../design/Press';

interface Props {
  testID: string;
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  /** Can't be picked right now (a pick-several question already has its most): dimmed. */
  disabled?: boolean;
  /** Defaults to the app theme's accent. */
  accentColor?: string;
}

/** A single selectable card used for every "pick one" question (onboarding's gender/fitness goal/experience/frequency/training style, and Calorie Estimation's activity level). */
export function OnboardingOptionCard({
  testID,
  label,
  description,
  selected,
  onPress,
  disabled = false,
  accentColor: accentColorProp,
}: Props) {
  // Unless told otherwise, the app theme's accent.
  const themeAccent = useAppTheme().accent.accent;
  const accentColor = accentColorProp ?? themeAccent;
  return (
    <Press
      testID={testID}
      style={[styles.card, selected && { borderColor: accentColor }, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
    >
      <View style={styles.body}>
        <Text style={[styles.label, selected && { color: accentColor }]}>{label}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      {selected ? <Feather name="check-circle" size={20} color={accentColor} /> : null}
    </Press>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  body: {
    flex: 1,
    marginRight: spacing.md,
  },
  label: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    fontFamily: fonts.display,
  },
  disabled: {
    opacity: 0.45,
  },
  description: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
});
