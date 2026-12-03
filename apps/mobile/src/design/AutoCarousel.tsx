import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useScreenFocused } from '../navigation/useScreenFocused';
import { colors, spacing } from './theme';

export const AUTO_ADVANCE_MS = 3500;
const DOT = 6;
// The dot of the slide in view, stretched into a short pill.
const DOT_ACTIVE = 16;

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
 * by swipe, advancing every few seconds and wrapping back to the first. It holds still while
 * the person is dragging and while its page isn't the one in view, waits a full AUTO_ADVANCE_MS
 * after they swipe before moving on again, and under Reduce Motion never moves by itself at all --
 * it's swiped by hand, and the dots still say where it is.
 * A quiet row of dots says which slide is showing: the one in view is a short pill in full ink,
 * stretching and sliding along as the strip moves (Harbir's pick). One slide shows on its own,
 * with no dots and no advancing. Feed's Top Sets and the live workout's Last Time
 * both use it, so they move the same way.
 */
export function AutoCarousel<T>({ items, keyOf, renderSlide, initialIndex = 0, testID }: Props<T>) {
  const reduceMotion = useReduceMotionPreference();
  // Nobody sees it advance while another page is open on top of this one.
  const inView = useScreenFocused();
  const [width, setWidth] = useState(0);
  const start = initialIndex > 0 && initialIndex < items.length ? initialIndex : 0;
  const [index, setIndex] = useState(start);
  const indexRef = useRef(start);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const draggingRef = useRef(false);
  // Where the strip is, followed as it moves, for the dots.
  const scrollX = useRef(new Animated.Value(0)).current;
  // Bumped by each swipe, to start the wait for the next advance over.
  const [swipes, setSwipes] = useState(0);
  const count = items.length;

  function goTo(next: number) {
    indexRef.current = next;
    setIndex(next);
    scrollRef.current?.scrollTo({ x: next * width, animated: !reduceMotion });
  }

  useEffect(() => {
    // Under Reduce Motion it never moves by itself (Harbir's call): it's swiped by hand only.
    if (count < 2 || !inView || reduceMotion) return;
    const id = setInterval(() => {
      if (draggingRef.current) return;
      goTo((indexRef.current + 1) % count);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(id);
    // goTo reads width/reduceMotion via closure; restart the timer if either changes, and after
    // every swipe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, width, reduceMotion, inView, swipes]);

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    // Only a swipe of theirs restarts the wait -- not the carousel's own advance settling.
    const swiped = draggingRef.current;
    draggingRef.current = false;
    if (width === 0) return;
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    indexRef.current = next;
    setIndex(next);
    if (swiped) setSwipes((n) => n + 1);
  }

  return (
    <View>
      <Animated.ScrollView
        keyboardDismissMode="on-drag"
        ref={scrollRef}
        // The dots follow the strip as it moves (a width and a colour, so not the native thread).
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: false,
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
        {items.map((item, i) => (
          <View
            key={keyOf(item)}
            testID={testID ? `${testID}-slide-${keyOf(item)}` : undefined}
            style={{ width: width || undefined }}
          >
            {renderSlide(item, i)}
          </View>
        ))}
      </Animated.ScrollView>
      {count > 1 ? (
        <View style={styles.dots}>
          {items.map((item, i) => {
            // How near this slide is to the one in view: 1 in view, 0 a slide or more away.
            const near =
              width > 0
                ? scrollX.interpolate({
                    inputRange: [(i - 1) * width, i * width, (i + 1) * width],
                    outputRange: [0, 1, 0],
                    extrapolate: 'clamp',
                  })
                : null;
            return (
              <Animated.View
                key={keyOf(item)}
                testID={testID ? `${testID}-dot-${i}` : undefined}
                accessibilityState={{ selected: i === index }}
                style={[
                  styles.dot,
                  near
                    ? {
                        width: near.interpolate({
                          inputRange: [0, 1],
                          outputRange: [DOT, DOT_ACTIVE],
                        }),
                        backgroundColor: near.interpolate({
                          inputRange: [0, 1],
                          outputRange: [colors.textMuted, colors.textPrimary],
                        }),
                      }
                    : i === index
                      ? styles.dotActive
                      : null,
                ]}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: {
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.textMuted,
  },
  dotActive: {
    width: DOT_ACTIVE,
    backgroundColor: colors.textPrimary,
  },
});
