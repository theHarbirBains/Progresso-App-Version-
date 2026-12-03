import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { MembershipTier } from '../lib/api';
import { AnswerRow } from '../onboarding/AnswerRow';
import { useAppTheme } from '../theme/appThemeContext';
import { MEMBERSHIP_OPTIONS } from './membershipTiers';

interface Props {
  testID: string;
  /** The membership chosen, or none yet. */
  value: MembershipTier | null;
  onChoose: (tier: MembershipTier) => void;
}

/**
 * Onboarding's membership choice (Meet Day, section 9): the three memberships as answer rows on
 * hairlines -- its glyph, its name with "Free" in a pill, its one line, then three short lines on
 * what it includes, each with its glyph -- the one chosen lit with the accent's check. A tap
 * chooses it. (Settings > Membership keeps the full cards, MembershipCards, with every feature
 * listed.)
 */
export function MembershipChoices({ testID, value, onChoose }: Props) {
  const accent = useAppTheme().accent.accent;
  return (
    <View testID={testID}>
      {MEMBERSHIP_OPTIONS.map((option, index) => (
        <View key={option.tier} testID={`${testID}-card-${option.tier}`}>
          <AnswerRow
            testID={`${testID}-${option.tier}`}
            first={index === 0}
            edge={spacing.lg}
            glyph={option.icon}
            title={option.name}
            pill="Free"
            description={option.summary}
            extra={
              <View style={styles.highlights}>
                {option.highlights.map((line) => (
                  <View key={line.text} style={styles.highlight}>
                    <Feather name={line.icon} size={14} color={accent} />
                    <Text style={styles.highlightText}>{line.text}</Text>
                  </View>
                ))}
              </View>
            }
            selected={value === option.tier}
            onPress={() => onChoose(option.tier)}
            accessibilityLabel={`${option.name}, free. ${option.summary} ${option.highlights
              .map((line) => line.text)
              .join(', ')}.`}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  highlights: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  highlight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  highlightText: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
    flex: 1,
  },
});
