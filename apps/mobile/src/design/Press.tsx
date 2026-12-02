import { forwardRef, useRef, type ComponentRef } from 'react';
import {
  Animated,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { haptic as playHaptic, type HapticKind } from './haptics';

/** How far anything pressed gives on touch-down. */
export const PRESSED_SCALE = 0.97;

// Critically damped (damping ratio 1, no bounce) with a 0.2s response: stiffness (2π / 0.2)² and
// damping 2·√stiffness at mass 1. On the native driver, so it never waits on JS.
const PRESS_SPRING = { stiffness: 987, damping: 63, mass: 1, useNativeDriver: true } as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** A haptic the press commits with, on the same frame as its `onPress`. */
  haptic?: HapticKind;
}

/**
 * The one press response (Meet Day): anything you tap gives to 0.97 the instant your finger lands
 * -- not on release -- and springs back without bounce, so it can be grabbed and reversed mid-way.
 * The scale sits on the pressable itself, so layout is exactly what `style` says. Under Reduce
 * Motion it dims a little instead of moving. Replaces TouchableOpacity's opacity fade (0.7, 0.8,
 * 0.85 -- three strengths) everywhere a shared component draws a pressable surface.
 */
export const Press = forwardRef<ComponentRef<typeof Pressable>, PressProps>(function Press(
  { style, haptic, onPressIn, onPressOut, onPress, disabled, children, ...rest },
  ref,
) {
  const reduceMotion = useReduceMotionPreference();
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  function settle(pressed: boolean) {
    if (reduceMotion) {
      opacity.setValue(pressed ? 0.8 : 1);
      return;
    }
    Animated.spring(scale, { toValue: pressed ? PRESSED_SCALE : 1, ...PRESS_SPRING }).start();
  }

  return (
    <AnimatedPressable
      ref={ref}
      {...rest}
      disabled={disabled}
      onPressIn={(event: GestureResponderEvent) => {
        settle(true);
        onPressIn?.(event);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        settle(false);
        onPressOut?.(event);
      }}
      onPress={(event: GestureResponderEvent) => {
        if (haptic) playHaptic(haptic);
        onPress?.(event);
      }}
      style={[style, { opacity, transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
});
