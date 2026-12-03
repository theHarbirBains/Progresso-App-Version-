import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { radii } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/** The frame the code is lined up in. */
const WIDTH = 240;
const HEIGHT = 150;
/** Each corner's arms. */
const ARM = 30;
const STROKE = 4;
/** How far each corner closes in once a code is read. */
const CLOSE_X = 22;
const CLOSE_Y = 16;
// Locking on: quick and sure -- critically damped, about a 0.25 s response -- no bounce.
const LOCK = { stiffness: 632, damping: 50, mass: 1, useNativeDriver: true } as const;

const CORNERS = [
  { key: 'tl', x: -1, y: -1 },
  { key: 'tr', x: 1, y: -1 },
  { key: 'bl', x: -1, y: 1 },
  { key: 'br', x: 1, y: 1 },
] as const;

/**
 * Scan Barcode's frame (Meet Day -- Harbir's "scanner lock-on"): four corners in the accent, never
 * a closed box. Once a code is read (`locked`) they close in on it, the moment the success haptic
 * plays; Scan Again opens them back out. Under Reduce Motion they stay put -- the haptic and the
 * words under the frame say it's been read.
 */
export function ScanFrame({ locked, color }: { locked: boolean; color: string }) {
  const reduceMotion = useReduceMotionPreference();
  const lock = useRef(new Animated.Value(locked && !reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      lock.setValue(0);
      return undefined;
    }
    const spring = Animated.spring(lock, { toValue: locked ? 1 : 0, ...LOCK });
    spring.start();
    return () => spring.stop();
  }, [locked, reduceMotion, lock]);

  return (
    <View
      testID={locked ? 'barcode-scanner-frame-locked' : 'barcode-scanner-frame'}
      style={styles.frame}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {CORNERS.map((corner) => (
        <Animated.View
          key={corner.key}
          testID={`barcode-scanner-corner-${corner.key}`}
          style={[
            styles.corner,
            corner.x < 0 ? styles.left : styles.right,
            corner.y < 0 ? styles.top : styles.bottom,
            styles[corner.key],
            {
              borderColor: color,
              transform: [
                {
                  translateX: lock.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -corner.x * CLOSE_X],
                  }),
                },
                {
                  translateY: lock.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -corner.y * CLOSE_Y],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: WIDTH,
    height: HEIGHT,
  },
  corner: {
    position: 'absolute',
    width: ARM,
    height: ARM,
  },
  left: {
    left: 0,
    borderLeftWidth: STROKE,
  },
  right: {
    right: 0,
    borderRightWidth: STROKE,
  },
  top: {
    top: 0,
    borderTopWidth: STROKE,
  },
  bottom: {
    bottom: 0,
    borderBottomWidth: STROKE,
  },
  // Each corner's outer bend, rounded like the controls.
  tl: {
    borderTopLeftRadius: radii.md,
  },
  tr: {
    borderTopRightRadius: radii.md,
  },
  bl: {
    borderBottomLeftRadius: radii.md,
  },
  br: {
    borderBottomRightRadius: radii.md,
  },
});
