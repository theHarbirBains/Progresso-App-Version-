import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { RankClimb } from '../achievements/RankClimb';
import { RankExplainerPage } from '../achievements/RankExplainerPage';
import { SecondaryButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { HowProgressoWorks } from './HowProgressoWorks';
import { onboardingStyles as styles } from './onboardingStyles';

/**
 * Onboarding's How Progresso works: what it does with everything logged, set up by their answers,
 * then the rank -- its full explanation a page of its own, opened from here.
 */
export function HowItWorksStep({
  nutrition,
  coaching,
}: {
  /** Nutrition in the membership. */
  nutrition: boolean;
  /** Trainer Mode in the membership. */
  coaching: boolean;
}) {
  const [ranksOpen, setRanksOpen] = useState(false);
  return (
    <>
      <Text style={styles.stepTitle}>How Progresso works</Text>
      <View testID="onboarding-step-how-it-works">
        <Text style={styles.stepExplanation}>
          What it does with everything you log -- set up by your answers.
        </Text>
        <HowProgressoWorks
          testID="onboarding-how-it-works"
          nutrition={nutrition}
          coaching={coaching}
        />
        <Text style={local.ranksTitle}>Your rank</Text>
        <Text style={styles.stepExplanation}>
          Everything you do in Progresso earns points toward a rank that&apos;s yours for life, from
          Bronze to Legacy.
        </Text>
        <RankClimb testID="onboarding-rank" />
        <SecondaryButton
          testID="onboarding-ranks-open"
          label="See How Ranks Work"
          icon="info"
          onPress={() => setRanksOpen(true)}
        />
      </View>
      <RankExplainerPage visible={ranksOpen} onClose={() => setRanksOpen(false)} />
    </>
  );
}

const local = StyleSheet.create({
  // The rank after what it does.
  ranksTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
});
