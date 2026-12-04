import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';

/** How long the gold takes to cross a row that has just set a record. */
export const SWEEP_MS = 700;
// The light's width, as a share of the row it crosses.
const BAND = 0.45;

/**
 * A record's flash (Harbir's pick): a band of the accent sweeping once across the row that has
 * just set it, then gone. Lay it over the row (it fills its parent, under its touches); under
 * Reduce Motion there's none -- the mark and the haptic still say it.
 */
export function RecordSweep({
  color,
  delay = 0,
  testID,
}: {
  color: string;
  /** How long it waits before crossing, in ms -- for a row that's still arriving. */
  delay?: number;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const [width, setWidth] = useState(0);
  const [over, setOver] = useState(false);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (width === 0 || reduceMotion) return;
    const sweep = Animated.timing(x, {
      toValue: 1,
      duration: SWEEP_MS,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    sweep.start(({ finished }) => {
      if (finished) setOver(true);
    });
    return () => sweep.stop();
  }, [width, reduceMotion, x, delay]);

  if (reduceMotion || over) return null;
  const band = width * BAND;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={styles.fill}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Animated.View
          style={[
            styles.band,
            {
              width: band,
              transform: [
                { translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-band, width] }) },
              ],
            },
          ]}
        >
          <LinearGradient
            colors={['transparent', withAlpha(color, 0.3), 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.gradient}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  gradient: {
    flex: 1,
  },
});
