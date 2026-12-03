import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/** How long a light takes to go out. */
const FADE_MS = 240;

/**
 * An unread notification's light (Meet Day, section 6): a small dot of the accent. Lights out on
 * read (Harbir's pick): once it's read, the light fades out -- after `delay`, so Mark All as Read
 * puts the lights out top to bottom -- rather than vanishing. Under Reduce Motion it just goes.
 * Only a lit light carries `testID`: once read it's no longer "unread", however far it has faded.
 */
export function UnreadLight({
  lit,
  delay = 0,
  color,
  style,
  testID,
}: {
  lit: boolean;
  delay?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const opacity = useRef(new Animated.Value(lit ? 1 : 0)).current;
  // Still on screen: lit, or going out.
  const [shown, setShown] = useState(lit);

  useEffect(() => {
    if (lit) {
      opacity.setValue(1);
      setShown(true);
      return;
    }
    if (reduceMotion) {
      opacity.setValue(0);
      setShown(false);
      return;
    }
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: FADE_MS,
      delay,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished) setShown(false);
    });
    return () => fade.stop();
  }, [lit, delay, reduceMotion, opacity]);

  if (!shown) return null;
  return (
    <Animated.View
      testID={lit ? testID : undefined}
      pointerEvents="none"
      style={[styles.light, { backgroundColor: color, shadowColor: color, opacity }, style]}
    />
  );
}

const styles = StyleSheet.create({
  light: {
    width: 8,
    height: 8,
    borderRadius: 4,
    // A soft glow, as a light has.
    shadowOpacity: 0.6,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
});
