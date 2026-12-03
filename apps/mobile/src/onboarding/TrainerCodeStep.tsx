import { View } from 'react-native';
import { TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import type { OnboardingDraft } from './onboardingDraft';
import { onboardingStyles as styles } from './onboardingStyles';

/**
 * Onboarding's Has a trainer been logging your workouts? -- the code their trainer gave them,
 * claimed once the account is made, or one way past it.
 */
export function TrainerCodeStep({
  code,
  onChange,
  onAnswer,
}: {
  code: string | null;
  /** The code as it's typed. */
  onChange: (patch: Partial<OnboardingDraft>) => void;
  /** Skipped, moving on. */
  onAnswer: (patch: Partial<OnboardingDraft>) => void;
}) {
  return (
    <>
      <Text style={styles.stepTitle}>Has a trainer been logging your workouts?</Text>
      <View testID="onboarding-step-trainer-code">
        <Text style={styles.stepExplanation}>
          If a trainer tracked your workouts in Progresso, they gave you a code. Enter it and that
          history becomes yours -- your trainer keeps seeing it too.
        </Text>
        <TextInput
          testID="onboarding-trainer-code-input"
          label="Trainer's code"
          placeholder="e.g. ABCD-2345"
          value={code ?? ''}
          onChangeText={(text) =>
            onChange({
              trainerCode: text,
              hasTrainerCode: text.trim() ? true : null,
            })
          }
          autoCapitalize="characters"
          maxLength={12}
        />
        {/* One way past it: "no" and "later" did the same thing. */}
        <View style={styles.footer}>
          <TextButton
            testID="onboarding-no-trainer-code"
            label="Skip: I Don't Have One"
            onPress={() => onAnswer({ hasTrainerCode: false, trainerCode: null })}
          />
          <Text style={styles.footnote}>
            You can enter it any time in Settings &gt; Trainer Code.
          </Text>
        </View>
      </View>
    </>
  );
}
