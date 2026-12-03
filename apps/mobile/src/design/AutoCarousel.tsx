import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type HostInstance,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useScreenFocused } from '../navigation/useScreenFocused';
import { colors, spacing } from './theme';
import { useInView } from './useInView';

export const AUTO_ADVANCE_MS = 3500;
const DOT = 6;
const DOT_GAP = 6;
/** From one dot's start to the next's. */
const DOT_PITCH = DOT + DOT_GAP;
// The slide in view: a short pill in full ink over its dot.
const PILL = 16;
/** Long enough for an animated page turn to have landed, if the strip never says it has. */
const SETTLE_MS = 600;

interface Props<T> {
  items: T[];
  keyOf: (item: T) => string;
  renderSlide: (item: T, index: number) => ReactNode;
  /** The slide it opens on (the first by default). */
  initialIndex?: number;
  /** Slides are `${testID}-slide-${key}`, the dots `${testID}-dot-${index}`. */
  testID?: string;
}

/**
 * A swipeable strip of slides that also moves on by itself: one slide in view at a time, paged
 * by swipe, advancing every few seconds and going round again from the first. It only moves while
 * someone can see it (Harbir's call): it holds still while they're dragging, while its page isn't
 * the one in view, and while it hasn't been scrolled into view on its page (`useInView`) -- the
 * slide it's on waits, and once it's seen it gives a full AUTO_ADVANCE_MS before moving. It waits
 * a full turn after a swipe too, and under Reduce Motion never moves by itself at all -- it's
 * swiped by hand, and the dots still say where it is.
 *
 * Going round is seamless: after the last slide it moves on to a copy of the first, then jumps
 * back to the real one where nobody can tell, rather than rewinding across every slide. The dots
 * are a quiet row with a short pill in full ink sliding along over the one in view (Harbir's
 * pick), driven on the native thread with the strip, and the slides aren't drawn again as it
 * moves -- so nothing on the JavaScript side can make a page turn hitch. One slide shows on its
 * own, with no dots and no advancing. Feed's Top Sets use it.
 */
export function AutoCarousel<T>({ items, keyOf, renderSlide, initialIndex = 0, testID }: Props<T>) {
  const reduceMotion = useReduceMotionPreference();
  // Nobody sees it advance while another page is open on top of this one.
  const focused = useScreenFocused();
  const count = items.length;
  const moves = count > 1 && !reduceMotion;
  // Nor while it's off the screen, above or below what's scrolled into view.
  const frameRef = useRef<HostInstance>(null);
  const onScreen = useInView(frameRef, moves && focused);
  const [width, setWidth] = useState(0);
  const start = initialIndex > 0 && initialIndex < count ? initialIndex : 0;
  const [index, setIndex] = useState(start);
  const indexRef = useRef(start);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const draggingRef = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Where the strip is, followed on the native thread, for the dots' pill.
  const scrollX = useRef(new Animated.Value(0)).current;
  // Bumped by each swipe, to start the wait for the next advance over.
  const [swipes, setSwipes] = useState(0);

  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  /** Lands on a page: the copy of the first jumps back to the real first, unseen. */
  function settle(page: number) {
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
    const real = count > 0 ? page % count : 0;
    if (page >= count && width > 0) {
      scrollRef.current?.scrollTo({ x: 0, animated: false });
    }
    indexRef.current = real;
    setIndex(real);
  }

  function advance() {
    const next = indexRef.current + 1;
    indexRef.current = next % count;
    // The dots say where it's going at once; the slides aren't drawn again.
    setIndex(next % count);
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(next), SETTLE_MS);
  }

  useEffect(() => {
    if (!moves || !focused || !onScreen) return;
    const id = setInterval(() => {
      if (draggingRef.current) return;
      advance();
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(id);
    // advance reads width and count; start the wait over if either changes, after every swipe,
    // and each time it comes back into view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, count, width, focused, onScreen, swipes]);

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    // Only a swipe of theirs restarts the wait -- not the carousel's own advance settling.
    const swiped = draggingRef.current;
    draggingRef.current = false;
    if (width === 0) return;
    settle(Math.round(event.nativeEvent.contentOffset.x / width));
    if (swiped) setSwipes((n) => n + 1);
  }

  // Drawn once for the strip (and again only when the slides or their width change): the
  // carousel moving on never draws them again.
  const slides = useMemo(
    () => (
      <>
        {items.map((item, i) => (
          <View
            key={keyOf(item)}
            testID={testID ? `${testID}-slide-${keyOf(item)}` : undefined}
            style={{ width: width || undefined }}
          >
            {renderSlide(item, i)}
          </View>
        ))}
        {count > 1 && items[0] !== undefined ? (
          // The copy of the first, for going round: hidden from VoiceOver, which has the real one.
          <View
            key="loop"
            style={{ width: width || undefined }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {renderSlide(items[0], 0)}
          </View>
        ) : null}
      </>
    ),
    [items, keyOf, renderSlide, testID, width, count],
  );

  // The pill: over each slide's dot in turn, and back over the first as the copy comes in.
  const pillX =
    width > 0 && count > 1
      ? scrollX.interpolate({
          inputRange: Array.from({ length: count + 1 }, (_, i) => i * width),
          outputRange: Array.from({ length: count + 1 }, (_, i) => (i % count) * DOT_PITCH),
          extrapolate: 'clamp',
        })
      : index * DOT_PITCH;

  return (
    <View ref={frameRef} collapsable={false}>
      <Animated.ScrollView
        keyboardDismissMode="on-drag"
        ref={scrollRef}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: true,
        })}
        scrollEventThrottle={16}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          // Once its width is known, it moves to the slide it opens on.
          if (width === 0 && indexRef.current > 0) {
            scrollRef.current?.scrollTo({ x: indexRef.current * next, animated: false });
          }
          setWidth(next);
        }}
        onScrollBeginDrag={() => {
          draggingRef.current = true;
        }}
        onMomentumScrollEnd={handleMomentumEnd}
      >
        {slides}
      </Animated.ScrollView>
      {count > 1 ? (
        <View style={styles.dotsRow}>
          <View style={styles.dots}>
            {items.map((item, i) => (
              <View
                key={keyOf(item)}
                testID={testID ? `${testID}-dot-${i}` : undefined}
                accessibilityState={{ selected: i === index }}
                style={styles.dot}
              />
            ))}
            <Animated.View
              testID={testID ? `${testID}-pill` : undefined}
              pointerEvents="none"
              style={[styles.pill, { transform: [{ translateX: pillX }] }]}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dotsRow: {
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  // Room either side for the pill, which is wider than a dot.
  dots: {
    flexDirection: 'row',
    gap: DOT_GAP,
    paddingHorizontal: (PILL - DOT) / 2,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.textMuted,
  },
  pill: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: PILL,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.textPrimary,
  },
});
