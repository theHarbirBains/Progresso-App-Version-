import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { colors } from './theme';

const SIZE = 6;
const GAP = 3;
/**
 * A set row's lights (Harbir's call, 2026-12-05 -- he read the small chalk dots as a menu): bigger,
 * the unlit rings plainly there on every set not done, and each lit one glowing, so they read as
 * lights coming on rather than three dots.
 */
const SET_SIZE = 9;
const SET_GAP = 4;
/** How far apart the three come on, left to right, as a set is done. */
export const LIGHT_STAGGER_MS = 60;
const LIGHT_ON_MS = 140;

/**
 * The judges' three lights (Meet Day's signature mark): three chalk dots that mean a set or a
 * workout counted, three hollow rings that mean planned and not yet done. Chalk appears nowhere
 * else as a mark, so the lights stay unmistakable -- and they read by shape and count, not colour.
 * VoiceOver hears "Done" or "Not done", never three images.
 *
 * When `done` turns on while they're showing (a set saved as done), they come on left to right,
 * LIGHT_STAGGER_MS apart, each growing into its ring; shown already done, or under Reduce Motion,
 * they're simply lit. `set` is a set row's: bigger, its rings plain, its lights glowing.
 */
export function Lights({
  done,
  testID,
  accessibilityLabel,
  removeLabel,
  onRemove,
  set = false,
}: {
  done: boolean;
  testID?: string;
  /** A set row's lights: bigger, plain rings, glowing once lit. */
  set?: boolean;
  /** Defaults to "Done" / "Not done". */
  accessibilityLabel?: string;
  /**
   * VoiceOver's way to remove what they stand for (a live set, which otherwise swipes away): an
   * action on them, named `removeLabel`.
   */
  removeLabel?: string;
  onRemove?: () => void;
}) {
  const reduceMotion = useReduceMotionPreference();
  const fills = useRef([0, 1, 2].map(() => new Animated.Value(done ? 1 : 0))).current;
  const was = useRef(done);

  useEffect(() => {
    if (was.current === done) return;
    was.current = done;
    if (!done || reduceMotion) {
      fills.forEach((fill) => fill.setValue(done ? 1 : 0));
      return;
    }
    const on = Animated.stagger(
      LIGHT_STAGGER_MS,
      fills.map((fill) =>
        Animated.timing(fill, { toValue: 1, duration: LIGHT_ON_MS, useNativeDriver: true }),
      ),
    );
    on.start();
    return () => on.stop();
  }, [done, reduceMotion, fills]);

  return (
    <View
      testID={testID}
      style={[styles.row, set && styles.setRow]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? (done ? 'Done' : 'Not done')}
      accessibilityActions={
        onRemove ? [{ name: 'remove', label: removeLabel ?? 'Remove' }] : undefined
      }
      onAccessibilityAction={
        onRemove
          ? (event: AccessibilityActionEvent) => {
              if (event.nativeEvent.actionName === 'remove') onRemove();
            }
          : undefined
      }
    >
      {fills.map((fill, i) => (
        <View key={i} style={[styles.light, set && styles.setLight]}>
          <View style={[styles.ring, set && styles.setRing]} />
          <Animated.View
            testID={testID ? `${testID}-light-${i}` : undefined}
            style={[
              styles.fill,
              set && styles.setFill,
              {
                opacity: fill,
                transform: [
                  { scale: fill.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                ],
              },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
  },
  light: {
    width: SIZE,
    height: SIZE,
  },
  // The hollow ring of a light not on: under the chalk once it is.
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1.25,
    borderColor: colors.textMuted,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: colors.chalk,
  },
  setRow: {
    gap: SET_GAP,
  },
  setLight: {
    width: SET_SIZE,
    height: SET_SIZE,
  },
  // Unlit, plainly a ring waiting to be lit -- never mistaken for a dot.
  setRing: {
    width: SET_SIZE,
    height: SET_SIZE,
    borderRadius: SET_SIZE / 2,
    borderWidth: 1.5,
    borderColor: colors.textSecondary,
  },
  // Lit, the light it is: chalk with its own soft glow around it.
  setFill: {
    width: SET_SIZE,
    height: SET_SIZE,
    borderRadius: SET_SIZE / 2,
    shadowColor: colors.chalk,
    shadowOpacity: 0.85,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
});
