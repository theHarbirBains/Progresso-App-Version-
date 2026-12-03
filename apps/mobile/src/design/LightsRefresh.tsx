import { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { haptic } from './haptics';
import { colors } from './theme';

/** How far a pull (in points) lights each of the three lights. */
export const LIGHT_AT = [28, 48, 68] as const;

/**
 * Whether a page draws its own pull-to-refresh -- on iPhone, where a pull opens room above the
 * page for it. Elsewhere the system's spinner stays.
 */
export const OWN_REFRESH = Platform.OS === 'ios';

const SIZE = 8;
const GAP = 7;
// Where the lights sit above the page's first line: the middle of the room a pull opens, and of
// the room the page keeps open while it reloads.
const ABOVE = 40;
// One pass of the reload's wave across the three lights.
const WAVE_MS = 900;

interface Props {
  /** The page's scroll position (Screen's `scrollY`): a pull is how far above 0 it's gone. */
  scrollY: Animated.Value;
  refreshing: boolean;
  testID?: string;
}

/**
 * The judges' three lights as pull-to-refresh (Meet Day): pulling down lights them one by one --
 * each at its mark in LIGHT_AT, with a tick (useLightsRefreshHaptics) -- and while the page
 * reloads a wave runs across them. Under Reduce Motion they simply stay lit while it reloads. It
 * sits in the room above the page's first line, so it's only ever seen as a pull opens it.
 * VoiceOver hears the refresh control itself, not these.
 */
export function LightsRefreshIndicator({ scrollY, refreshing, testID }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const wave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!refreshing || reduceMotion) {
      wave.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(wave, {
        toValue: 3,
        duration: WAVE_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      wave.setValue(0);
    };
  }, [refreshing, reduceMotion, wave]);

  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.wrap}
    >
      {LIGHT_AT.map((at, i) => {
        const lit = refreshing
          ? reduceMotion
            ? 1
            : // The wave: each light brightest in its third of the pass, never quite out.
              wave.interpolate({
                inputRange: [0, i, i + 0.5, i + 1, 3],
                outputRange: [0.3, 0.3, 1, 0.3, 0.3],
                extrapolate: 'clamp',
              })
          : scrollY.interpolate({
              inputRange: [-at, -at + 10],
              outputRange: [1, 0],
              extrapolate: 'clamp',
            });
        return (
          <View key={at} testID={testID ? `${testID}-${i}` : undefined} style={styles.ring}>
            <Animated.View style={[styles.fill, { opacity: lit }]} />
          </View>
        );
      })}
    </View>
  );
}

/**
 * A tick as each light comes on under the finger -- only while they're pulling further, never as
 * the page springs back. Hand its handlers to Screen's `scrollHandlers`.
 */
export function useLightsRefreshHaptics() {
  const lit = useRef(0);
  const dragging = useRef(false);
  return useMemo(
    () => ({
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const pull = -event.nativeEvent.contentOffset.y;
        const count = LIGHT_AT.filter((at) => pull >= at).length;
        if (dragging.current && count > lit.current) haptic('selection');
        lit.current = count;
      },
      onScrollBeginDrag: () => {
        dragging.current = true;
      },
      onScrollEndDrag: () => {
        dragging.current = false;
      },
    }),
    [],
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: -ABOVE - SIZE / 2,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: GAP,
  },
  ring: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1.25,
    borderColor: colors.textMuted,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.chalk,
  },
});
