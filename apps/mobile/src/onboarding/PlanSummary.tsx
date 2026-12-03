import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { CascadeIn } from '../design/CascadeIn';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { includesNutrition, membershipOption } from '../membership/membershipTiers';
import {
  equipmentLabel,
  PRIORITY_LABELS,
  programById,
  splitNameFor,
  TRAINING_EXCLUSION_LABELS,
  variationById,
} from '../programs/programs';
import { WORKOUT_SPLIT_PRESETS } from '../workouts/workoutSplitPresets';
import type { OnboardingDraft, OnboardingStep } from './onboardingDraft';
import {
  AVERAGE_WORKOUT_LENGTH_OPTIONS,
  FITNESS_GOAL_OPTIONS,
  TRAINING_COMFORT_OPTIONS,
  WORKOUT_FREQUENCY_OPTIONS,
} from './onboardingOptions';

interface Item {
  step: OnboardingStep;
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value: string;
  /** Across the whole row. */
  wide?: boolean;
}

/** What each answer reads as here; nothing for one not given. */
function itemsFor(draft: OnboardingDraft): Item[] {
  const items: Item[] = [];
  // In the order picked.
  const goals = draft.fitnessGoals
    .map((goal) => FITNESS_GOAL_OPTIONS.find((option) => option.value === goal))
    .filter((option) => option !== undefined);
  if (goals.length > 0) {
    items.push({
      step: 'fitnessGoal',
      icon: 'target',
      label: goals.length === 1 ? 'Goal' : 'Goals',
      value: goals.map((goal) => goal.label).join(', '),
      wide: true,
    });
  }
  const frequency = WORKOUT_FREQUENCY_OPTIONS.find(
    (option) => option.value === draft.workoutFrequencyDays,
  );
  if (frequency) {
    items.push({
      step: 'workoutFrequency',
      icon: 'calendar',
      label: 'Training',
      value: `${frequency.label} a week`,
    });
  }
  const length = AVERAGE_WORKOUT_LENGTH_OPTIONS.find(
    (option) => option.value === draft.averageWorkoutLength,
  );
  if (length) {
    items.push({
      step: 'averageWorkoutLength',
      icon: 'clock',
      label: 'Workouts',
      value: length.label,
    });
  }
  const comfort = TRAINING_COMFORT_OPTIONS.find((option) => option.value === draft.trainingComfort);
  if (comfort) {
    items.push({
      step: 'trainingComfort',
      icon: 'bar-chart-2',
      label: 'Experience',
      value: comfort.label,
      wide: true,
    });
  }
  if (draft.trainingPriorities.length > 0) {
    items.push({
      step: 'trainingPriorities',
      icon: 'crosshair',
      label: draft.trainingPriorities.length === 1 ? 'Priority' : 'Priorities',
      value: draft.trainingPriorities.map((area) => PRIORITY_LABELS[area]).join(', '),
      wide: true,
    });
  }
  if (draft.equipmentAccess) {
    items.push({
      step: 'equipmentAccess',
      icon: 'map-pin',
      label: 'Where You Train',
      value: equipmentLabel(draft.equipmentAccess),
    });
  }
  if (draft.trainingExclusions) {
    items.push({
      step: 'trainingExclusions',
      icon: 'slash',
      label: 'Left Out',
      value:
        draft.trainingExclusions.length > 0
          ? draft.trainingExclusions.map((area) => TRAINING_EXCLUSION_LABELS[area]).join(', ')
          : 'Nothing',
    });
  }
  const preset = WORKOUT_SPLIT_PRESETS.find((p) => p.id === draft.selectedSplitPresetId);
  const program = draft.selectedProgram ? programById(draft.selectedProgram.programId) : null;
  items.push({
    step: 'workoutSplit',
    icon: program ? 'award' : 'grid',
    label: program ? 'Program' : 'Split',
    value:
      program && draft.selectedProgram
        ? splitNameFor(program, variationById(program, draft.selectedProgram.variationId))
        : preset
          ? preset.name
          : draft.wantsCustomSplit
            ? 'Your own'
            : 'Choose later',
  });
  if (draft.membershipTier) {
    items.push({
      step: 'membership',
      icon: membershipOption(draft.membershipTier).icon,
      label: 'Membership',
      value: membershipOption(draft.membershipTier).name,
    });
  }
  if (draft.membershipTier && includesNutrition(draft.membershipTier)) {
    const targets = draft.nutritionTargets;
    items.push({
      step: 'nutritionTargets',
      icon: 'zap',
      label: 'Daily Targets',
      value: targets
        ? [
            targets.calories != null ? `${targets.calories.toLocaleString('en-US')} cal` : null,
            targets.proteinG != null ? `${targets.proteinG} g protein` : null,
            targets.carbsG != null ? `${targets.carbsG} g carbs` : null,
            targets.fatG != null ? `${targets.fatG} g fat` : null,
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Set them later',
      wide: true,
    });
  }
  return items;
}

/** How long the plan takes to build as it opens: its rows cascade in (CascadeIn) within this. */
export const PLAN_BUILT_MS = 750;

interface Props {
  testID: string;
  draft: OnboardingDraft;
  /** Back to an answer's own step, to change it. */
  onEdit: (step: OnboardingStep) => void;
}

/**
 * Your plan is ready (Meet Day, section 9): what they chose, before the account is made -- each
 * answer a row on a hairline (its plain glyph, what it is in `footnote`, the answer, a chevron),
 * reaching the screen's edges. A tap goes back to that question to change it, and on from there
 * comes straight back here. Plan builds (Harbir's pick): the rows cascade in one after another as
 * it opens, top to bottom (CascadeIn); under Reduce Motion they're simply there.
 */
export function PlanSummary({ testID, draft, onEdit }: Props) {
  return (
    <View testID={testID}>
      {itemsFor(draft).map((item, index) => (
        <CascadeIn key={item.step} index={index}>
          <Pressable
            testID={`${testID}-${item.step}`}
            onPress={() => onEdit(item.step)}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}: ${item.value}. Change`}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.divider,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.glyph}>
              <Feather name={item.icon} size={20} color={colors.textSecondary} />
            </View>
            <View style={styles.text}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.value}>{item.value}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
        </CascadeIn>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // To the screen's edges from onboarding's 16pt gutter, the gutter inside.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  glyph: {
    width: 28,
    alignItems: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  value: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
});
