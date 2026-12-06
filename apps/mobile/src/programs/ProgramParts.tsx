import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppCard } from '../design/AppCard';
import { Text } from '../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import { ExerciseMuscleThumb, thumbMuscleFor } from '../exercises/ExerciseMuscleThumb';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import {
  daysLabel,
  defaultVariation,
  exerciseInfo,
  levelsLabel,
  prescription,
  programLevels,
  restLabel,
  styleLabel,
} from './programs';
import { missingFor, needLabel, type HomeEquipment } from './homeEquipment';
import type { ProgramDay, ProgramVariation, WorkoutProgram } from './programTypes';

/**
 * A program in the library: its badge, name, its variation's focus, and one line of its days,
 * style and who it suits -- no body diagram (Harbir's call, 2026-12-04) -- on the variation given
 * (a frequency section's, a recommendation's), else its default. A recommendation's reasons show
 * as pills under it. The one chosen (onboarding) is ticked and edged in the accent, as an answer
 * chosen is.
 */
export function ProgramCard({
  program,
  variation,
  reasons,
  onPress,
  chosen = false,
  testID,
}: {
  program: WorkoutProgram;
  /** The variation it opens on; its days a week and focus are the card's. */
  variation?: ProgramVariation;
  /** Why it's recommended, a few words each. */
  reasons?: string[];
  onPress: () => void;
  /** The one chosen already (onboarding): ticked. */
  chosen?: boolean;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  const shown = variation ?? defaultVariation(program);
  const days = variation
    ? `${variation.daysPerWeek} ${variation.daysPerWeek === 1 ? 'day' : 'days'} a week`
    : `${daysLabel(program)} a week`;
  const levels = levelsLabel(variation ? variation.levels : programLevels(program));
  const focus = variation?.focus;
  // One line: its days, style and levels.
  const meta = [days, styleLabel(shown), levels].filter(Boolean).join(' · ');
  return (
    <AppCard
      testID={testID}
      onPress={onPress}
      style={chosen ? [styles.cardChosen, { borderColor: accent }] : undefined}
      accessibilityState={{ selected: chosen }}
      accessibilityLabel={`${program.name}${focus ? `, ${focus}` : ''}. ${meta}.${reasons && reasons.length > 0 ? ` ${reasons.join('. ')}.` : ''}${chosen ? ' Chosen.' : ''}`}
    >
      <View style={styles.cardRow}>
        <View style={styles.cardBody}>
          {program.badge ? <Badge label={program.badge} /> : null}
          <Text style={styles.cardName}>{program.name}</Text>
          {focus ? <Text style={[styles.cardFocus, { color: accent }]}>{focus}</Text> : null}
          <Text style={styles.cardMeta}>{meta}</Text>
        </View>
        {chosen ? (
          <Feather name="check-circle" size={20} color={accent} />
        ) : (
          <Feather name="chevron-right" size={18} color={colors.textMuted} />
        )}
      </View>
      {reasons && reasons.length > 0 ? (
        <View style={styles.reasons}>
          {reasons.map((reason) => (
            <View key={reason} style={programPartStyles.tag}>
              <Text style={programPartStyles.tagText}>{reason}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </AppCard>
  );
}

/** A small accent pill ("Popular"). */
export function Badge({ label }: { label: string }) {
  const accent = useAppTheme().accent.accent;
  return (
    <View style={[styles.badge, { backgroundColor: withAlpha(accent, 0.16) }]}>
      <Text style={[styles.badgeText, { color: accent }]}>{label}</Text>
    </View>
  );
}

/**
 * An exercise's picture in a list row, in a rounded square: Harbir's figure of its muscle group
 * (never a generated instructor -- his call, 2026-12-05).
 */
export function ExerciseThumb({ slug, size = 48 }: { slug: string; size?: number }) {
  const muscle = thumbMuscleFor(slug);
  return (
    <View style={[styles.thumb, { width: size, height: size }]}>
      {muscle ? <ExerciseMuscleThumb muscle={muscle} size={size} /> : null}
    </View>
  );
}

/**
 * A day's exercises, as planned, as rows on hairlines: each its picture, name, sets and reps (and
 * rest), what it's for, and -- in a home program -- "Needs a Bench" where it needs what they
 * haven't said they have; then its alternatives, named (Harbir's call, 2026-12-04: the program
 * shows what an exercise could be swapped for, never a Swap button). A row opens the exercise's
 * page, where each alternative opens too.
 */
export function ProgramExerciseList({
  day,
  onOpen,
  owned = null,
  gutter = 0,
  testID,
}: {
  day: ProgramDay;
  onOpen: (exerciseIndex: number) => void;
  /** What they have at home, in a home program; null elsewhere, or when they haven't said. */
  owned?: readonly HomeEquipment[] | null;
  /** The page's side margin: the rows, their hairlines and their pressed light run out to the
   * screen's edges over it, their content staying in it (Meet Day's rows). */
  gutter?: number;
  testID?: string;
}) {
  const { accent } = useAppTheme();
  return (
    <View testID={testID}>
      {day.exercises.map((exercise, i) => {
        const name = exerciseInfo(exercise.slug)?.name ?? exercise.slug;
        const rest = exercise.restSeconds ? ` · ${restLabel(exercise.restSeconds)}` : '';
        const sets = `${prescription(exercise)}${rest}`;
        const missing = owned && owned.length > 0 ? missingFor(exercise, owned) : [];
        const needs =
          missing.length > 0
            ? `Needs ${missing.map((need) => needLabel(need)).join(' and ')}`
            : null;
        const alternatives = (exercise.alternatives ?? []).map(
          (slug) => exerciseInfo(slug)?.name ?? slug,
        );
        return (
          <Pressable
            key={`${exercise.slug}-${i}`}
            testID={testID ? `${testID}-${i}` : undefined}
            onPress={() => onOpen(i)}
            // Pressed, the row lights the moment the finger lands, as every list row does.
            style={({ pressed }) => [
              styles.exerciseRow,
              { marginHorizontal: -gutter, paddingHorizontal: gutter },
              i > 0 && styles.exerciseDivider,
              pressed && styles.exercisePressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={[
              name,
              sets,
              exercise.note,
              needs,
              alternatives.length > 0 ? `Alternatives: ${alternatives.join(', ')}` : null,
            ]
              .filter(Boolean)
              .join('. ')}
            accessibilityHint="Opens the exercise"
          >
            <ExerciseThumb slug={exercise.slug} />
            <View style={styles.exerciseWords}>
              <Text style={styles.exerciseName}>{name}</Text>
              <Text style={styles.exerciseSets}>{sets}</Text>
              {exercise.note || needs ? (
                <Text style={styles.exerciseNote}>
                  {exercise.note}
                  {exercise.note && needs ? ' · ' : ''}
                  {needs ? <Text style={{ color: accent.accent }}>{needs}</Text> : null}
                </Text>
              ) : null}
              {alternatives.length > 0 ? (
                <Text style={styles.alternatives}>
                  <Text style={styles.alternativesLabel}>Alternatives: </Text>
                  {alternatives.join(', ')}
                </Text>
              ) : null}
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** A quiet note in its own widget, led by an `info` glyph. */
export function InfoNote({ text, testID }: { text: string; testID?: string }) {
  const accent = useAppTheme().accent.accent;
  return (
    <AppCard testID={testID}>
      <View style={styles.noteRow}>
        <Feather name="info" size={18} color={accent} />
        <Text style={styles.noteText}>{text}</Text>
      </View>
    </AppCard>
  );
}

/** A line with a tick in the accent ("Why choose this split?"). */
export function CheckLine({ text }: { text: string }) {
  const accent = useAppTheme().accent.accent;
  return (
    <View style={styles.checkLine}>
      <Feather name="check" size={16} color={accent} style={styles.checkIcon} />
      <Text style={styles.checkText}>{text}</Text>
    </View>
  );
}

export const programPartStyles = StyleSheet.create({
  /** A pill outlined in the accent's tint ("Hypertrophy"). */
  tag: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.glassBorderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  tagText: {
    ...typeScale.caption,
    color: colors.textSecondaryBright,
  },
});

const styles = StyleSheet.create({
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardName: {
    ...typeScale.headline,
    fontFamily: fonts.displayHeavy,
    color: colors.textPrimary,
  },
  cardFocus: {
    ...typeScale.label,
  },
  cardMeta: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  // Chosen: the accent's edge, as an answer chosen has.
  cardChosen: {
    borderWidth: 1,
  },
  reasons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    marginBottom: 2,
  },
  badgeText: {
    ...typeScale.caption,
  },
  thumb: {
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  // An exercise of a day: its picture, then its words, on a hairline.
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  exerciseDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  exercisePressed: {
    backgroundColor: colors.surfaceRaised,
  },
  exerciseWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  exerciseName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  exerciseSets: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  exerciseNote: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  alternatives: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: 2,
  },
  alternativesLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  noteText: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
    flex: 1,
  },
  checkLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkIcon: {
    marginTop: 2,
  },
  checkText: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
    flex: 1,
  },
});
