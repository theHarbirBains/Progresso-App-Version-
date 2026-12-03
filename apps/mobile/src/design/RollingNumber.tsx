import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { Text } from './Text';

/** How long a figure takes to roll into place. */
export const ROLL_MS = 650;
// How much of the roll each column waits for the one before it: an odometer settling left to right.
const STAGGER = 0.3;

interface Props {
  /** The figure as it's shown ("8,432", "100×8"): its digits roll, everything else stands. */
  value: string;
  /** A mono face (`typeScale.figure*`), so every digit is one width and nothing shifts. */
  style?: StyleProp<TextStyle>;
  testID?: string;
  /** Passed on once it settles, as a plain Text. */
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
}

/**
 * A figure that rolls into place the first time it appears, like an odometer (Harbir's pick for
 * Feed): each digit is a column turning up from 0 to its own value, the columns a beat apart,
 * the rest of the figure (commas, "×", units) standing still. Once it settles -- and from the
 * start under Reduce Motion -- it's a plain Text, so a later change of value just shows. VoiceOver
 * hears the whole figure throughout, never the columns.
 */
export function RollingNumber({
  value,
  style,
  testID,
  adjustsFontSizeToFit,
  minimumFontScale,
}: Props) {
  const reduceMotion = useReduceMotionPreference();
  const [settled, setSettled] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const rolls = !reduceMotion && !settled && /[1-9]/.test(value);

  useEffect(() => {
    if (!rolls) return;
    const roll = Animated.timing(progress, {
      toValue: 1,
      duration: ROLL_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    roll.start(({ finished }) => {
      if (finished) setSettled(true);
    });
    return () => roll.stop();
    // Only on first appearance: a later value never rolls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!rolls) {
    return (
      <Text
        testID={testID}
        style={style}
        numberOfLines={1}
        adjustsFontSizeToFit={adjustsFontSizeToFit}
        minimumFontScale={minimumFontScale}
      >
        {value}
      </Text>
    );
  }

  // Where the figure sits (its margins) goes on the row; how it looks goes on every character,
  // each a line tall, so a column clips at exactly one digit.
  const {
    margin,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    marginHorizontal,
    marginVertical,
    alignSelf,
    ...look
  } = StyleSheet.flatten(style) ?? {};
  const place = {
    margin,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    marginHorizontal,
    marginVertical,
    alignSelf,
  };
  const lineHeight = look.lineHeight ?? Math.round((look.fontSize ?? 17) * 1.2);
  const charStyle = [look, { lineHeight }];
  const chars = [...value];
  const digitCount = chars.filter((ch) => /\d/.test(ch)).length;
  let column = 0;

  return (
    <View
      testID={testID}
      style={[styles.row, place]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={value}
    >
      {chars.map((ch, i) => {
        if (!/\d/.test(ch)) {
          return (
            <Text key={i} style={charStyle}>
              {ch}
            </Text>
          );
        }
        const digit = Number(ch);
        const start = digitCount > 1 ? (column / (digitCount - 1)) * STAGGER : 0;
        column += 1;
        const translateY = progress.interpolate({
          inputRange: [start, start + (1 - STAGGER)],
          outputRange: [0, -digit * lineHeight],
          extrapolate: 'clamp',
        });
        return (
          <View key={i} style={{ height: lineHeight, overflow: 'hidden' }}>
            <Animated.View style={{ transform: [{ translateY }] }}>
              {Array.from({ length: digit + 1 }, (_, d) => (
                <Text key={d} style={charStyle}>
                  {d}
                </Text>
              ))}
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
});
