import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { haptic } from '../design/haptics';
import { RollingNumber } from '../design/RollingNumber';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { fromKg, roundWeight } from '../lib/units';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { formatCardDuration } from './workoutFormat';

/** How far apart the three big lights come on. */
export const FINISH_LIGHT_MS = 260;
/** How long the totals stay once they're in, before the moment gives way to Share. */
export const FINISH_HOLD_MS = 1800;
const LIGHT = 18;

/** The saved workout's totals, as its share card reads them -- null until they're read. */
export interface FinishTotals {
  durationMinutes: number | null;
  totalSets: number;
  totalVolumeKg: number;
  recordCount: number;
}

interface Props {
  totals: FinishTotals | null;
  weightUnit: 'kg' | 'lb';
  /** It has given way: the Share page is all that's left. */
  onDone: () => void;
  testID?: string;
}

/**
 * The finish (Harbir's pick: "a real finish"): over the Share page, as a workout is finished, the
 * judges' three lights come on big, one by one, a tick each and success on the third -- then
 * "Workout complete" and the saved workout's totals rolling in (its time, sets, volume and
 * records, read back from what was saved, never worked out here). After a beat it fades to the
 * Share page; a tap gives way at once. Under Reduce Motion the lights are simply lit and the
 * totals plain, and it still fades. VoiceOver hears it as one sentence and can tap past it.
 */
export function FinishMoment({ totals, weightUnit, onDone, testID }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const lights = useRef([0, 1, 2].map(() => new Animated.Value(reduceMotion ? 1 : 0))).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [lit, setLit] = useState(reduceMotion);
  const leaving = useRef(false);

  // The three lights, one by one -- a tick each, and success as the third comes on.
  useEffect(() => {
    if (reduceMotion) {
      haptic('success');
      return;
    }
    const timers = lights.map((light, i) =>
      setTimeout(
        () => {
          haptic(i === 2 ? 'success' : 'selection');
          Animated.spring(light, {
            toValue: 1,
            stiffness: 420,
            damping: 38,
            mass: 1,
            useNativeDriver: true,
          }).start();
          if (i === 2) setLit(true);
        },
        FINISH_LIGHT_MS * (i + 1),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [reduceMotion, lights]);

  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true }).start(() =>
      onDone(),
    );
  }

  // Once the lights are on and the totals are in, a beat to take them in, then Share.
  const ready = lit && totals !== null;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(leave, FINISH_HOLD_MS);
    return () => clearTimeout(timer);
    // `leave` only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const figures = totals
    ? [
        {
          key: 'time',
          label: 'Time',
          value: totals.durationMinutes != null ? formatCardDuration(totals.durationMinutes) : '—',
        },
        { key: 'sets', label: 'Sets', value: String(totals.totalSets) },
        {
          key: 'volume',
          label: 'Volume',
          value:
            totals.totalVolumeKg > 0
              ? `${Math.round(roundWeight(fromKg(totals.totalVolumeKg, weightUnit))).toLocaleString()} ${weightUnit}`
              : '—',
        },
        { key: 'records', label: 'Records', value: String(totals.recordCount) },
      ]
    : [];
  const spoken = totals
    ? `Workout complete. ${figures.map((figure) => `${figure.label} ${figure.value}`).join(', ')}.`
    : 'Workout complete.';

  return (
    <Animated.View testID={testID} style={[styles.overlay, { opacity: fade }]}>
      <Pressable
        style={styles.fill}
        onPress={leave}
        accessible
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint="Continues to sharing"
        accessibilityViewIsModal
      >
        <View style={styles.lights}>
          {lights.map((light, i) => (
            <View key={i} style={styles.light}>
              <View style={styles.ring} />
              <Animated.View
                testID={testID ? `${testID}-light-${i}` : undefined}
                style={[
                  styles.lightFill,
                  {
                    opacity: light,
                    transform: [
                      { scale: light.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                    ],
                  },
                ]}
              />
            </View>
          ))}
        </View>
        <Text style={styles.title}>Workout complete</Text>
        {totals ? (
          <View testID={testID ? `${testID}-totals` : undefined} style={styles.totals}>
            {figures.map((figure) => (
              <View key={figure.key} style={styles.figure}>
                <RollingNumber
                  testID={testID ? `${testID}-${figure.key}` : undefined}
                  value={figure.value}
                  style={styles.figureValue}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                />
                <Text style={styles.figureLabel}>{figure.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
  },
  fill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  lights: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  light: {
    width: LIGHT,
    height: LIGHT,
  },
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
  lightFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: LIGHT,
    height: LIGHT,
    borderRadius: LIGHT / 2,
    backgroundColor: colors.chalk,
  },
  title: {
    ...typeScale.title1,
    color: colors.textPrimary,
    marginTop: spacing.xl,
  },
  totals: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    marginTop: spacing.xl,
  },
  figure: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  figureValue: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  figureLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
