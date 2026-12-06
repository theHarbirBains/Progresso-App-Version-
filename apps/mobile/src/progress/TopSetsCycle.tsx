import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, type HostInstance } from 'react-native';
import { StatTiles, type StatTile } from '../design/StatTiles';
import { useInView } from '../design/useInView';
import { useAppActive } from '../lib/useAppActive';
import { useScreenReader } from '../lib/useScreenReader';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useScreenFocused } from '../navigation/useScreenFocused';

/** How long the top sets in view rest before one gives way to another of the week's. */
export const TOP_SET_TURN_MS = 4500;
/**
 * A top set going, then the next arriving where it was -- slow, so it reads as a drift rather than
 * a swap (Harbir, 2026-12-05: "slow down the fade").
 */
const OUT_MS = 700;
const IN_MS = 1000;

/**
 * Overview's Top Sets (Harbir's ask, 2026-12-05: "sets randomly fade out and a new one from the
 * week comes in"): `shown` of the time frame's top sets at once, as even widgets that never change
 * shape (their names condensed to a line), and every
 * TOP_SET_TURN_MS one of them, picked at random (never the same place twice running), fades out
 * and another of the week's not in view fades in where it was -- so in a minute or two every top
 * set of the week has had its turn. It only moves while it's seen: its page in front, it scrolled
 * into view, the app in the foreground. Under Reduce Motion, or with VoiceOver on, nothing moves:
 * every top set is simply there, all of them, so nothing is only seen by waiting. With `shown` or
 * fewer, they're all there too and still.
 */
export function TopSetsCycle({
  tiles,
  shown,
  title,
  testID,
}: {
  tiles: readonly StatTile[];
  shown: number;
  title: string;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const screenReader = useScreenReader();
  const focused = useScreenFocused();
  const appActive = useAppActive();
  const frameRef = useRef<HostInstance>(null);
  const still = reduceMotion || screenReader;
  const turns = !still && tiles.length > shown;
  const onScreen = useInView(frameRef, turns && focused && appActive);

  // Which top set is in each place, by its key; the first `shown` to start.
  const [slots, setSlots] = useState<string[]>(() => tiles.slice(0, shown).map((tile) => tile.key));
  const fades = useRef(Array.from({ length: shown }, () => new Animated.Value(1))).current;

  // What's in view: each place's top set while it's still one of the week's, any place left
  // empty (a week switched, a workout edited) filled from the rest in order.
  const byKey = new Map(tiles.map((tile) => [tile.key, tile]));
  const inView: StatTile[] = [];
  for (const key of slots) {
    const tile = byKey.get(key);
    if (tile && !inView.includes(tile) && inView.length < shown) inView.push(tile);
  }
  for (const tile of tiles) {
    if (inView.length >= Math.min(shown, tiles.length)) break;
    if (!inView.includes(tile)) inView.push(tile);
  }
  const inViewKeys = useRef<string[]>([]);
  inViewKeys.current = inView.map((tile) => tile.key);
  const allKeys = useRef<string[]>([]);
  allKeys.current = tiles.map((tile) => tile.key);

  const moving = turns && focused && appActive && onScreen;
  useEffect(() => {
    if (!moving) return undefined;
    let lastPlace = -1;
    const timer = setInterval(() => {
      const current = inViewKeys.current;
      const resting = allKeys.current.filter((key) => !current.includes(key));
      if (resting.length === 0 || current.length === 0) return;
      let place = Math.floor(Math.random() * current.length);
      if (place === lastPlace) place = (place + 1) % current.length;
      lastPlace = place;
      const next = resting[Math.floor(Math.random() * resting.length)]!;
      const fade = fades[place]!;
      Animated.timing(fade, {
        toValue: 0,
        duration: OUT_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          fade.setValue(1);
          return;
        }
        setSlots(current.map((key, index) => (index === place ? next : key)));
        Animated.timing(fade, {
          toValue: 1,
          duration: IN_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
    }, TOP_SET_TURN_MS);
    return () => {
      clearInterval(timer);
      for (const fade of fades) {
        fade.stopAnimation();
        fade.setValue(1);
      }
    };
  }, [moving, fades]);

  const placed = still ? tiles : inView.map((tile, index) => ({ ...tile, fade: fades[index] }));
  return (
    <View ref={frameRef} collapsable={false}>
      <StatTiles testID={testID} title={title} tiles={placed} even />
    </View>
  );
}
