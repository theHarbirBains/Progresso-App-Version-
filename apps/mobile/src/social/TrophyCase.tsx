import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Part } from '../design/Part';
import { RecordSweep } from '../design/RecordSweep';
import { Text } from '../design/Text';
import { colors, radii, rankPalettes, spacing, typeScale } from '../design/theme';
import { formatWeight, formatWeightKg } from '../lib/units';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import {
  podiumOrder,
  podiumPlaces,
  trophyTitle,
  trophyTotal,
  type TrophyLift,
  type TrophyPlace,
} from './trophyLifts';

/** Each place's step: first the tallest, as on a podium -- each tall enough for its place and lift. */
const STEP_HEIGHT: Record<TrophyPlace, number> = { 1: 124, 2: 100, 3: 84 };
/** Gold, silver and bronze -- the ranks' own colours (theme's rankPalettes). */
const MEDAL: Record<TrophyPlace, { primary: string; deep: string }> = {
  1: rankPalettes.gold,
  2: rankPalettes.silver,
  3: rankPalettes.bronze,
};
const PLACE_WORD: Record<TrophyPlace, string> = { 1: 'first', 2: 'second', 3: 'third' };
/** When each step starts rising: third, then second, then first. */
const RISE_DELAY_MS: Record<TrophyPlace, number> = { 1: 240, 2: 120, 3: 0 };
/** The first step's light waits until it has landed. */
const SWEEP_AFTER_MS = RISE_DELAY_MS[1] + 420;

/**
 * The trophy case (Harbir's call, 2026-12-03): the 1RMs someone typed in Edit Profile, never
 * filled in from what's logged, on a podium (his ask -- "a podium for each PR"): a step for each
 * of squat, bench and deadlift they filled in, each where they put it (Harbir's call, 2026-12-06 --
 * never by weight; one not placed takes the places left, heaviest highest): the tallest in the middle,
 * then second on its left and third on its right, in gold, silver and bronze. Over each step its
 * weight; on its face its place, and the lift's name under it (Harbir's ask, 2026-12-03). With all
 * three, their total under the floor, as a meet's. Only the lifts they gave are there -- one stands alone -- and with none there's no case.
 * As the profile opens the steps rise out of the floor, third to first, and the first catches one
 * sweep of light; under Reduce Motion they're simply there.
 */
export function TrophyCase({
  lifts,
  weightUnit,
  accent,
  testID,
}: {
  lifts: readonly TrophyLift[];
  weightUnit: 'kg' | 'lb';
  accent: string;
  testID: string;
}) {
  const placed = podiumPlaces(lifts);
  if (placed.length === 0) return null;
  const total = trophyTotal(lifts, weightUnit);
  return (
    <Part testID={testID} title="Trophy Case">
      <View style={styles.stage}>
        {/* A light over the podium. */}
        <LinearGradient
          pointerEvents="none"
          colors={[withAlpha(accent, 0.1), 'transparent']}
          locations={[0, 0.7]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.podium}>
          {podiumOrder(placed).map(({ lift, place }) => (
            <PodiumStep
              key={lift.lift}
              testID={`${testID}-${lift.lift}`}
              lift={lift}
              place={place}
              alone={placed.length === 1}
              weightUnit={weightUnit}
            />
          ))}
        </View>
        <View style={styles.floor} />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0, 0, 0, 0.35)', 'transparent']}
          style={styles.floorShadow}
        />
      </View>
      {total !== null ? (
        <View
          testID={`${testID}-total`}
          style={styles.total}
          accessible
          accessibilityLabel={`Total ${formatWeight(total)} ${weightUnit}`}
        >
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalFigure}>{formatWeight(total)}</Text>
          <Text style={styles.unit}>{weightUnit}</Text>
        </View>
      ) : null}
    </Part>
  );
}

