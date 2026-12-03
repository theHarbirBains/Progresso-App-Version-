import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { RiseIn } from '../design/RiseIn';
import { SectionHeader } from '../design/SectionHeader';
import { TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { spacing } from '../design/theme';
import { OnboardingPrograms } from '../programs/OnboardingPrograms';
import { WORKOUT_PROGRAMS } from '../programs/programCatalog';
import type { ProgramChoice } from '../programs/programHost';
import { ProgramCard } from '../programs/ProgramParts';
import { programById, splitNameFor, variationById } from '../programs/programs';
import { PROGRAMS_OPEN } from '../programs/programsAvailability';
import { ProgramsEntryCard } from '../programs/ProgramsEntryCard';
import { recommendPrograms } from '../programs/recommendations';
import { useAppTheme } from '../theme/appThemeContext';
import { WorkoutSplitPresetPicker } from '../workouts/WorkoutSplitPresetPicker';
import { draftPreferences, type OnboardingDraft } from './onboardingDraft';
import { onboardingStyles as styles } from './onboardingStyles';

/**
 * Onboarding's Choose your workout split: the programs that fit their answers best (none while
 * programs are Coming Soon -- PROGRAMS_OPEN), Workout Programs in a sheet, a ready-made split, one
 * of their own, or none for now.
 */
export function WorkoutSplitStep({
  draft,
  onChange,
  onAnswer,
  onDone,
}: {
  draft: OnboardingDraft;
  /** An answer changed, staying on the step. */
  onChange: (patch: Partial<OnboardingDraft>) => void;
  /** An answer that moves on. */
  onAnswer: (patch: Partial<OnboardingDraft>) => void;
  /** Moves on with the answer already in (a program chosen in the sheet). */
  onDone: () => void;
}) {
  const { accent } = useAppTheme();
  const [programsOpen, setProgramsOpen] = useState(false);
  // The program the sheet opens on: a recommendation tapped (null opens on the programs).
  const [programsInitial, setProgramsInitial] = useState<ProgramChoice | null>(null);

  // The workout program chosen, by the name its split will have.
  const chosenProgram = draft.selectedProgram ? programById(draft.selectedProgram.programId) : null;
  const chosenProgramName =
    chosenProgram && draft.selectedProgram
      ? splitNameFor(chosenProgram, variationById(chosenProgram, draft.selectedProgram.variationId))
      : null;
  // What the programs are recommended from, and the best few.
  const preferences = draftPreferences(draft);
  const recommended = PROGRAMS_OPEN ? recommendPrograms(WORKOUT_PROGRAMS, preferences) : [];

  return (
    <>
      <Text style={styles.stepTitle}>Choose your workout split</Text>
      <Text style={styles.stepExplanation}>
        Start from a workout program or a ready-made split, or build your own. Start Workout opens
        on its next day each time.
      </Text>
      {/* The programs that fit their answers best, each opening its page in the sheet. */}
      {recommended.length > 0 ? (
        <View testID="onboarding-recommended" style={local.cards}>
          <SectionHeader label="Recommended for You" />
          {recommended.map((recommendation) => (
            <RiseIn key={recommendation.program.id}>
              <ProgramCard
                testID={`onboarding-recommended-${recommendation.program.id}`}
                program={recommendation.program}
                variation={recommendation.variation}
                reasons={recommendation.reasons}
                chosen={
                  draft.selectedProgram?.programId === recommendation.program.id &&
                  draft.selectedProgram.variationId === recommendation.variation.id
                }
                onPress={() => {
                  setProgramsInitial({
                    programId: recommendation.program.id,
                    variationId: recommendation.variation.id,
                  });
                  setProgramsOpen(true);
                }}
              />
            </RiseIn>
          ))}
        </View>
      ) : null}
      {/* Workout Programs: the app's own program pages, in a sheet. */}
      <RiseIn>
        <View style={local.programsEntry}>
          <ProgramsEntryCard
            testID="onboarding-programs-open"
            chosen={chosenProgramName}
            onPress={() => {
              setProgramsInitial(null);
              setProgramsOpen(true);
            }}
          />
        </View>
      </RiseIn>
      <OnboardingPrograms
        visible={programsOpen}
        chosen={draft.selectedProgram}
        preferences={preferences}
        initial={programsInitial}
        onChoose={(selectedProgram) =>
          onChange({
            selectedProgram,
            selectedSplitPresetId: null,
            wantsCustomSplit: false,
            skippedSplit: false,
          })
        }
        onClose={() => setProgramsOpen(false)}
        onFinish={() => {
          setProgramsOpen(false);
          onDone();
        }}
      />
      {/* select-only: no account exists yet to own a real split
          against, so picking a preset only records which one was
          chosen -- see submitOnboardingDraft, which materializes it
          for real once the account does exist. "Create Custom Split"
          can't actually build one here for the same reason, so it
          just records the intent (wantsCustomSplit) and moves on;
          with no active split set afterward, NewWorkoutScreen's
          existing "no active split" gate gets them to a real, working
          custom-split builder the first time they go to start a
          workout. */}
      <WorkoutSplitPresetPicker
        testID="onboarding-step-workout-split"
        theme={accent}
        materializeImmediately={false}
        presetsLabel="Start From a Preset"
        selectedPresetId={draft.selectedSplitPresetId}
        createOwnSelected={draft.wantsCustomSplit}
        onPresetActivated={(presetId) =>
          onAnswer({
            selectedSplitPresetId: presetId,
            selectedProgram: null,
            wantsCustomSplit: false,
            skippedSplit: false,
          })
        }
        onCreateOwn={() =>
          onAnswer({
            selectedSplitPresetId: null,
            selectedProgram: null,
            wantsCustomSplit: true,
            skippedSplit: false,
          })
        }
        createOwnHelperText="Name your own days and choose every exercise. It opens as soon as your account is made."
      />
      {/* No split for now: Start Workout asks for one the first time it's needed. */}
      <View style={styles.footer}>
        <TextButton
          testID="onboarding-skip-workout-split"
          label="Skip for now"
          onPress={() =>
            onAnswer({
              selectedSplitPresetId: null,
              selectedProgram: null,
              wantsCustomSplit: false,
              skippedSplit: true,
            })
          }
        />
      </View>
    </>
  );
}

const local = StyleSheet.create({
  // The recommended programs, while programs are open.
  cards: {
    gap: spacing.sm,
  },
  programsEntry: {
    marginBottom: spacing.lg,
  },
});
