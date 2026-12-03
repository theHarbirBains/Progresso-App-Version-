import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/** How far apart each one in the list starts, and the most it ever waits. */
const STEP_MS = 45;
const MOST_MS = 450;

/**
 * Emblems cascade in (Harbir's pick for section 7): a list's items pop in one after another, top
 * to bottom, the first time the list shows -- each growing up from a little smaller with a
 * critically damped spring. An item added later just appears; under Reduce Motion they all do.
 */
export function CascadeIn({
  index,
  children,
  style,
  testID,
}: {
  /** Its place in the list: the later, the later it pops in. */
  index: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      shown.setValue(1);
      return undefined;
    }
    const pop = Animated.spring(shown, {
      toValue: 1,
      delay: Math.min(index * STEP_MS, MOST_MS),
      stiffness: 280,
      damping: 26,
      mass: 1,
      useNativeDriver: true,
    });
    pop.start();
    return () => pop.stop();
    // Once, as it first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          opacity: shown,
          transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
