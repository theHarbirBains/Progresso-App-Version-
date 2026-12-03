import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { onboardingStyles as styles } from './onboardingStyles';

/**
 * Onboarding's last step once the account is made but its email waits to be confirmed: everything
 * answered is saved, and finishes setting up the account at their first sign-in.
 */
export function CheckYourEmail({ email, onSignIn }: { email: string; onSignIn: () => void }) {
  const { accent } = useAppTheme();
  return (
    <View testID="onboarding-step-create-account-confirmation">
      <Feather name="mail" size={32} color={accent.accent} style={local.mark} />
      <Text style={styles.stepTitle}>Check your email</Text>
      <Text style={styles.stepExplanation}>
        We sent a confirmation link to <Text style={local.email}>{email}</Text>. Confirm your email,
        then sign in -- everything you answered is saved and will finish setting up your account
        automatically.
      </Text>
      <TextButton
        testID="onboarding-create-account-back-to-sign-in"
        label="Back to sign in"
        onPress={onSignIn}
      />
    </View>
  );
}

const local = StyleSheet.create({
  // The step's glyph over its title, plain in the accent.
  mark: {
    marginBottom: spacing.lg,
  },
  email: {
    ...typeScale.subhead,
    fontFamily: fonts.displaySemibold,
    color: colors.textPrimary,
  },
});
