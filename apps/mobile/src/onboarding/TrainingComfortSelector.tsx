import { StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../design/theme';
import type { TrainingComfort } from '../lib/api';
import { useAppTheme } from '../theme/appThemeContext';
import { AnswerRow } from './AnswerRow';
import { TRAINING_COMFORT_OPTIONS } from './onboardingOptions';

interface Props {
  testID: string;
  value: TrainingComfort | null;
  onChange: (value: TrainingComfort) => void;
}

const BAR_HEIGHTS = [8, 13, 18, 23];

/** How far along an answer is, as four rising bars filled to its place -- decorative. */
function LevelMeter({ level, accent }: { level: number; accent: string }) {
  return (
    <View
      style={styles.meter}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {BAR_HEIGHTS.map((height, i) => (
        <View
          key={height}
          style={[
            styles.bar,
            { height, backgroundColor: i < level ? accent : colors.hairlineStrong },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * The four answers to "How confident are you in planning and progressing your workouts?", as rows
 * (AnswerRow), each led by its level as four rising bars.
 */
export function TrainingComfortSelector({ testID, value, onChange }: Props) {
  const accent = useAppTheme().accent.accent;
  return (
    <View testID={testID}>
      {TRAINING_COMFORT_OPTIONS.map((option, index) => (
        <AnswerRow
          key={option.value}
          testID={`${testID}-${option.value}`}
          first={index === 0}
          edge={spacing.lg}
          leading={<LevelMeter level={index + 1} accent={accent} />}
          title={option.label}
          description={option.description}
          selected={value === option.value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  meter: {
    width: 28,
    height: 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
  },
  bar: {
    width: 4,
    borderRadius: radii.pill,
  },
});
