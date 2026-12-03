import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, radii, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/** Each letter's share of the strip. */
export const LETTER_HEIGHT = 16;
/** The strip's width: room for a thumb at the screen's edge, the letters centred in it. */
export const SCRUBBER_WIDTH = 28;
const BUBBLE = 56;

/** The letter at `y` down a strip of `count` letters, held to the first and last. */
export function letterAt(y: number, count: number): number {
  if (count <= 0) return -1;
  return Math.max(0, Math.min(count - 1, Math.floor(y / LETTER_HEIGHT)));
}

/**
 * The library's index, as iPhone's Contacts has (Harbir's pick, section 3): its letters down the
 * right edge, a finger on them jumping the list to that letter and dragging through the rest, a
 * selection tick at each one passed and the letter shown large beside the finger. Fades in once
 * the list's own top (search, filters) has scrolled away, so it never sits over them. VoiceOver
 * reads it as one adjustable element ("Index, B"), swiped up or down a letter at a time, as
 * iPhone's own is. Touch goes through the plain responder system, so it never competes with the
 * list's scroll: the strip isn't inside it.
 */
export function LetterScrubber({
  letters,
  onLetter,
  shown,
  accentColor,
  testID,
}: {
  letters: readonly string[];
  /** Jump to this letter (its index in `letters`). */
  onLetter: (index: number) => void;
  /** Whether it's offered now: hidden (and untouchable) while the list's top is in view. */
  shown: boolean;
  accentColor: string;
  testID: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const presence = useRef(new Animated.Value(shown ? 1 : 0)).current;
  // The letter under the finger and where the finger is, while it's down.
  const [held, setHeld] = useState<{ index: number; y: number } | null>(null);
  // The letter VoiceOver is on, between swipes.
  const [current, setCurrent] = useState(0);
  const last = useRef(-1);

  useEffect(() => {
    if (reduceMotion) {
      presence.setValue(shown ? 1 : 0);
      return;
    }
    Animated.timing(presence, {
      toValue: shown ? 1 : 0,
      duration: shown ? 180 : 120,
      useNativeDriver: true,
    }).start();
  }, [shown, reduceMotion, presence]);

  // A shorter list (a filter) never leaves the index pointing past its last letter.
  useEffect(() => {
    if (current >= letters.length) setCurrent(Math.max(0, letters.length - 1));
  }, [letters.length, current]);

  function pick(y: number) {
    const index = letterAt(y, letters.length);
    if (index < 0) return;
    setHeld({ index, y: Math.max(0, Math.min(letters.length * LETTER_HEIGHT, y)) });
    if (index === last.current) return;
    last.current = index;
    setCurrent(index);
    haptic('selection');
    onLetter(index);
  }

  function release() {
    last.current = -1;
    setHeld(null);
  }

  function step(by: 1 | -1) {
    const index = Math.max(0, Math.min(letters.length - 1, current + by));
    if (index === current) return;
    setCurrent(index);
    onLetter(index);
  }

  if (letters.length === 0) return null;
  const height = letters.length * LETTER_HEIGHT;
  return (
    <Animated.View
      testID={`${testID}-frame`}
      pointerEvents={shown ? 'box-none' : 'none'}
      style={[styles.frame, { opacity: presence }]}
    >
      {/* The strip's own height, centred: the bubble is placed against it. */}
      <View pointerEvents="box-none" style={[styles.column, { height }]}>
        {held ? (
          <View
            testID={`${testID}-bubble`}
            pointerEvents="none"
            style={[
              styles.bubble,
              { top: Math.max(-BUBBLE / 2, Math.min(height - BUBBLE / 2, held.y - BUBBLE / 2)) },
            ]}
          >
            <Text style={styles.bubbleLetter}>{letters[held.index]}</Text>
          </View>
        ) : null}
        <View
          testID={testID}
          style={[styles.strip, { height }]}
          // The plain responder system: the strip takes the touch from its first moment and never
          // lets the list have it, so a drag down it is always a scrub, never a scroll.
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(event: GestureResponderEvent) => pick(event.nativeEvent.locationY)}
          onResponderMove={(event: GestureResponderEvent) => pick(event.nativeEvent.locationY)}
          onResponderRelease={release}
          onResponderTerminate={release}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Index"
          accessibilityValue={{ text: letters[current] ?? '' }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'increment') step(1);
            else if (event.nativeEvent.actionName === 'decrement') step(-1);
          }}
        >
          {/* The letters never take the touch, so it's always measured down the strip itself. */}
          <View pointerEvents="none">
            {letters.map((letter) => (
              <Text key={letter} style={[styles.letter, { color: accentColor }]}>
                {letter}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Down the right edge, centred top to bottom in the room the list has.
  frame: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: SCRUBBER_WIDTH + BUBBLE + 12,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  column: {
    width: SCRUBBER_WIDTH + BUBBLE + 12,
  },
  strip: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: SCRUBBER_WIDTH,
  },
  letter: {
    ...typeScale.caption,
    height: LETTER_HEIGHT,
    lineHeight: LETTER_HEIGHT,
    textAlign: 'center',
  },
  // The letter under the finger, large, as an attempt box would hold it.
  bubble: {
    position: 'absolute',
    right: SCRUBBER_WIDTH + 12,
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleLetter: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
});
