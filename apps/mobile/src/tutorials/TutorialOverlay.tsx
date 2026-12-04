import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
  type HostInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PrimaryButton, TextButton } from '../design/Button';
import { haptic } from '../design/haptics';
import { IconButton } from '../design/IconButton';
import { Press } from '../design/Press';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import {
  ARROW_SIZE,
  HOLE_RADIUS,
  arrowOffset,
  between,
  cardPlacement,
  dimPath,
  holeFor,
  type Rect,
} from './spotlight';
import {
  stepText,
  TUTORIALS,
  type TutorialContext,
  type TutorialKey,
  type TutorialStep,
} from './tutorials';

/** What's on the screen: the offer, or a step of the tutorial with the targets it found. */
export type TutorialShown =
  | { key: TutorialKey; stage: 'offer' }
  | { key: TutorialKey; stage: 'tour'; steps: { step: TutorialStep; rect: Rect }[]; index: number };

/** The page under it, nearly gone: the one ground, mostly opaque. */
const DIM = withAlpha(colors.background, 0.82);
/** The light gliding from one target to the next; everything easing in and out. */
const MOVE_MS = 320;
const FADE_MS = 240;
const LEAVE_MS = 180;

/**
 * The tutorial over the page (Harbir's reference, in Progresso's own look): everything but what a
 * step is about fades back under the one ground, a rounded hole of light over its target with an
 * accent ring, and a card beside it -- the step's number, its title, a line, Back, a dot a step and
 * Next (Done on the last), and a close. The light glides from target to target, starting from
 * wherever it is, so a quick Next never jumps; the card settles in beside it. First, the offer: the
 * page dimmed and a card at the foot -- Show Me or Skip. Under Reduce Motion nothing moves, it only
 * fades. Under it, nothing can be touched; VoiceOver hears each step as it comes.
 */
