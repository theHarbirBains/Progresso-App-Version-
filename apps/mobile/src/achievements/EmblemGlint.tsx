import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';

/** How long the light takes to cross the emblem, and how long it waits first. */
const GLINT_MS = 950;
const GLINT_DELAY_MS = 350;

/**
 * The emblem glint (Harbir's pick for section 7): a rank emblem catches one slanted glint of its
 * tier's colour, sweeping across it once as the page it's on opens -- once a visit, never on a
 * loop. Wraps the emblem; the light stays inside its circle and never takes a touch. Under Reduce
 * Motion there's none.
 */
export function EmblemGlint({
  size,
  color,
  children,
  testID,
}: {
  size: number;
  color: string;
  children: ReactNode;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const x = useRef(new Animated.Value(0)).current;
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const sweep = Animated.timing(x, {
      toValue: 1,
      duration: GLINT_MS,
      delay: GLINT_DELAY_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    sweep.start(({ finished }) => {
      if (finished) setOver(true);
    });
    return () => sweep.stop();
  }, [reduceMotion, x]);

  const band = size * 0.5;
  return (
    <View style={{ width: size, height: size }}>
      {children}
      {reduceMotion || over ? null : (
        <View
          testID={testID}
          pointerEvents="none"
          style={[styles.clip, { borderRadius: size / 2 }]}
        >
          <Animated.View
            style={[
              styles.band,
              {
                width: band,
                height: size * 1.6,
                top: -size * 0.3,
                transform: [
                  {
                    translateX: x.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-band * 1.6, size + band * 0.6],
                    }),
                  },
                  { rotate: '22deg' },
                ],
              },
            ]}
          >
            <LinearGradient
              colors={[
                'transparent',
                withAlpha(color, 0.55),
                'rgba(255,255,255,0.45)',
                'transparent',
              ]}
              locations={[0, 0.45, 0.55, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.gradient}
            />
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    left: 0,
  },
  gradient: {
    flex: 1,
  },
});
