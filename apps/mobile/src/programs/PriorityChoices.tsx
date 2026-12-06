import { spacing } from '../design/theme';
import { OnboardingAnswers } from '../onboarding/OnboardingAnswers';
import { HeatmapGroupsFigure } from '../progress/HeatmapGroupsFigure';
import { useAppTheme } from '../theme/appThemeContext';
import { EXERCISE_MUSCLE_GROUP_OF, type SplitMuscleGroup } from '../workouts/splitMuscleGroups';
import {
  PRIORITY_CHOICES,
  PRIORITY_GROUPS,
  PRIORITY_LABELS,
  PRIORITY_SIDE,
  priorityFull,
  togglePriority,
  TRAINING_EXCLUSIONS,
} from './programs';
import { HomeEquipmentArt } from './HomeEquipmentArt';
import { HOME_EQUIPMENT_OPTIONS, toggleHomeEquipment, type HomeEquipment } from './homeEquipment';
import type { PriorityArea, TrainingExclusion } from './programTypes';

/** The two muscle questions in their own words, wherever they're asked (Find My Split, Settings). */
export const PRIORITIES_TEXT = {
  title: 'Any muscle groups you want to prioritize?',
  line: 'Pick up to 3, or none. Splits that put them first are suggested first.',
} as const;
export const EXCLUSIONS_TEXT = {
  title: 'Any muscle groups you don’t care about?',
  line: 'Splits that put them first are never suggested. One you prioritize can’t be picked here.',
} as const;

/** How tall an area's figure is at a row's left: tall enough to make out its muscles. */
const AREA_FIGURE_HEIGHT = 52;

/**
 * An area's muscles lit in the accent on the heat-map figure (the Muscles tab's -- Harbir's call,
 * 2026-12-06), from the side that shows it best, at a row's left.
 */
function AreaFigure({
  groups,
  side,
}: {
  groups: readonly SplitMuscleGroup[];
  side: 'front' | 'back';
}) {
  const accent = useAppTheme().accent.accent;
  return (
    <HeatmapGroupsFigure
      groups={groups.map((group) => EXERCISE_MUSCLE_GROUP_OF[group])}
      side={side}
      height={AREA_FIGURE_HEIGHT}
      color={accent}
    />
  );
}

/**
 * What to prioritize in the gym, as rows -- each its area on the heat-map figure -- up to three of
 * the six in the order tapped, Balanced Training (the whole figure) on its own, or none. An area
 * left out (`exclusions`) can't be picked.
 */
export function PriorityTiles({
  value,
  onChange,
  exclusions = [],
  testID,
  tilePrefix,
  edge = spacing.lg,
}: {
  value: PriorityArea[];
  onChange: (next: PriorityArea[]) => void;
  exclusions?: readonly TrainingExclusion[];
  testID: string;
  tilePrefix: string;
  /** How far the screen's edge is beyond the content (AnswerRow's `edge`). */
  edge?: number;
}) {
  return (
    <OnboardingAnswers<PriorityArea>
      testID={testID}
      answerPrefix={tilePrefix}
      edge={edge}
      options={PRIORITY_CHOICES.map((area) => ({
        value: area,
        label: PRIORITY_LABELS[area],
        art: <AreaFigure groups={PRIORITY_GROUPS[area]} side={PRIORITY_SIDE[area]} />,
      }))}
      isSelected={(area) => value.includes(area)}
      isDisabled={(area) =>
        priorityFull(value, area) || (exclusions as readonly string[]).includes(area)
      }
      onPress={(area) => onChange(togglePriority(value, area))}
    />
  );
}

/** A muscle group someone doesn't care about, or Train Everything. */
export type ExclusionChoice = TrainingExclusion | 'none';

/**
 * The muscle groups someone doesn't care about, as rows -- each named plainly, on the figure --
 * and Train Everything, which is its own answer. An area they prioritize can't be left out.
 * `value` null is unanswered.
 */
export function ExclusionTiles({
  value,
  onChange,
  priorities = [],
  testID,
  tilePrefix,
  edge = spacing.lg,
}: {
  value: TrainingExclusion[] | null;
  onChange: (next: TrainingExclusion[] | null, tapped: ExclusionChoice) => void;
  priorities?: readonly PriorityArea[];
  testID: string;
  tilePrefix: string;
  /** How far the screen's edge is beyond the content (AnswerRow's `edge`). */
  edge?: number;
}) {
  return (
    <OnboardingAnswers<ExclusionChoice>
      testID={testID}
      answerPrefix={tilePrefix}
      edge={edge}
      options={[
        ...TRAINING_EXCLUSIONS.map((area) => ({
          value: area,
          label: PRIORITY_LABELS[area],
          art: <AreaFigure groups={PRIORITY_GROUPS[area]} side={PRIORITY_SIDE[area]} />,
        })),
        { value: 'none' as const, label: 'Train Everything', icon: 'check-circle' as const },
      ]}
      isSelected={(choice) =>
        choice === 'none' ? value !== null && value.length === 0 : (value ?? []).includes(choice)
      }
      isDisabled={(choice) =>
        choice !== 'none' && (priorities as readonly string[]).includes(choice)
      }
      onPress={(choice) => {
        if (choice === 'none') {
          onChange([], choice);
          return;
        }
        const current = value ?? [];
        const next = current.includes(choice)
          ? current.filter((area) => area !== choice)
          : [...current, choice];
        // The last one taken off is no answer yet, never Train Everything.
        onChange(next.length > 0 ? next : null, choice);
      }}
    />
  );
}

/**
 * What someone has at home, as rows -- each its picture (HomeEquipmentArt: Harbir's, once he sends
 * them; its glyph in the same square until then) -- as many as they have, or No Equipment on its
 * own (it replaces the rest, and any other replaces it).
 */
export function HomeEquipmentTiles({
  value,
  onChange,
  testID,
  tilePrefix,
  edge = spacing.lg,
}: {
  value: readonly HomeEquipment[];
  onChange: (next: HomeEquipment[]) => void;
  testID: string;
  tilePrefix: string;
  /** How far the screen's edge is beyond the content (AnswerRow's `edge`). */
  edge?: number;
}) {
  return (
    <OnboardingAnswers<HomeEquipment>
      testID={testID}
      answerPrefix={tilePrefix}
      edge={edge}
      options={HOME_EQUIPMENT_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
        art: <HomeEquipmentArt item={option.value} />,
      }))}
      isSelected={(item) => value.includes(item)}
      onPress={(item) => onChange(toggleHomeEquipment(value, item))}
    />
  );
}
