import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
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
const DOT_GAP = 8;
/** From one dot's start to the next's. */
const DOT_PITCH = DOT + DOT_GAP;
/** Long enough for an animated page turn to have landed, if the strip never says it has. */
const SETTLE_MS = 600;

interface Props<T> {
  items: T[];
  keyOf: (item: T) => string;
  renderSlide: (item: T, index: number) => ReactNode;
  /** The slide it opens on (the first by default). */
  initialIndex?: number;
  /**
   * A slide tapped (Feed's top sets open their workout). The slides take their own touches, so
   * nothing around the carousel -- a card that's a button -- can hold a swipe back.
   */
  onPressSlide?: (item: T, index: number) => void;
  /** Slides are `${testID}-slide-${key}`, the dots `${testID}-dot-${index}`. */
  testID?: string;
}

/**
 * A swipeable strip of slides that also moves on by itself: one slide in view at a time, swiped
 * left or right by hand whenever someone likes (Harbir's ask, 2026-12-05: "manually swipe right
 * and left ... instead of having to wait for a complete rotation") and advancing every few seconds
 * otherwise, going round in both directions -- a swipe right from the first shows the last.
 *
 * It only moves by itself while nobody's touching it and someone can see it (Harbir's call): a
 * finger on it holds it still, as does its page not being the one in view or it not being
 * scrolled into view on its page (`useInView`). **Once swiped by hand it's theirs**: it stays on
 * the slide they chose until it's scrolled out of view or its page is left, then carries on from
 * there a full AUTO_ADVANCE_MS later. Under Reduce Motion it never moves by itself at all -- it's
 * swiped by hand, and the dots still say where it is.
 *
 * Going round is seamless: a copy of the last slide sits before the first and a copy of the first
 * after the last; landing on a copy jumps to the real one where nobody can tell, rather than
 * rewinding across every slide. The dots are a quiet row, the one in view filled in full ink -- a
 * dot like the rest, never a longer pill (Harbir's call, 2026-12-03) -- sliding along from dot to
 * dot on the native thread with the strip, and the slides aren't drawn again as it moves -- so
 * nothing on the JavaScript side can make a page turn hitch. One slide shows on its own, with no
 * dots and no advancing. Feed's Top Sets use it.
 */
