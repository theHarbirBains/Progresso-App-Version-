import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { figureSexFor } from '../exercises/MuscleBrowseStrip';
import type { MuscleGroup } from '../exercises/muscleGroups';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useScreenFocused } from '../navigation/useScreenFocused';
import { useProfileIfAny } from '../profile/profileContext';
import type { GroupActivity } from './muscleActivity';
import { heatmapFor, MuscleActivityFigure } from './MuscleActivityFigure';

/** How long each face rests, to be read, before the coin turns on. */
export const COIN_HOLD_MS = 1800;
/** How long a half turn takes, front to back or back to front. */
export const COIN_TURN_MS = 2600;
/** The depth the turn is seen from: lower is a stronger 3D. */
const PERSPECTIVE = 900;

/**
 * Muscle Activity's heat map as a coin (Harbir's pick, 2026-12-03): his front and back figures are
 * its two faces, turning on its upright axis with perspective -- each face held a moment to be
 * read, then edge-on round to the other, and on round -- the colours the same through the turn.
 * Just for show (his call): nothing on it is tapped; the breakdown below opens each muscle, and
 * the one opened stands out on both faces (`selected`). It rests while its page isn't the one in
 * view. Under Reduce Motion it doesn't turn: the front and the back side by side, still.
 */
export function MuscleCoin({
  activity,
  selected,
  height,
  sideBySideHeight,
}: {
  activity: readonly GroupActivity[];
  selected: MuscleGroup | null;
  /** The coin's height. */
  height: number;
  /** Each figure's height side by side, under Reduce Motion. */
  sideBySideHeight: number;
}) {
  const reduceMotion = useReduceMotionPreference();
  const focused = useScreenFocused();
  const art = heatmapFor(figureSexFor(useProfileIfAny()?.gender));
  const turn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion || !focused) return undefined;
    turn.setValue(0);
    const half = (toValue: number) =>
      Animated.timing(turn, {
        toValue,
        duration: COIN_TURN_MS,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    // Round and round: back at the front, the next turn starts from it -- no jump.
    const spin = Animated.loop(
      Animated.sequence([
        Animated.delay(COIN_HOLD_MS),
        half(0.5),
        Animated.delay(COIN_HOLD_MS),
        half(1),
      ]),
    );
    spin.start();
    return () => spin.stop();
  }, [reduceMotion, focused, turn]);

  if (!art) return null;

  if (reduceMotion) {
    return (
      <View testID="muscle-activity-coin-still" style={styles.sideBySide}>
        {(['front', 'back'] as const).map((side) => (
          <View key={side} style={styles.column}>
            <MuscleActivityFigure
              testID={side === 'front' ? 'muscle-activity-figure' : 'muscle-activity-rear'}
              activity={activity}
              side={side}
              selected={selected}
              height={sideBySideHeight}
            />
            <Text style={styles.label}>{side === 'front' ? 'Front' : 'Back'}</Text>
          </View>
        ))}
      </View>
    );
  }

  const width = Math.round(height * Math.max(art.front.aspect, art.back.aspect));
  const face = (offset: 0 | 180) => ({
    transform: [
      { perspective: PERSPECTIVE },
      {
        rotateY: turn.interpolate({
          inputRange: [0, 1],
          outputRange: [`${offset}deg`, `${offset + 360}deg`],
        }),
      },
    ],
  });

  return (
    <View testID="muscle-activity-coin" style={[styles.coin, { width, height }]}>
      {/* Each face hides its back, so only the one turned towards you shows. */}
      <Animated.View style={[styles.face, face(0)]}>
        <MuscleActivityFigure
          testID="muscle-activity-figure"
          activity={activity}
          side="front"
          selected={selected}
          height={height}
        />
      </Animated.View>
      <Animated.View style={[styles.face, face(180)]}>
        <MuscleActivityFigure
          testID="muscle-activity-rear"
          activity={activity}
          side="back"
          selected={selected}
          height={height}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  coin: {
    alignSelf: 'center',
    marginTop: spacing.md,
  },
  face: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    backfaceVisibility: 'hidden',
  },
  sideBySide: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xl,
    marginTop: spacing.md,
  },
  column: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  label: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
