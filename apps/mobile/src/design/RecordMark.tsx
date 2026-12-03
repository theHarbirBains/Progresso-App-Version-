import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { fonts } from './theme';

/**
 * A record's mark (Meet Day): "PR" or "1RM", 10pt mono in the accent with an accent edge, 4pt
 * corners, set right by the figure it marks. A record has its word, so it never depends on colour.
 * `pop`: it has just been set -- it springs in from small (at once under Reduce Motion).
 */
export function RecordMark({
  kind,
  color,
  pop = false,
  testID,
}: {
  kind: 'PR' | '1RM';
  /** The accent. */
  color: string;
  pop?: boolean;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const grow = useRef(new Animated.Value(pop && !reduceMotion ? 0 : 1)).current;

  useEffect(() => {
    if (!pop || reduceMotion) return;
    // Quick and critically damped: it lands, it doesn't wobble.
    const spring = Animated.spring(grow, {
      toValue: 1,
      stiffness: 520,
      damping: 40,
      mass: 1,
      useNativeDriver: true,
    });
    spring.start();
    return () => spring.stop();
  }, [pop, reduceMotion, grow]);

  return (
    <Animated.Text
      testID={testID}
      allowFontScaling={false}
      accessibilityLabel={kind === '1RM' ? 'One rep max' : 'Personal record'}
      style={[
        styles.mark,
        {
          color,
          borderColor: withAlpha(color, 0.45),
          opacity: grow,
          transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        },
      ]}
    >
      {kind}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  mark: {
    fontFamily: fonts.monoBold,
    fontSize: 10,
    lineHeight: 13,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 3,
    overflow: 'hidden',
    textAlign: 'center',
  },
});
