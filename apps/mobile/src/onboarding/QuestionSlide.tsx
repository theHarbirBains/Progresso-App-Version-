import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { RiseInGroup } from '../design/RiseIn';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/** Which way onboarding just moved: on to the next question, or back to the one before. */
export type SlideDirection = 'forward' | 'back';

/** How far a question travels as it comes in. */
const SLIDE = 48;
// Critically damped: it arrives without a bounce, as a page turning does.
const SPRING = { stiffness: 260, damping: 32, mass: 1 } as const;
const REDUCED_FADE_MS = 160;

/**
 * One onboarding question as it comes in (Harbir's pick, section 9 -- questions slide): moving
 * on, it slides in from the right; going back, from the left, so the questions read as pages
 * turned forward and back. It fades in over the first half of the way. Nothing inside rises on
 * its own -- the slide carries the whole question (`RiseInGroup still`). Key it by the question,
 * so each one slides in once. Under Reduce Motion it fades in where it stands.
 */
export function QuestionSlide({
  direction,
  children,
  style,
  testID,
}: {
  direction: SlideDirection;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = reduceMotion
      ? Animated.timing(progress, {
          toValue: 1,
          duration: REDUCED_FADE_MS,
          useNativeDriver: true,
        })
      : Animated.spring(progress, { toValue: 1, ...SPRING, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
    // Once, as the question comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const from = direction === 'back' ? -SLIDE : SLIDE;
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          opacity: progress.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [0, 1, 1],
            extrapolate: 'clamp',
          }),
          transform: reduceMotion
            ? []
            : [
                {
                  translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }),
                },
              ],
        },
      ]}
    >
      <RiseInGroup still>{children}</RiseInGroup>
    </Animated.View>
  );
}
