import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton, TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';

type Glyph = keyof typeof Feather.glyphMap;

interface Props {
  testID: string;
  icon: Glyph;
  title: string;
  description: string;
  /** What allowing it gives, a line each with its glyph. */
  points?: { icon: Glyph; text: string }[];
  connectLabel: string;
  skipLabel: string;
  onConnect: () => void;
  onSkip: () => void;
  /** True while Connect's own work (e.g. a system permission prompt) is in progress; blocks both actions. */
  connectBusy?: boolean;
}

/**
 * Generic "ask for a permission or connection, or skip" onboarding step (Meet Day, section 9):
 * its glyph plain in the accent, the question in `title1` as every step's is, a line, and what
 * allowing it gives as rows on hairlines, each with a plain glyph -- then Allow and Not Now
 * beneath. No card, no ringed well. The caller decides what Connect does.
 */
export function PermissionStep({
  testID,
  icon,
  title,
  description,
  points = [],
  connectLabel,
  skipLabel,
  onConnect,
  onSkip,
  connectBusy = false,
}: Props) {
  const accent = useAppTheme().accent.accent;
  return (
    <View testID={testID} style={styles.container}>
      <View>
        <Feather name={icon} size={32} color={accent} style={styles.icon} />
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.description}>{description}</Text>
        {points.length > 0 ? (
          <View style={styles.points}>
            {points.map((point, index) => (
              <View key={point.text} style={[styles.point, index > 0 && styles.pointDivider]}>
                <View style={styles.pointGlyph}>
                  <Feather name={point.icon} size={20} color={colors.textSecondary} />
                </View>
                <Text style={styles.pointText}>{point.text}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        <PrimaryButton
          testID={`${testID}-connect`}
          label={connectLabel}
          onPress={onConnect}
          loading={connectBusy}
        />
        <TextButton
          testID={`${testID}-skip`}
          label={skipLabel}
          onPress={onSkip}
          disabled={connectBusy}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  icon: {
    marginBottom: spacing.lg,
  },
  title: {
    ...typeScale.title1,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  description: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  // What allowing it gives: rows on hairlines, under a hairline of their own.
  points: {
    marginTop: spacing.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  pointDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pointGlyph: {
    width: 28,
    alignItems: 'center',
  },
  pointText: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
    flex: 1,
  },
  actions: {
    gap: spacing.sm,
  },
});
