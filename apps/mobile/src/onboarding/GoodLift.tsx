import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { springs } from '../design/motion';

const LIGHT = 56;
/** How far apart the three judges' lights come on, left to right. */
export const GOOD_LIFT_STAGGER_MS = 260;
/** How long the three stay lit before the welcome goes on. */
export const GOOD_LIFT_HOLD_MS = 900;
const LIGHT_SPRING = springs.pop;

/**
 * A new account's good lift (Harbir's pick, section 9): a powerlifting meet's three judges' lights.
 * While onboarding's answers save they sit dark -- three hollow rings over "Saving your answers"
 * (App.tsx, in place of a spinner). Then, the account made, they come on one by one in chalk, left
 * to right, each springing into its ring with a light tap, and "Good lift." lands with a success
 * buzz as the third does; a moment later the welcome goes on (`onFinished`). Under Reduce Motion
 * they're simply lit, with the same buzz. VoiceOver hears "Good lift. Your account is ready."
 */
export function GoodLift({
  lit,
  onFinished,
  testID = 'good-lift',
}: {
  /** Off while the answers save; on once the account's made. */
  lit: boolean;
  onFinished?: () => void;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const fills = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const words = useRef(new Animated.Value(lit && reduceMotion ? 1 : 0)).current;
  const finished = useRef(onFinished);
  finished.current = onFinished;

  useEffect(() => {
    if (!lit) return undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let landed = 0;
    const land = () => {
      haptic('success');
      AccessibilityInfo.announceForAccessibility('Good lift. Your account is ready.');
      timers.push(setTimeout(() => finished.current?.(), GOOD_LIFT_HOLD_MS));
    };
    if (reduceMotion) {
      fills.forEach((fill) => fill.setValue(1));
      words.setValue(1);
      land();
      return () => timers.forEach(clearTimeout);
    }
    const animation = Animated.parallel([
      Animated.stagger(
        GOOD_LIFT_STAGGER_MS,
        fills.map((fill) =>
          Animated.spring(fill, { toValue: 1, ...LIGHT_SPRING, useNativeDriver: true }),
        ),
      ),
      Animated.timing(words, {
        toValue: 1,
        duration: 220,
        delay: GOOD_LIFT_STAGGER_MS * 2,
        useNativeDriver: true,
      }),
    ]);
    // A tap as each light comes on, the buzz with the third.
    fills.forEach((_, i) => {
      timers.push(
        setTimeout(() => {
          landed += 1;
          if (landed < fills.length) haptic('light');
          else land();
        }, i * GOOD_LIFT_STAGGER_MS),
      );
    });
    animation.start();
    return () => {
      animation.stop();
      timers.forEach(clearTimeout);
    };
    // Once, as it lights.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lit]);

  return (
    <View testID={testID} style={styles.screen}>
      <View
        style={styles.lights}
        accessible
        accessibilityRole="image"
        accessibilityLabel={lit ? 'Three white lights: good lift' : 'Saving your answers'}
      >
        {fills.map((fill, i) => (
          <View key={i} style={styles.light}>
            <View style={styles.ring} />
            <Animated.View
              testID={`${testID}-light-${i}`}
              style={[
                styles.fill,
                {
                  opacity: fill.interpolate({
                    inputRange: [0, 0.4, 1],
                    outputRange: [0, 1, 1],
                    extrapolate: 'clamp',
                  }),
                  transform: [
                    { scale: fill.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                  ],
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.words}>
        {lit ? (
          <Animated.View
            style={{
              opacity: words,
              transform: [
                { translateY: words.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
              ],
            }}
          >
            <Text testID={`${testID}-title`} style={styles.title}>
              Good lift.
            </Text>
            <Text style={styles.line}>Your account is ready.</Text>
          </Animated.View>
        ) : (
          <Text testID={`${testID}-saving`} style={styles.line}>
            Saving your answers
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.background,
  },
  lights: {
    flexDirection: 'row',
    gap: spacing.xl,
  },
  light: {
    width: LIGHT,
    height: LIGHT,
  },
  // A light not on: a hollow ring, under the chalk once it is.
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: LIGHT,
    height: LIGHT,
    borderRadius: LIGHT / 2,
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  // Chalk, with a soft glow of its own.
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: LIGHT,
    height: LIGHT,
    borderRadius: LIGHT / 2,
    backgroundColor: colors.chalk,
    shadowColor: colors.chalk,
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
  },
  // Room for the words either way, so nothing moves as they change.
  words: {
    minHeight: 64,
    alignItems: 'center',
  },
  title: {
    ...typeScale.title1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
