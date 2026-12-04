import { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet } from 'react-native';
import { markHeight, PROGRESSO_MARK } from '../design/brandMark';
import { colors } from '../design/theme';

/**
 * The mark's width on the launch screen -- exactly the native splash's (app.json's
 * expo-splash-screen `imageWidth`, the same picture), so the hand-over can't be seen.
 */
export const LAUNCH_MARK_WIDTH = 200;
const LAUNCH_MARK_HEIGHT = markHeight(LAUNCH_MARK_WIDTH);

interface Props {
  /** True once it can go: fonts are loaded, the auth session check has resolved and the theme is
   * read -- and, signed in, the first page is in (App.tsx's AppShell, lib/launchHold.ts). */
  ready: boolean;
}

// The launch state shown every time the app opens, while fonts load and the Supabase session
// check resolves (Meet Day): the cream P centred on the ground, and nothing else. It is the native
// splash carried on -- the same picture at the same size in the same place on the same ground
// (`colors.background`, app.json's splash `backgroundColor`), already whole, so nothing moves or
// blinks as the app takes over; it fades away (a fade, Reduce Motion or not: nothing moves) the
// moment the app -- signed in, its first page -- is ready, with no minimum time on screen. Full-bleed on purpose: the splash
// centres the mark in the entire screen, not the safe area, so this does too.
//
// Until `ready` it takes every touch, so nothing reaches the app opening behind it. Stays mounted
// for the app's whole lifetime rather than unmounting after its exit fade: once `ready` is true it
// lets touches through and settles at opacity 0, so it's invisible and inert -- cheaper and
// simpler than tearing it down, and avoids a state update racing the animation's completion
// callback.
export function LaunchScreen({ ready }: Props) {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!ready) return;
    Animated.timing(opacity, { toValue: 0, duration: 280, useNativeDriver: true }).start();
  }, [ready, opacity]);

  return (
    <Animated.View
      testID="launch-screen"
      pointerEvents={ready ? 'none' : 'auto'}
      style={[styles.container, { opacity }]}
    >
      <Image
        testID="launch-logo"
        source={PROGRESSO_MARK}
        resizeMode="contain"
        style={styles.logo}
        accessibilityLabel="Progresso"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LAUNCH_MARK_WIDTH,
    height: LAUNCH_MARK_HEIGHT,
  },
});