function PodiumStep({
  lift,
  place,
  alone,
  weightUnit,
  testID,
}: {
  lift: TrophyLift;
  place: TrophyPlace;
  /** The only lift typed: its step stands alone in the middle, not across the whole case. */
  alone: boolean;
  weightUnit: 'kg' | 'lb';
  testID: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const rise = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      rise.setValue(1);
      return undefined;
    }
    // Critically damped: up out of the floor and settled, no bounce.
    const up = Animated.spring(rise, {
      toValue: 1,
      delay: RISE_DELAY_MS[place],
      stiffness: 190,
      damping: 28,
      mass: 1,
      useNativeDriver: true,
    });
    up.start();
    return () => up.stop();
    // Once, as it first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const first = place === 1;
  const medal = MEDAL[place];
  const height = STEP_HEIGHT[place];
  const weight = formatWeightKg(lift.weightKg, weightUnit);
  const title = trophyTitle(lift.lift);
  return (
    <View
      testID={testID}
      style={[styles.column, alone && styles.alone]}
      accessible
      accessibilityLabel={`${title}, ${PLACE_WORD[place]} place: one rep max ${weight} ${weightUnit}`}
    >
      {/* What stands on the step: its weight, there once the step is. */}
      <Animated.View
        style={[
          styles.standing,
          {
            opacity: rise.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] }),
            transform: [
              { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
            ],
          },
        ]}
      >
        {first ? <Feather name="award" size={18} color={medal.primary} /> : null}
        <View style={styles.weightRow}>
          <Text
            testID={`${testID}-weight`}
            style={first ? styles.figureFirst : styles.figure}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {weight}
          </Text>
          <Text style={styles.unit}>{weightUnit}</Text>
        </View>
      </Animated.View>
      {/* The step rises out of the floor: the well clips it until it's up. */}
      <View style={[styles.well, { height }]}>
        <Animated.View
          testID={`${testID}-step`}
          style={[
            styles.step,
            {
              borderColor: withAlpha(medal.primary, 0.35),
              borderTopColor: medal.primary,
              transform: [
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) },
              ],
            },
          ]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={[withAlpha(medal.primary, 0.26), withAlpha(medal.deep, 0.12)]}
            style={StyleSheet.absoluteFill}
          />
          <Text style={[first ? styles.placeFirst : styles.place, { color: medal.primary }]}>
            {place}
          </Text>
          <Text
            testID={`${testID}-name`}
            style={styles.lift}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {title}
          </Text>
          {first ? (
            <RecordSweep color={medal.primary} delay={SWEEP_AFTER_MS} testID={`${testID}-sweep`} />
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  // Every step stands on the floor, so the tallest stands highest.
  podium: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  column: {
    flex: 1,
  },
  alone: {
    flex: 0,
    width: '48%',
  },
  standing: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.md,
  },
  // The weight and its unit on one line, on the figure's baseline.
  weightRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 3,
    alignSelf: 'stretch',
  },
  // The lift's name on the step's face, under its place.
  lift: {
    ...typeScale.label,
    color: colors.textSecondaryBright,
    textAlign: 'center',
    alignSelf: 'stretch',
    paddingHorizontal: spacing.xs,
    marginTop: spacing.xs,
  },
  figureFirst: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  figure: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  unit: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  well: {
    overflow: 'hidden',
  },
  // Square on the floor, rounded a little on top, its top edge in its medal's colour.
  step: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderTopWidth: 3,
    borderTopLeftRadius: radii.sm,
    borderTopRightRadius: radii.sm,
    overflow: 'hidden',
  },
  placeFirst: {
    ...typeScale.figureHero,
  },
  place: {
    ...typeScale.figureL,
  },
  floor: {
    height: 3,
    marginHorizontal: -spacing.sm,
    borderRadius: 2,
    backgroundColor: colors.surfaceRaised,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  floorShadow: {
    height: spacing.md,
    marginHorizontal: -spacing.sm,
  },
  total: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingBottom: spacing.xs,
  },
  totalLabel: {
    ...typeScale.label,
    color: colors.textSecondary,
    marginRight: spacing.xs,
  },
  totalFigure: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
});
