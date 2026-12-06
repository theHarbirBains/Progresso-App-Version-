import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { RiseIn } from '../design/RiseIn';
import { SectionHeader } from '../design/SectionHeader';
import { TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, spacing } from '../design/theme';
import { WORKOUT_PROGRAMS } from '../programs/programCatalog';
import { ProgramCard } from '../programs/ProgramParts';
import { programById, splitNameFor, variationById } from '../programs/programs';
import { PROGRAMS_OPEN } from '../programs/programsAvailability';
import { ProgramsEntryCard, StepLinkRow } from '../programs/ProgramsEntryCard';
import { recommendPrograms } from '../programs/recommendations';
import { useAppTheme } from '../theme/appThemeContext';
import { WorkoutSplitPresetPicker } from '../workouts/WorkoutSplitPresetPicker';
import { draftPreferences, type OnboardingDraft } from './onboardingDraft';
import { useOnboardingPrograms } from './onboardingPrograms';
import { onboardingStyles as styles } from './onboardingStyles';

/**
 * Onboarding's Choose your workout split (Harbir's brief, 2026-12-06: cleaner, the
 * recommendations first). The programs that fit their answers best lead, each opening its page;
 * then **Browse Program Library**, for something different -- the app's own Split Library,
 * pushed over onboarding (OnboardingNavigator), Back or a swipe coming back to this question as it
 * was; then, folded away while there are recommendations, **More ways to start** -- a ready-made
 * split, or one of their own -- and Skip for now. While programs are Coming Soon (PROGRAMS_OPEN)
 * nothing's recommended and the other ways show at once.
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
  /** Moves on with the answer already in (a program chosen on its page). */
  onDone: () => void;
}) {
  const { accent } = useAppTheme();
  const programs = useOnboardingPrograms();

  // What the programs are recommended from, and the best few.
  const preferences = useMemo(() => draftPreferences(draft), [draft]);
  const recommended = useMemo(
    () => (PROGRAMS_OPEN ? recommendPrograms(WORKOUT_PROGRAMS, preferences) : []),
    [preferences],
  );
  const chosen = draft.selectedProgram;
  const isChosen = (programId: string, variationId: string) =>
    chosen?.programId === programId && chosen.variationId === variationId;
  // A program chosen from the library (not one of the cards here), by the name its split will have.
  const chosenProgram = chosen ? programById(chosen.programId) : null;
  const chosenFromLibrary =
    chosen && chosenProgram && !recommended.some((r) => isChosen(r.program.id, r.variation.id))
      ? splitNameFor(chosenProgram, variationById(chosenProgram, chosen.variationId))
      : null;

  // What Use Program does on the program pages: remembers the choice (the split's made with the
  // account), and Continue after it comes back here and moves on.
  const latest = useRef({ onChange, onDone });
  latest.current = { onChange, onDone };
  useEffect(() => {
    programs.provide({
      mode: 'onboarding',
      chosen: chosen ?? null,
      preferences,
      use: async (selectedProgram) => {
        latest.current.onChange({
          selectedProgram,
          selectedSplitPresetId: null,
          wantsCustomSplit: false,
          skippedSplit: false,
        });
        return null;
      },
      finish: () => {
        programs.back();
        latest.current.onDone();
      },
    });
  }, [programs, chosen, preferences]);

  // The other ways to start fold away behind the recommendations -- open from the start when
  // there are none, or when one of them is the answer already.
  const [moreOpen, setMoreOpen] = useState(
    () => recommended.length === 0 || draft.selectedSplitPresetId != null || draft.wantsCustomSplit,
  );
  const showMore = moreOpen || recommended.length === 0;

  return (
    <>
      <Text style={styles.stepTitle}>Choose your workout split</Text>
      <Text style={styles.stepExplanation}>
        {recommended.length > 0
          ? 'Picked from your answers. You can change it any time.'
          : 'Start from a ready-made split, or build your own. You can change it any time.'}
      </Text>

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
                chosen={isChosen(recommendation.program.id, recommendation.variation.id)}
                onPress={() =>
                  programs.open({
                    programId: recommendation.program.id,
                    variationId: recommendation.variation.id,
                  })
                }
              />
            </RiseIn>
          ))}
        </View>
      ) : null}

      <RiseIn>
        <View style={local.ways}>
          <ProgramsEntryCard
            testID="onboarding-programs-open"
            chosen={chosenFromLibrary}
            last={recommended.length === 0}
            onPress={() => programs.open()}
          />
          {recommended.length > 0 ? (
            <StepLinkRow
              testID="onboarding-more-ways"
              icon="layers"
              title="More ways to start"
              line="A ready-made split, or build your own."
              onPress={() => setMoreOpen((open) => !open)}
              accessibilityState={{ expanded: showMore }}
              end={
                <Feather
                  name={showMore ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.textMuted}
                />
              }
            />
          ) : null}
        </View>
      </RiseIn>

      {/* select-only: no account exists yet to own a real split against, so picking a preset only
          records which one was chosen -- submitOnboardingDraft makes it once the account does.
          Build My Own Split just records the wish (wantsCustomSplit): its builder opens as soon as
          the account is made. */}
      {showMore ? (
        <RiseIn>
          <WorkoutSplitPresetPicker
            testID="onboarding-step-workout-split"
            theme={accent}
            materializeImmediately={false}
            presetsLabel="Ready-Made Splits"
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
        </RiseIn>
      ) : null}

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
  // The recommended programs.
  cards: {
    gap: spacing.sm,
  },
  // Browse Program Library and More ways to start, between hairlines.
  ways: {
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
  },
});
