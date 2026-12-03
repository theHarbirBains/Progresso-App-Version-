import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

// The live workout's two pages, swiped between: the lifting, and the cardio.
export const LIFTING_PAGE = 0;
export const CARDIO_PAGE = 1;
// The first live workout on a phone nudges toward the Cardio page and back, once.
const SWIPE_HINT_KEY = '@progresso/liveCardioSwipeHint';
const SWIPE_HINT_DISTANCE = 72;

/**
 * The live workout's pager (ActiveWorkoutScreen): the page in view, and its sideways scroll, which
 * the tabs' underline follows. The first time a live workout is seen on this phone (once `ready`),
 * the lifting slides toward the Cardio page and back -- a hint that it's a swipe away. Once only,
 * and never under Reduce Motion.
 */
export function useLivePager({ ready, reduceMotion }: { ready: boolean; reduceMotion: boolean }) {
  const { width: pageWidth } = useWindowDimensions();
  const [page, setPage] = useState(LIFTING_PAGE);
  const pagerRef = useRef<ScrollViewInstance>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const onPagerScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
      }),
    [scrollX],
  );

  function goToPage(index: number) {
    setPage(index);
    pagerRef.current?.scrollTo({ x: index * pageWidth, animated: !reduceMotion });
  }

  function onPageSettled(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (pageWidth > 0) setPage(Math.round(event.nativeEvent.contentOffset.x / pageWidth));
  }

  useEffect(() => {
    if (!ready || reduceMotion) return undefined;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    void (async () => {
      try {
        if (await AsyncStorage.getItem(SWIPE_HINT_KEY)) return;
        await AsyncStorage.setItem(SWIPE_HINT_KEY, '1');
      } catch {
        return;
      }
      if (cancelled) return;
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          pagerRef.current?.scrollTo({ x: SWIPE_HINT_DISTANCE, animated: true });
          timers.push(
            setTimeout(() => {
              if (!cancelled) pagerRef.current?.scrollTo({ x: 0, animated: true });
            }, 420),
          );
        }, 900),
      );
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [ready, reduceMotion]);

  return { pageWidth, page, pagerRef, scrollX, onPagerScroll, goToPage, onPageSettled };
}
