import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useAppTheme } from '../theme/appThemeContext';

interface Props {
  testID: string;
  /** One per part of onboarding (stepPlace): how many steps it asks, and how many are done or showing. */
  sections: { steps: number; done: number }[];
}

// The fill eases to where it now is, without a bounce.
const FILL_SPRING = { stiffness: 220, damping: 30, mass: 1 } as const;

/**
 * Onboarding's progress (Meet Day, section 9 -- Harbir's pick: thin part bars): a hairline-thin
 * bar per part (About You, Your Training, ...), each filling in the accent as its steps go by --
 * a handful of parts to read at a glance, rather than a dash per question. A fill moves to its new
 * length on the native driver (scaled from its left end); under Reduce Motion it just changes.
 * Hidden from VoiceOver: the step's own "About You · 2 of 6" line says the same in words.
 */
export function OnboardingProgress({ testID, sections }: Props) {
  const { accent: theme } = useAppTheme();
  return (
    <View
      testID={testID}
      style={styles.row}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {sections.map((section, i) => (
        <View key={i} testID={`${testID}-section-${i}`} style={styles.track}>
          <Fill
            testID={`${testID}-section-${i}-fill`}
            share={section.steps > 0 ? Math.min(1, section.done / section.steps) : 0}
            color={theme.accent}
          />
        </View>
      ))}
    </View>
  );
}

function Fill({ testID, share, color }: { testID: string; share: number; color: string }) {
  const reduceMotion = useReduceMotionPreference();
  const scale = useRef(new Animated.Value(share)).current;
  useEffect(() => {
    if (reduceMotion) {
      scale.setValue(share);
      return undefined;
    }
    const animation = Animated.spring(scale, {
      toValue: share,
      ...FILL_SPRING,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [share, reduceMotion, scale]);
  return (
    <Animated.View
      testID={testID}
      style={[
        styles.fill,
        { backgroundColor: color, transform: [{ scaleX: scale }], transformOrigin: 'left' },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  track: {
    flex: 1,
    height: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.hairlineStrong,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
});