export function TutorialOverlay({
  shown,
  context,
  onShowMe,
  onSkip,
  onStep,
  onDone,
}: {
  shown: TutorialShown;
  context: TutorialContext;
  onShowMe: () => void;
  onSkip: () => void;
  onStep: (index: number) => void;
  onDone: () => void;
}) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotionPreference();
  const accent = useAppTheme().accent.accent;
  const tutorial = TUTORIALS[shown.key];

  // Where the overlay sits in the window, so a target measured in it lines up exactly.
  const rootRef = useRef<HostInstance>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  // Everything fades in as it opens, and out as it goes.
  const veil = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const leaving = useRef(false);
  useEffect(() => {
    if (reduceMotion) return undefined;
    const fade = Animated.timing(veil, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [reduceMotion, veil]);

  function leave(then: () => void) {
    if (leaving.current) return;
    leaving.current = true;
    if (reduceMotion) {
      then();
      return;
    }
    Animated.timing(veil, {
      toValue: 0,
      duration: LEAVE_MS,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => then());
  }

  const close = () => leave(shown.stage === 'offer' ? onSkip : onDone);

  // Android's back closes it, as VoiceOver's escape does.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  // The step's light: its target with room round it, in the overlay's own points.
  const tour = shown.stage === 'tour' ? shown : null;
  const current = tour ? tour.steps[tour.index]! : null;
  const target = current
    ? holeFor(
        {
          ...current.rect,
          x: current.rect.x - origin.x,
          y: current.rect.y - origin.y,
        },
        window,
      )
    : null;

  // The hole glides there from wherever it is now (opening from the target's middle the first
  // time) -- interrupted by a quick Next, it carries on from where it was.
  const [hole, setHole] = useState<Rect | null>(null);
  const holeNow = useRef<Rect | null>(null);
  const glide = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!target) {
      holeNow.current = null;
      setHole(null);
      return undefined;
    }
    const to = target;
    const from = holeNow.current ?? {
      x: to.x + to.width / 2,
      y: to.y + to.height / 2,
      width: 0,
      height: 0,
    };
    if (reduceMotion) {
      holeNow.current = to;
      setHole(to);
      return undefined;
    }
    glide.setValue(0);
    const listener = glide.addListener(({ value }) => {
      const at = between(from, to, value);
      holeNow.current = at;
      setHole(at);
    });
    const run = Animated.timing(glide, {
      toValue: 1,
      duration: MOVE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    run.start(({ finished }) => {
      if (!finished) return;
      holeNow.current = to;
      setHole(to);
    });
    return () => {
      run.stop();
      glide.removeListener(listener);
    };
    // The target's own figures: a new object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.x, target?.y, target?.width, target?.height, reduceMotion]);

  // VoiceOver hears the offer, and each step as it comes.
  useEffect(() => {
    if (shown.stage === 'offer') {
      AccessibilityInfo.announceForAccessibility(`Take a quick tour of ${tutorial.place}?`);
    } else if (current) {
      AccessibilityInfo.announceForAccessibility(
        `Step ${shown.index + 1} of ${shown.steps.length}. ${current.step.title}. ${stepText(
          current.step,
          context,
        )}`,
      );
    }
    // Once a step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.stage, tour?.index]);

  return (
    <Animated.View
      ref={rootRef}
      testID="tutorial-overlay"
      style={[StyleSheet.absoluteFill, { opacity: veil }]}
      onLayout={() => {
        const node = rootRef.current;
        if (node && typeof node.measureInWindow === 'function') {
          node.measureInWindow((x, y) => setOrigin({ x, y }));
        }
      }}
      // Nothing under it takes a touch while it's up.
      onStartShouldSetResponder={() => true}
      accessibilityViewIsModal
      onAccessibilityEscape={close}
    >
      <Svg
        width={window.width}
        height={window.height}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Path d={dimPath(window, hole)} fill={DIM} fillRule="evenodd" />
      </Svg>
      {hole && hole.width > 0 && hole.height > 0 ? (
        <View
          testID="tutorial-light"
          pointerEvents="none"
          style={[
            styles.ring,
            {
              left: hole.x,
              top: hole.y,
              width: hole.width,
              height: hole.height,
              borderColor: accent,
              shadowColor: accent,
            },
          ]}
        />
      ) : null}

      {shown.stage === 'offer' ? (
        <OfferCard
          place={tutorial.place}
          bottom={insets.bottom + spacing.xl}
          reduceMotion={reduceMotion}
          onShowMe={() => {
            haptic('selection');
            onShowMe();
          }}
          onSkip={() => leave(onSkip)}
        />
      ) : tour && current && target ? (
        <StepCard
          key={tour.index}
          number={tour.index + 1}
          count={tour.steps.length}
          title={current.step.title}
          text={stepText(current.step, context)}
          hole={target}
          accent={accent}
          reduceMotion={reduceMotion}
          onBack={() => {
            haptic('selection');
            onStep(tour.index - 1);
          }}
          onNext={() => {
            haptic('selection');
            if (tour.index + 1 < tour.steps.length) onStep(tour.index + 1);
            else leave(onDone);
          }}
          onClose={close}
        />
      ) : null}
    </Animated.View>
  );
}

/** The offer: a card at the foot of the dimmed page, rising into place. */
function OfferCard({
  place,
  bottom,
  reduceMotion,
  onShowMe,
  onSkip,
}: {
  place: string;
  bottom: number;
  reduceMotion: boolean;
  onShowMe: () => void;
  onSkip: () => void;
}) {
  const rise = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    // Critically damped: it arrives, it doesn't bounce.
    const spring = Animated.spring(rise, {
      toValue: 1,
      stiffness: 260,
      damping: 32,
      mass: 1,
      useNativeDriver: true,
    });
    spring.start();
    return () => spring.stop();
  }, [reduceMotion, rise]);

  return (
    <Animated.View
      testID="tutorial-offer"
      style={[
        styles.card,
        styles.offer,
        {
          bottom,
          opacity: rise,
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
          ],
        },
      ]}
    >
      <Text testID="tutorial-offer-title" accessibilityRole="header" style={styles.offerTitle}>
        Take a quick tour of {place}?
      </Text>
      <Text style={styles.body}>
        A few steps on what&apos;s here. You can see it again from Settings.
      </Text>
      <View style={styles.offerActions}>
        <PrimaryButton testID="tutorial-offer-show" label="Show Me" onPress={onShowMe} />
        <TextButton testID="tutorial-offer-skip" label="Skip" onPress={onSkip} />
      </View>
    </Animated.View>
  );
}

/** A step's card beside its light: placed once it knows its own height, then settling in. */
function StepCard({
  number,
  count,
  title,
  text,
  hole,
  accent,
  reduceMotion,
  onBack,
  onNext,
  onClose,
}: {
  number: number;
  count: number;
  title: string;
  text: string;
  hole: Rect;
  accent: string;
  reduceMotion: boolean;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const settle = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const width = window.width - spacing.lg * 2;
  const left = spacing.lg;
  const placed = height > 0 ? cardPlacement(hole, height, window, insets) : null;

  useEffect(() => {
    if (!placed || reduceMotion) return undefined;
    const run = Animated.timing(settle, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [placed !== null, reduceMotion, settle]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = number === count;
  const arrowLeft = arrowOffset(hole, left, width);
  return (
    <Animated.View
      testID="tutorial-card"
      onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}
      style={[
        styles.card,
        {
          left,
          width,
          top: placed?.top ?? 0,
          opacity: placed ? settle : 0,
          transform: [
            {
              translateY: settle.interpolate({
                inputRange: [0, 1],
                outputRange: [placed?.above ? -8 : 8, 0],
              }),
            },
          ],
        },
      ]}
    >
      {placed ? (
        <View
          pointerEvents="none"
          style={[
            styles.arrow,
            { left: arrowLeft },
            placed.above ? styles.arrowBelow : styles.arrowAbove,
          ]}
        />
      ) : null}
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: withAlpha(accent, 0.16) }]}>
          <Text testID="tutorial-step-number" style={[styles.badgeText, { color: accent }]}>
            {number}
          </Text>
        </View>
        <Text
          testID="tutorial-step-title"
          accessibilityRole="header"
          style={styles.title}
          numberOfLines={2}
        >
          {title}
        </Text>
        <IconButton
          bare
          testID="tutorial-close"
          icon="x"
          color={colors.textSecondary}
          onPress={onClose}
          accessibilityLabel="Close the tour"
        />
      </View>
      <Text testID="tutorial-step-text" style={[styles.body, styles.stepBody]}>
        {text}
      </Text>
      <View style={styles.footer}>
        <Press
          testID="tutorial-back"
          onPress={onBack}
          disabled={number === 1}
          style={[styles.footerButton, number === 1 && styles.hidden]}
          accessibilityRole="button"
          accessibilityLabel="Back"
          accessibilityElementsHidden={number === 1}
          importantForAccessibility={number === 1 ? 'no-hide-descendants' : 'auto'}
        >
          <Feather name="chevron-left" size={18} color={colors.textPrimary} />
          <Text style={styles.footerLabel}>Back</Text>
        </Press>
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={`Step ${number} of ${count}`}
          testID="tutorial-dots"
        >
          {Array.from({ length: count }, (_, index) => (
            <View
              key={index}
              testID={`tutorial-dot-${index}`}
              style={[
                styles.dot,
                // The step showing: a dot like the rest, filled in the accent.
                index === number - 1 && { backgroundColor: accent },
              ]}
            />
          ))}
        </View>
        <Press
          testID="tutorial-next"
          onPress={onNext}
          style={[styles.footerButton, styles.footerNext]}
          accessibilityRole="button"
          accessibilityLabel={last ? 'Done' : `Next, step ${number + 1} of ${count}`}
        >
          <Text style={styles.footerLabel}>{last ? 'Done' : 'Next'}</Text>
          {last ? null : <Feather name="chevron-right" size={18} color={colors.textPrimary} />}
        </Press>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderRadius: HOLE_RADIUS,
    borderWidth: 2,
    shadowOpacity: 0.55,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  card: {
    position: 'absolute',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  offer: {
    left: spacing.lg,
    right: spacing.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  offerTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  offerActions: {
    marginTop: spacing.md,
    gap: spacing.xs,
    alignItems: 'stretch',
  },
  // The pointer: a square turned on its corner, half of it showing past the card's edge.
  arrow: {
    position: 'absolute',
    width: ARROW_SIZE,
    height: ARROW_SIZE,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.hairlineStrong,
    transform: [{ rotate: '45deg' }],
  },
  arrowAbove: {
    top: -ARROW_SIZE / 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  arrowBelow: {
    bottom: -ARROW_SIZE / 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingTop: spacing.sm,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...typeScale.figureS,
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
    flex: 1,
  },
  body: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  stepBody: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
    paddingHorizontal: spacing.sm,
  },
  footerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
  },
  footerNext: {
    justifyContent: 'flex-end',
  },
  footerLabel: {
    ...typeScale.buttonLabel,
    color: colors.textPrimary,
  },
  hidden: {
    opacity: 0,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: withAlpha(colors.textMuted, 0.55),
  },
});
