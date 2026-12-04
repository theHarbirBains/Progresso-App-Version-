import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { AppCard } from '../design/AppCard';
import { Badge } from '../design/Badge';
import { SectionHeader } from '../design/SectionHeader';
import { Text } from '../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import { MuscleFigure } from '../exercises/MuscleFigure';
import { withAlpha } from '../theme/accentColor';
import { PRESET_DESCRIPTIONS, PRESET_ICONS } from './workoutSplitPresetDisplay';
import type { WorkoutSplitPreset } from './workoutSplitPresets';

// Workout Splits' cards, after Harbir's reference (November 2026): a split of the person's own, a
// ready-made split to start from, and the way to Workout Programs -- each an icon well in the
// accent and words in the heading face -- Programs' with one of Harbir's figures in its well.

const WELL = 52;

/** A square well with a glyph in the accent: what the card is, at a glance. */
function IconWell({ children, accentColor }: { children: ReactNode; accentColor: string }) {
  return (
    <View style={[styles.well, { backgroundColor: withAlpha(accentColor, 0.1) }]}>{children}</View>
  );
}

/** A section's heading, with a quiet link on its right ("View All"). */
export function SplitsHeading({
  label,
  action,
  accentColor,
  testID,
}: {
  label: string;
  action?: { label: string; onPress: () => void; testID?: string };
  accentColor: string;
  testID?: string;
}) {
  return (
    <View style={styles.heading}>
      <SectionHeader testID={testID} label={label} />
      {action ? (
        <TouchableOpacity
          testID={action.testID}
          onPress={action.onPress}
          hitSlop={12}
          style={styles.headingAction}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <Text style={[styles.headingActionText, { color: accentColor }]}>{action.label}</Text>
          <Feather name="chevron-right" size={16} color={accentColor} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/**
 * A ready-made split to start from: its glyph in a well, its name in the heading face, what it's
 * for, its days as chips, and a chevron. A tap makes it a split of their own and the active one.
 */
export function PresetCard({
  preset,
  busy,
  disabled,
  accentColor,
  onPress,
  testID,
}: {
  preset: WorkoutSplitPreset;
  busy: boolean;
  disabled: boolean;
  accentColor: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <AppCard
      testID={testID}
      onPress={onPress}
      accessibilityLabel={`${preset.name}. ${PRESET_DESCRIPTIONS[preset.id] ?? ''} Days: ${preset.days
        .map((day) => day.name)
        .join(', ')}`}
      style={[busy && [styles.activeCard, { borderColor: accentColor }], disabled && styles.faded]}
    >
      <View style={styles.presetRow}>
        <IconWell accentColor={accentColor}>
          <Feather name={PRESET_ICONS[preset.id] ?? 'layers'} size={22} color={accentColor} />
        </IconWell>
        <View style={styles.presetWords}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {preset.name}
          </Text>
          {PRESET_DESCRIPTIONS[preset.id] ? (
            <Text style={styles.description}>{PRESET_DESCRIPTIONS[preset.id]}</Text>
          ) : null}
          <View style={styles.chips}>
            {preset.days.map((day) => (
              <View key={day.name} style={styles.chip}>
                <Text style={styles.chipText}>{day.name}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.chevron}>
          <Feather
            name={busy ? 'check' : 'chevron-right'}
            size={18}
            color={busy ? accentColor : colors.textPrimary}
          />
        </View>
      </View>
    </AppCard>
  );
}

/**
 * The way to Workout Programs: one of Harbir's figures in the accent in a well of its own, "Workout
 * Programs" and what they are, and a chevron -- or, while they're Coming Soon, a badge saying so,
 * and nothing to tap.
 */
export function WorkoutProgramsCard({
  open,
  accentColor,
  onPress,
  testID,
}: {
  open: boolean;
  accentColor: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <AppCard
      testID={testID}
      onPress={open ? onPress : undefined}
      accessibilityLabel={
        open
          ? 'Workout Programs. Ready-made, structured programs for your goals.'
          : 'Workout Programs. Coming soon.'
      }
    >
      <View style={styles.programsRow}>
        <View style={styles.programsArt}>
          <MuscleFigure group="back" accentColor={accentColor} width={104} height={118} />
        </View>
        <View style={styles.programsWords}>
          <Text style={styles.cardTitle}>Workout Programs</Text>
          <Text style={styles.description}>Ready-made, structured programs for your goals.</Text>
          {open ? null : (
            <View style={styles.badgeRow}>
              <Badge
                testID={`${testID}-coming-soon`}
                label="Coming Soon"
                color={colors.textMuted}
                backgroundColor={colors.surfaceRaised}
              />
            </View>
          )}
        </View>
        {open ? (
          <View style={styles.chevron}>
            <Feather name="chevron-right" size={18} color={colors.textPrimary} />
          </View>
        ) : null}
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  headingAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  headingActionText: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
  },
  well: {
    width: WELL,
    height: WELL,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeCard: {
    borderWidth: 1.5,
  },
  faded: {
    opacity: 0.4,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  presetWords: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  cardTitle: {
    fontFamily: fonts.displayHeavy,
    fontSize: 19,
    lineHeight: 24,
    color: colors.textPrimary,
  },
  description: {
    ...typeScale.callout,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
  },
  chipText: {
    ...typeScale.secondary,
    color: colors.textSecondaryBright,
  },
  chevron: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  programsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  programsArt: {
    width: 104,
    height: 104,
    borderRadius: radii.md,
    overflow: 'hidden',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  programsWords: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
});
