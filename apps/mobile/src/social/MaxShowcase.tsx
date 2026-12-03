import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { TextButton } from '../design/Button';
import { CascadeIn } from '../design/CascadeIn';
import { Part } from '../design/Part';
import { Press } from '../design/Press';
import { RecordMark } from '../design/RecordMark';
import { RecordSweep } from '../design/RecordSweep';
import { Skeleton } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { formatWeightKg } from '../lib/units';
import { withAlpha } from '../theme/accentColor';
import { formatShortDate } from '../workouts/workoutFormat';
import { heaviestLift, type ShowcaseEntry } from './oneRepMaxShowcase';
import type { ShowcaseState } from './useMaxShowcase';

/** A plaque's least height, so a placeholder and the plaque it becomes stand the same. */
const PLAQUE_HEIGHT = 168;

/**
 * The 1RM display case (Harbir's call, 2026-12-03 -- the trophy shelf): the top of a profile's PRs
 * tab, a plaque for each of squat, bench and deadlift they hold a true 1RM on, in a meet's order,
 * standing on one lit ledge. Only the lifts they have are there -- one plaque fills the case as if
 * it only ever had room for one. Each plaque: the 1RM mark, the weight in mono, the unit, the lift
 * (and its version, "Sumo"), and when it was lifted; the heaviest is edged in the accent and
 * catches one sweep of it. They pop in one after another as the tab opens; under Reduce Motion
 * they're simply there. A plaque opens that exercise's page.
 */
export function MaxShowcase({
  state,
  weightUnit,
  accent,
  onOpen,
  onRetry,
  testID,
}: {
  state: ShowcaseState;
  weightUnit: 'kg' | 'lb';
  accent: string;
  onOpen: (entry: ShowcaseEntry) => void;
  onRetry: () => void;
  testID: string;
}) {
  if (state.status === 'none') return null;
  return (
    <Part testID={testID} title="Display Case" first>
      {state.status === 'error' ? (
        <View style={styles.error}>
          <Text testID={`${testID}-error`} style={styles.errorText}>
            Couldn&apos;t load the display case.
          </Text>
          <TextButton testID={`${testID}-retry`} label="Try Again" onPress={onRetry} />
        </View>
      ) : (
        <View style={styles.case}>
          {/* The light over the shelf. */}
          <LinearGradient
            pointerEvents="none"
            colors={[withAlpha(colors.chalk, 0.06), 'transparent']}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.row}>
            {state.status === 'loading'
              ? Array.from({ length: state.count }, (_, index) => (
                  <Skeleton
                    key={index}
                    testID={`${testID}-loading-${index}`}
                    height={PLAQUE_HEIGHT}
                    radius={radii.md}
                    style={styles.slot}
                  />
                ))
              : state.entries.map((entry, index) => (
                  <Plaque
                    key={entry.key}
                    testID={`${testID}-${entry.key}`}
                    entry={entry}
                    index={index}
                    compact={state.entries.length === 3}
                    heaviest={entry.key === heaviestLift(state.entries)}
                    weightUnit={weightUnit}
                    accent={accent}
                    onOpen={onOpen}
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
      )}
    </Part>
  );
}

function Plaque({
  entry,
  index,
  compact,
  heaviest,
  weightUnit,
  accent,
  onOpen,
  testID,
}: {
  entry: ShowcaseEntry;
  index: number;
  /** Three to a shelf: the figure a size down, so a four-digit lift still fits. */
  compact: boolean;
  heaviest: boolean;
  weightUnit: 'kg' | 'lb';
  accent: string;
  onOpen: (entry: ShowcaseEntry) => void;
  testID: string;
}) {
  const weight = formatWeightKg(entry.weightKg, weightUnit);
  const date = formatShortDate(entry.achievedAt);
  const name = entry.variant ? `${entry.title}, ${entry.variant}` : entry.title;
  return (
    <CascadeIn index={index} style={styles.slot}>
      <Press
        testID={testID}
        onPress={() => onOpen(entry)}
        style={[styles.plaque, heaviest && { borderColor: withAlpha(accent, 0.7) }]}
        accessibilityRole="button"
        accessibilityLabel={`${name}: one rep max ${weight} ${weightUnit}, ${date}${
          heaviest ? ', the heaviest' : ''
        }. See every top set and record`}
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
        <View style={styles.nameBlock}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
            {entry.title}
          </Text>
          {entry.variant ? (
            <Text style={styles.variant} numberOfLines={1}>
              {entry.variant}
            </Text>
          ) : null}
          <Text style={styles.date} numberOfLines={1} adjustsFontSizeToFit>
            {date}
          </Text>
        </View>
        {heaviest ? <RecordSweep color={accent} testID={`${testID}-sweep`} /> : null}
      </Press>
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
  nameBlock: {
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  variant: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  date: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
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
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flexShrink: 1,
  },
});