export function AutoCarousel<T>({
  items,
  keyOf,
  renderSlide,
  initialIndex = 0,
  onPressSlide,
  testID,
}: Props<T>) {
  const reduceMotion = useReduceMotionPreference();
  // Nobody sees it advance while another page is open on top of this one.
  const focused = useScreenFocused();
  const count = items.length;
  const loops = count > 1;
  // Where the real slides start: after the copy of the last, when it goes round.
  const lead = loops ? 1 : 0;
  // Nor while it's off the screen, above or below what's scrolled into view.
  const frameRef = useRef<HostInstance>(null);
  const onScreen = useInView(frameRef, loops && !reduceMotion && focused);
  const [width, setWidth] = useState(0);
  const start = initialIndex > 0 && initialIndex < count ? initialIndex : 0;
  const [index, setIndex] = useState(start);
  const indexRef = useRef(start);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const draggingRef = useRef(false);
  const touchingRef = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Where the strip is, followed on the native thread, for the dots.
  const scrollX = useRef(new Animated.Value(0)).current;
  // Swiped by hand: it stays put until it's out of sight, then moves on again.
  const [heldByHand, setHeldByHand] = useState(false);
  const seen = focused && onScreen;
  useEffect(() => {
    if (!seen) setHeldByHand(false);
  }, [seen]);
  const moves = loops && !reduceMotion && !heldByHand;

  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  /** Lands on a page: a copy jumps to the real slide it shows, unseen. */
  function settle(page: number) {
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
    if (count === 0) return;
    const real = (((page - lead) % count) + count) % count;
    if (loops && (page === 0 || page === count + 1) && width > 0) {
      scrollRef.current?.scrollTo({ x: (real + lead) * width, animated: false });
    }
    indexRef.current = real;
    setIndex(real);
  }

  function advance() {
    const nextPage = indexRef.current + lead + 1;
    indexRef.current = (indexRef.current + 1) % count;
    // The dots say where it's going at once; the slides aren't drawn again.
    setIndex(indexRef.current);
    scrollRef.current?.scrollTo({ x: nextPage * width, animated: true });
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(nextPage), SETTLE_MS);
  }

  useEffect(() => {
    if (!moves || !seen) return;
    const id = setInterval(() => {
      if (draggingRef.current || touchingRef.current) return;
      advance();
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(id);
    // advance reads width and count; start the wait over if either changes, and each time it
    // comes back into view or is handed back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, count, width, seen]);

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    // Only a swipe of theirs hands it over -- not the carousel's own advance settling.
    const swiped = draggingRef.current;
    draggingRef.current = false;
    if (width === 0) return;
    settle(Math.round(event.nativeEvent.contentOffset.x / width));
    if (swiped) setHeldByHand(true);
  }

  // Drawn once for the strip (and again only when the slides or their width change): the
  // carousel moving on never draws them again.
  const slides = useMemo(() => {
    const slide = (item: T, i: number, key: string, copy: boolean) => {
      const body = renderSlide(item, i);
      const style = { width: width || undefined };
      // A copy, for going round, is hidden from VoiceOver, which has the real one.
      const hidden = copy
        ? {
            accessibilityElementsHidden: true,
            importantForAccessibility: 'no-hide-descendants' as const,
          }
        : {};
      return onPressSlide ? (
        <Pressable
          key={key}
          testID={!copy && testID ? `${testID}-slide-${keyOf(item)}` : undefined}
          // Its words are read as they are; the workout opens from its own name.
          accessible={false}
          onPress={() => onPressSlide(item, i)}
          style={style}
          {...hidden}
        >
          {body}
        </Pressable>
      ) : (
        <View
          key={key}
          testID={!copy && testID ? `${testID}-slide-${keyOf(item)}` : undefined}
          style={style}
          {...hidden}
        >
          {body}
        </View>
      );
    };
    const last = items[count - 1];
    return (
      <>
        {loops && last !== undefined ? slide(last, count - 1, 'loop-last', true) : null}
        {items.map((item, i) => slide(item, i, keyOf(item), false))}
        {loops && items[0] !== undefined ? slide(items[0], 0, 'loop-first', true) : null}
      </>
    );
  }, [items, keyOf, renderSlide, onPressSlide, testID, width, count, loops]);

  // The filled dot: over each slide's dot in turn -- the copies over the ones they show.
  const currentX =
    width > 0 && loops
      ? scrollX.interpolate({
          inputRange: Array.from({ length: count + 2 }, (_, page) => page * width),
          outputRange: Array.from(
            { length: count + 2 },
            (_, page) => ((((page - 1) % count) + count) % count) * DOT_PITCH,
          ),
          extrapolate: 'clamp',
        })
      : index * DOT_PITCH;

  return (
    <View ref={frameRef} collapsable={false}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: true,
        })}
        scrollEventThrottle={16}
        horizontal
        pagingEnabled
        directionalLockEnabled
        keyboardDismissMode="on-drag"
        showsHorizontalScrollIndicator={false}
        // Until its width is known it can't sit on its first real slide: hidden, never a flash of
        // the copy before it.
        style={loops && width === 0 ? styles.measuring : undefined}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          // Once its width is known, it moves to the slide it opens on (past the copy).
          if (width === 0 && indexRef.current + lead > 0) {
            scrollRef.current?.scrollTo({ x: (indexRef.current + lead) * next, animated: false });
          }
          setWidth(next);
        }}
        onTouchStart={() => {
          touchingRef.current = true;
        }}
        onTouchEnd={() => {
          touchingRef.current = false;
        }}
        onTouchCancel={() => {
          touchingRef.current = false;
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
              testID={testID ? `${testID}-current` : undefined}
              pointerEvents="none"
              style={[styles.current, { transform: [{ translateX: currentX }] }]}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  measuring: {
    opacity: 0,
  },
  dotsRow: {
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  dots: {
    flexDirection: 'row',
    gap: DOT_GAP,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.textMuted,
  },
  // The slide in view: its dot filled in full ink.
  current: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.textPrimary,
  },
});
