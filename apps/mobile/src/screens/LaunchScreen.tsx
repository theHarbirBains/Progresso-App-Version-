import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { markHeight, PROGRESSO_MARK } from '../design/brandMark';
import { colors } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';

// Through the holidays: a gym dressed for Christmas, cut to a phone's height (512 x 1024).
const holidayPhoto = require('../../assets/launch/holiday-launch.jpg');

/** How long the holiday launch stays, from the moment the app starts, before Progresso opens. */
export const HOLIDAY_LAUNCH_MS = 3000;

/**
 * The mark's width on the launch screen -- exactly the native splash's (app.json's
 * expo-splash-screen `imageWidth`, the same picture), so the hand-over can't be seen.
 */
export const LAUNCH_MARK_WIDTH = 200;
const LAUNCH_MARK_HEIGHT = markHeight(LAUNCH_MARK_WIDTH);

/** Whether HOLIDAY_LAUNCH_MS have passed since the app started (App.tsx's AppShell). */
export function useHolidayLaunchHeld(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setHeld(true), HOLIDAY_LAUNCH_MS);
    return () => clearTimeout(timer);
  }, []);
  return held;
}

interface Props {
  /** True once it can go: fonts are loaded, the auth session check has resolved and the theme is
   * read -- and through the holidays, once HOLIDAY_LAUNCH_MS have passed (App.tsx's AppShell). */
  ready: boolean;
  /** The holidays, with Holiday Decorations turned on: the holiday gym behind the P. */
  holiday?: boolean;
}

// The launch state shown every time the app opens, while fonts load and the Supabase session
// check resolves (Meet Day): the cream P centred on the ground, and nothing else. It is the native
// splash carried on -- the same picture at the same size in the same place on the same ground
// (`colors.background`, app.json's splash `backgroundColor`), already whole, so nothing moves or
// blinks as the app takes over; it fades away once the app is ready. Full-bleed on purpose: the
// splash centres the mark in the entire screen, not the safe area, so this does too.
//
// Through the holidays (November 1 to January 6, theme/snowSeason.ts), with Holiday Decorations
// turned on in Settings (they're off unless chosen), a gym dressed for Christmas eases in behind
// the P under a shade, and the launch stays about three seconds from the start (HOLIDAY_LAUNCH_MS)
// -- the app opens behind it meanwhile, so it's ready the moment it fades.
//
// Until `ready` it takes every touch: through the holidays the app is already open behind it, and
// a tap meant for nothing must never reach a hidden Start Workout. Stays mounted for the app's
// whole lifetime rather than unmounting after its exit fade: once `ready` is true it lets touches
// through and settles at opacity 0, so it's invisible and inert -- cheaper and simpler than
// tearing it down, and avoids a state update racing the animation's completion callback.
export function LaunchScreen({ ready, holiday = false }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const opacity = useRef(new Animated.Value(1)).current;
  const photoOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!holiday) return;
    if (reduceMotion) {
      photoOpacity.setValue(1);
      return;
    }
    Animated.timing(photoOpacity, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [holiday, reduceMotion, photoOpacity]);

  useEffect(() => {
    if (!ready) return;
    // A fade, Reduce Motion or not: nothing moves, the launch only gives way.
    Animated.timing(opacity, { toValue: 0, duration: 280, useNativeDriver: true }).start();
  }, [ready, opacity]);

  return (
    <Animated.View
      testID="launch-screen"
      pointerEvents={ready ? 'none' : 'auto'}
      style={[styles.container, { opacity }]}
    >
      {holiday ? (
        <Animated.View
          testID="launch-photo"
          style={[StyleSheet.absoluteFill, { opacity: photoOpacity }]}
        >
          <Image
            testID="launch-photo-image"
            source={holidayPhoto}
            resizeMode="cover"
            style={styles.photo}
          />
          <View style={[StyleSheet.absoluteFill, styles.shade]} />
        </Animated.View>
      ) : null}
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
  photo: {
    width: '100%',
    height: '100%',
  },
  // Enough to keep the cream P clear over the bright snow; the P has its own shadow too.
  shade: {
    backgroundColor: withAlpha(colors.background, 0.35),
  },
  logo: {
    width: LAUNCH_MARK_WIDTH,
    height: LAUNCH_MARK_HEIGHT,
  },
});
