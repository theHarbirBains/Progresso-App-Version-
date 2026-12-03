import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { CascadeIn } from '../design/CascadeIn';
import { Part } from '../design/Part';
import { RecordMark } from '../design/RecordMark';
import { RecordSweep } from '../design/RecordSweep';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { formatWeightKg } from '../lib/units';
import { withAlpha } from '../theme/accentColor';
import { heaviestTrophy, trophiesInOrder, trophyTitle, type TrophyLift } from './trophyLifts';

/** A plaque's least height, so the plaques stand level on the ledge. */
const PLAQUE_HEIGHT = 148;

/**
 * The trophy case (Harbir's call, 2026-12-03 -- the trophy shelf): the 1RMs someone typed in Edit
 * Profile, never filled in from what's logged -- a plaque for each of squat, bench and deadlift
 * they filled in, in a meet's order, standing on one lit ledge. Only the lifts they gave are there:
 * one plaque fills the case as if it only ever had room for one, and with none there's no case.
 * Each plaque: the 1RM mark, the weight in mono, the unit and the lift; the heaviest is edged in
 * the accent and catches one sweep of it. They pop in one after another as the profile opens;
 * under Reduce Motion they're simply there.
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
  const shown = trophiesInOrder(lifts);
  if (shown.length === 0) return null;
  const heaviest = heaviestTrophy(shown);
  return (
    <Part testID={testID} title="Trophy Case">
      <View style={styles.case}>
        {/* The light over the shelf. */}
        <LinearGradient
          pointerEvents="none"
          colors={[withAlpha(colors.chalk, 0.06), 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.row}>
          {shown.map((lift, index) => (
            <Plaque
              key={lift.lift}
              testID={`${testID}-${lift.lift}`}
              lift={lift}
              index={index}
              compact={shown.length === 3}
              heaviest={lift.lift === heaviest}
              weightUnit={weightUnit}
              accent={accent}
            />
          ))}
        </View>
        <View style={styles.ledge} />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0, 0, 0, 0.35)', 'transparent']}
          style={styles.ledgeShadow}
        />
      </View>
    </Part>
  );
}

function Plaque({
  lift,
  index,
  compact,
  heaviest,
  weightUnit,
  accent,
  testID,
}: {
  lift: TrophyLift;
  index: number;
  /** Three to a shelf: the figure a size down, so a four-digit lift still fits. */
  compact: boolean;
  heaviest: boolean;
  weightUnit: 'kg' | 'lb';
  accent: string;
  testID: string;
}) {
  const weight = formatWeightKg(lift.weightKg, weightUnit);
  const title = trophyTitle(lift.lift);
  return (
    <CascadeIn index={index} style={styles.slot}>
      <View
        testID={testID}
        style={[styles.plaque, heaviest && { borderColor: withAlpha(accent, 0.7) }]}
        accessible
        accessibilityLabel={`${title}: one rep max ${weight} ${weightUnit}${
          heaviest ? ', the heaviest' : ''
        }`}
      >
        {/* Light catching the plaque's top. */}
        <LinearGradient
          pointerEvents="none"
          colors={[withAlpha(colors.chalk, 0.08), 'transparent']}
          locations={[0, 0.55]}
          style={StyleSheet.absoluteFill}
        />
        <RecordMark kind="1RM" color={accent} />
        <View style={styles.figureBlock}>
          <Text
            testID={`${testID}-weight`}
            style={compact ? styles.figureCompact : styles.figure}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {weight}
          </Text>
          <Text style={styles.unit}>{weightUnit}</Text>
        </View>
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
        {heaviest ? <RecordSweep color={accent} testID={`${testID}-sweep`} /> : null}
      </View>
    </CascadeIn>
  );
}

const styles = StyleSheet.create({
  case: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  // Every plaque as tall as the tallest, so they stand level on the ledge.
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  slot: {
    flex: 1,
  },
  // Rounded on top and standing flat on the ledge, as a plaque does.
  plaque: {
    flexGrow: 1,
    minHeight: PLAQUE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    borderTopLeftRadius: radii.md,
    borderTopRightRadius: radii.md,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    overflow: 'hidden',
  },
  figureBlock: {
    alignItems: 'center',
  },
  figure: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  figureCompact: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  unit: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  ledge: {
    height: 4,
    marginHorizontal: -spacing.xs,
    borderRadius: 2,
    backgroundColor: colors.surfaceRaised,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  ledgeShadow: {
    height: spacing.md,
    marginHorizontal: -spacing.xs,
  },
});
