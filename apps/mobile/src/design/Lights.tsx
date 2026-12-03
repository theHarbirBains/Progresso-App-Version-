import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { colors } from './theme';

const SIZE = 6;
const GAP = 3;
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
 * they're simply lit.
 */
export function Lights({
  done,
  testID,
  accessibilityLabel,
  removeLabel,
  onRemove,
}: {
  done: boolean;
  testID?: string;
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
      style={styles.row}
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
        <View key={i} style={styles.light}>
          <View style={styles.ring} />
          <Animated.View
            testID={testID ? `${testID}-light-${i}` : undefined}
            style={[
              styles.fill,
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
});
