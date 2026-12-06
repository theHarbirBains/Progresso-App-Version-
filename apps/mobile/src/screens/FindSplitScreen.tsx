import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { SwipeBack } from '../design/SwipeBack';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { FitnessGoal, ProfileResponse, TrainingComfort } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { AnswerRow } from '../onboarding/AnswerRow';
import { questionText } from '../onboarding/catchUpQuestions';
import { GoalSelector } from '../onboarding/GoalSelector';
import { OnboardingAnswers } from '../onboarding/OnboardingAnswers';
import {
  isOfferedGoal,
  MAX_FITNESS_GOALS,
  WORKOUT_FREQUENCY_OPTIONS,
} from '../onboarding/onboardingOptions';
import { OnboardingProgress } from '../onboarding/OnboardingProgress';
import { onboardingStyles } from '../onboarding/onboardingStyles';
import { TrainingComfortSelector } from '../onboarding/TrainingComfortSelector';
import { useProfile } from '../profile/ProfileProvider';
import type { HomeEquipment } from '../programs/homeEquipment';
import {
  EXCLUSIONS_TEXT,
  ExclusionTiles,
  PRIORITIES_TEXT,
  PriorityTiles,
} from '../programs/PriorityChoices';
import { useProgramHost } from '../programs/programHost';
import { preferencesFrom } from '../programs/programPreferences';
import {
  exerciseInfo,
  prescription,
  PRIORITY_CHOICES,
  REST_BETWEEN_SETS,
  TRAINING_PLACE_OPTIONS,
  trainingPlaceShown,
  weekText,
} from '../programs/programs';
import type { PriorityArea, TrainingExclusion, TrainingPlace } from '../programs/programTypes';
import { findSplits, type SplitSuggestion } from '../programs/splitFinder';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SPLIT_MUSCLE_GROUP_LABELS } from '../workouts/splitMuscleGroups';
import { materializeWorkoutSplitPreset } from '../workouts/workoutSplitQueries';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'FindSplit'>;

/**
 * The questions, in Harbir's order (2026-12-04): what decides most of a recommendation -- and,
 * after the goals, the muscle groups to prioritize and the ones they don't care about (his ask:
 * Chest, Back, Shoulders, Arms, Quads, Glutes & Hamstrings).
 */
const QUESTIONS = [
  'workoutFrequency',
  'fitnessGoals',
  'trainingPriorities',
  'trainingExclusions',
  'trainingComfort',
  'equipmentAccess',
] as const;
type Question = (typeof QUESTIONS)[number];

/** Each question in onboarding's own words, where they hold here too. */
const TEXT: Record<Question, { title: string; line: string }> = {
  workoutFrequency: questionText('workoutFrequency', false),
  fitnessGoals: {
    title: 'What are your fitness goals?',
    line: `Pick up to ${MAX_FITNESS_GOALS} -- they shape what Progresso suggests.`,
  },
  trainingPriorities: PRIORITIES_TEXT,
  trainingExclusions: EXCLUSIONS_TEXT,
  trainingComfort: {
    title: questionText('trainingComfort', false).title,
    line: 'Choose what fits best. It helps pick a split at your level.',
  },
  equipmentAccess: {
    title: 'Where do you train?',
    line: 'So the split we suggest fits what you have.',
  },
};

interface Answers {
  workoutFrequencyDays: number | null;
  fitnessGoals: FitnessGoal[];
  /** Up to three of the six areas, or none. */
  trainingPriorities: PriorityArea[];
  /** The areas they don't care about; [] is Train Everything, null not answered. */
  trainingExclusions: TrainingExclusion[] | null;
  trainingComfort: TrainingComfort | null;
  equipmentAccess: TrainingPlace | null;
}

/** Their answers as saved, where onboarding (or Settings) has them. */
function savedAnswers(profile: ProfileResponse | null): Answers {
  return {
    workoutFrequencyDays: profile?.workoutFrequencyDays ?? null,
    fitnessGoals: (profile?.fitnessGoals ?? []).filter(isOfferedGoal),
    // Only what's asked about -- the six areas and Balanced Training: Core, saved before, isn't one.
    trainingPriorities: (profile?.trainingPriorities ?? []).filter((area) =>
      PRIORITY_CHOICES.includes(area),
    ),
    trainingExclusions: profile?.trainingExclusions ?? null,
    trainingComfort: profile?.trainingComfort ?? null,
    equipmentAccess: profile?.equipmentAccess ?? null,
  };
}

/** How long a tapped answer shows as chosen before the next question -- onboarding's pause. */
const CHOSEN_PAUSE_MS = 250;

function answered(question: Question, answers: Answers): boolean {
  if (question === 'workoutFrequency') return answers.workoutFrequencyDays !== null;
  if (question === 'fitnessGoals') return answers.fitnessGoals.length > 0;
  // None to prioritize is an answer.
  if (question === 'trainingPriorities') return true;
  if (question === 'trainingExclusions') return answers.trainingExclusions !== null;
  if (question === 'trainingComfort') return answers.trainingComfort !== null;
  return answers.equipmentAccess !== null;
}

/** An exercise's name, from the built-in catalogue. */
function exerciseName(slug: string): string {
  return exerciseInfo(slug)?.name ?? slug;
}

/**
 * The split suggested, plainly (Harbir's call, 2026-12-04 -- no figures, nothing else): its name
 * and how its week runs, then each day with its exercises -- each its sets and reps and its
 * alternatives. A ready-made split has no exercises written, so its days show what they train.
 */
function SuggestedSplit({ suggestion, accent }: { suggestion: SplitSuggestion; accent: string }) {
  const program = suggestion.kind === 'program' ? suggestion.recommendation : null;
  // A program's focus is part of what it is ("Upper / Lower (Chest & Quad Priority)").
  const name = program
    ? program.variation.focus
      ? `${program.program.name} (${program.variation.focus})`
      : program.program.name
    : suggestion.kind === 'preset'
      ? suggestion.preset.name
      : '';
  const week = program
    ? (weekText(program.variation) ?? `${program.variation.daysPerWeek} days a week`)
    : 'Add your own exercises to each day once it’s yours.';
  return (
    <>
      <View style={local.head}>
        <Text style={[local.overline, { color: accent }]}>Your Split</Text>
        <Text testID="find-split-name" accessibilityRole="header" style={local.name}>
          {name}
        </Text>
        <Text testID="find-split-week" style={local.week}>
          {week}
        </Text>
        {program ? (
          <Text testID="find-split-rest" style={local.rest}>
            {REST_BETWEEN_SETS}
          </Text>
        ) : null}
      </View>
      {program
        ? program.variation.days.map((day, d) => (
            <Part
              key={`${day.name}-${d}`}
              title={day.name}
              first={d === 0}
              testID={`find-split-day-${d}`}
            >
              {day.exercises.map((exercise, i) => {
                const alternatives = (exercise.alternatives ?? []).map(exerciseName);
                const sets = prescription(exercise);
                return (
                  <View
                    key={`${exercise.slug}-${i}`}
                    testID={`find-split-day-${d}-exercise-${i}`}
                    style={[local.exercise, i > 0 && local.divided]}
                    accessible
                    accessibilityLabel={[
                      exerciseName(exercise.slug),
                      sets,
                      alternatives.length > 0 ? `Alternatives: ${alternatives.join(', ')}` : null,
                    ]
                      .filter(Boolean)
                      .join('. ')}
                  >
                    <Text style={local.exerciseName}>{exerciseName(exercise.slug)}</Text>
                    <Text style={local.sets}>{sets}</Text>
                    {alternatives.length > 0 ? (
                      <Text style={local.alternatives}>
                        <Text style={local.alternativesLabel}>Alternatives: </Text>
                        {alternatives.join(', ')}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </Part>
          ))
        : suggestion.kind === 'preset'
          ? suggestion.preset.days.map((day, d) => (
              <Part
                key={`${day.name}-${d}`}
                title={day.name}
                first={d === 0}
                testID={`find-split-day-${d}`}
              >
                <Text style={local.sets}>
                  {day.muscleGroups.map((group) => SPLIT_MUSCLE_GROUP_LABELS[group]).join(' · ')}
                </Text>
              </Part>
            ))
          : null}
    </>
  );
}

/**
 * Find My Split (Harbir's call, 2026-12-04): four of onboarding's questions -- days a week, goals,
 * how confident they are, where they train -- each starting on their saved answer, then the split
 * to use: a written program that fits, else the ready-made split for their days
 * (programs/splitFinder.ts), shown plainly with Use This Split. The answers are saved to their
 * Workout Preferences, as onboarding's are. Using a program makes it their split and active, as
 * the program's own Use Program does (Program Added follows); a ready-made split is made theirs
 * and active, and opens.
 */
export function FindSplitScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme } = useProgressTheme();
  const { profile, updateProfile } = useProfile();

  const [answers, setAnswers] = useState<Answers>(() => savedAnswers(profile));
  // Each question starts on their saved answer -- the profile's once it's in, if nothing's been
  // answered here yet.
  const seeded = useRef(profile !== null);
  const touched = useRef(false);
  useEffect(() => {
    if (seeded.current || !profile) return;
    seeded.current = true;
    if (!touched.current) setAnswers(savedAnswers(profile));
  }, [profile]);
  // 0-3 the questions; QUESTIONS.length the results.
  const [index, setIndex] = useState(0);
  const indexNow = useRef(0);
  indexNow.current = index;
  const pendingAdvance = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    },
    [],
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [useError, setUseError] = useState<string | null>(null);
  const [using, setUsing] = useState(false);
  const host = useProgramHost();

  const onResults = index >= QUESTIONS.length;
  const question = QUESTIONS[Math.min(index, QUESTIONS.length - 1)]!;

  const suggestions = useMemo(
    () =>
      onResults
        ? findSplits(
            preferencesFrom({
              workoutFrequencyDays: answers.workoutFrequencyDays,
              trainingComfort: answers.trainingComfort,
              trainingExperience: profile?.trainingExperience ?? null,
              fitnessGoals: answers.fitnessGoals,
              averageWorkoutLength: profile?.averageWorkoutLength ?? null,
              trainingPriorities: answers.trainingPriorities,
              equipmentAccess: answers.equipmentAccess,
              trainingExclusions: answers.trainingExclusions ?? [],
              homeEquipment: (profile?.homeEquipment ?? []) as HomeEquipment[],
              gender: profile?.gender ?? null,
            }),
          )
        : [],
    [onResults, answers, profile],
  );

  async function save(final: Answers) {
    setSaveError(null);
    try {
      await updateProfile({
        workoutFrequencyDays: final.workoutFrequencyDays ?? undefined,
        fitnessGoals: final.fitnessGoals,
        trainingPriorities: final.trainingPriorities,
        trainingExclusions: final.trainingExclusions ?? [],
        trainingComfort: final.trainingComfort ?? undefined,
        equipmentAccess: final.equipmentAccess ?? undefined,
      });
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Your answers couldn’t be saved to your preferences.',
      );
    }
  }

  function moveOn(final: Answers) {
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    pendingAdvance.current = null;
    const next = indexNow.current + 1;
    setIndex(next);
    // The results show at once, worked out from the answers; saving them goes on meanwhile.
    if (next === QUESTIONS.length) void save(final);
  }

  /** A one-answer question moves on by itself a moment after the tap, as onboarding does. */
  function answerAndMoveOn(patch: Partial<Answers>) {
    touched.current = true;
    const next = { ...answers, ...patch };
    setAnswers(next);
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    const from = index;
    pendingAdvance.current = setTimeout(() => {
      pendingAdvance.current = null;
      // Gone back meanwhile: stay back.
      if (indexNow.current === from) moveOn(next);
    }, CHOSEN_PAUSE_MS);
  }

  function back() {
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    pendingAdvance.current = null;
    if (index === 0 || onResults) navigation.goBack();
    else setIndex(index - 1);
  }

  /** Use This Split: made theirs and their active split, then on to it. */
  async function applySuggestion(suggestion: SplitSuggestion) {
    if (!userId || using) return;
    setUseError(null);
    setUsing(true);
    try {
      if (suggestion.kind === 'program') {
        const { program, variation } = suggestion.recommendation;
        const splitId = await host.use({ programId: program.id, variationId: variation.id });
        navigation.replace('ProgramAdded', {
          programId: program.id,
          variationId: variation.id,
          splitId,
        });
      } else {
        const made = await materializeWorkoutSplitPreset(userId, suggestion.preset);
        await updateProfile({ activeWorkoutSplitId: made.id });
        navigation.replace('WorkoutSplitView', { splitId: made.id });
      }
    } catch (err) {
      setUseError(err instanceof Error ? err.message : 'That split couldn’t be made.');
      setUsing(false);
    }
  }

  const header = <AppHeader title="Find My Split" onBack={back} />;

  if (onResults) {
    const top = suggestions[0] ?? null;
    return (
      <Screen testID="find-split-results" contentContainerStyle={local.content} header={header}>
        {top ? (
          <SuggestedSplit suggestion={top} accent={theme.accent} />
        ) : (
          <Text testID="find-split-none" style={local.none}>
            Nothing to suggest yet. Answer again, or browse every split.
          </Text>
        )}

        {useError ? (
          <Text testID="find-split-use-error" style={local.error}>
            {useError}
          </Text>
        ) : null}
        {saveError ? (
          <View style={local.saveError}>
            <Text testID="find-split-save-error" style={local.error}>
              {saveError}
            </Text>
            <TextButton
              testID="find-split-save-retry"
              label="Try Again"
              onPress={() => void save(answers)}
            />
          </View>
        ) : null}

        <View style={local.footer}>
          {top ? (
            <PrimaryButton
              testID="find-split-use"
              label="Use This Split"
              loading={using}
              onPress={() => void applySuggestion(top)}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          ) : null}
          <TextButton testID="find-split-again" label="Answer Again" onPress={() => setIndex(0)} />
        </View>
      </Screen>
    );
  }

  const text = TEXT[question];
  return (
    // From the second question on, a swipe right goes back a question, as Back does.
    <SwipeBack onBack={index > 0 ? back : null} testID="find-split-swipe">
      <Screen
        testID="find-split"
        contentContainerStyle={local.content}
        header={header}
        rollout={false}
      >
        <View style={local.progress}>
          <OnboardingProgress
            testID="find-split-progress"
            sections={[{ steps: QUESTIONS.length, done: index + 1 }]}
          />
        </View>
        <Text
          testID="find-split-section"
          style={onboardingStyles.sectionLabel}
          accessibilityLabel={`Find My Split, ${index + 1} of ${QUESTIONS.length}`}
        >
          Find My Split · <Text style={onboardingStyles.sectionFigure}>{index + 1}</Text> of{' '}
          <Text style={onboardingStyles.sectionFigure}>{QUESTIONS.length}</Text>
        </Text>
        <Text
          testID="find-split-title"
          accessibilityRole="header"
          style={onboardingStyles.stepTitle}
        >
          {text.title}
        </Text>
        <Text style={onboardingStyles.stepExplanation}>
          {text.line}
          {question === 'fitnessGoals' && answers.fitnessGoals.length > 0
            ? ` ${answers.fitnessGoals.length} of ${MAX_FITNESS_GOALS} picked.`
            : ''}
        </Text>

        {question === 'workoutFrequency' ? (
          <OnboardingAnswers
            testID="find-split-workout-frequency"
            answerPrefix="find-split-frequency"
            options={WORKOUT_FREQUENCY_OPTIONS.map((option) => ({ ...option, unit: 'days' }))}
            isSelected={(value) => answers.workoutFrequencyDays === value}
            onPress={(workoutFrequencyDays) => answerAndMoveOn({ workoutFrequencyDays })}
          />
        ) : question === 'fitnessGoals' ? (
          <GoalSelector
            testID="find-split-goals"
            value={answers.fitnessGoals}
            onChange={(fitnessGoals) => {
              touched.current = true;
              setAnswers({ ...answers, fitnessGoals });
            }}
            max={MAX_FITNESS_GOALS}
          />
        ) : question === 'trainingPriorities' ? (
          <PriorityTiles
            testID="find-split-priorities"
            tilePrefix="find-split-priority"
            value={answers.trainingPriorities}
            onChange={(trainingPriorities) => {
              touched.current = true;
              // One now prioritized is no longer one they don't care about.
              setAnswers({
                ...answers,
                trainingPriorities,
                trainingExclusions:
                  answers.trainingExclusions?.filter(
                    (area) => !(trainingPriorities as string[]).includes(area),
                  ) ?? null,
              });
            }}
          />
        ) : question === 'trainingExclusions' ? (
          <ExclusionTiles
            testID="find-split-exclusions"
            tilePrefix="find-split-exclusion"
            value={answers.trainingExclusions}
            priorities={answers.trainingPriorities}
            onChange={(trainingExclusions) => {
              touched.current = true;
              setAnswers({ ...answers, trainingExclusions });
            }}
          />
        ) : question === 'trainingComfort' ? (
          <TrainingComfortSelector
            testID="find-split-training-comfort"
            value={answers.trainingComfort}
            onChange={(trainingComfort) => answerAndMoveOn({ trainingComfort })}
          />
        ) : (
          <View testID="find-split-equipment-access">
            {TRAINING_PLACE_OPTIONS.map((option, i) => (
              <AnswerRow
                key={option.value}
                testID={`find-split-equipment-${option.value}`}
                first={i === 0}
                edge={spacing.lg}
                glyph={option.icon}
                title={option.label}
                description={option.description}
                selected={trainingPlaceShown(answers.equipmentAccess) === option.value}
                onPress={() => answerAndMoveOn({ equipmentAccess: option.value })}
              />
            ))}
          </View>
        )}

        <View style={local.next}>
          <PrimaryButton
            testID="find-split-next"
            label={index === QUESTIONS.length - 1 ? 'See My Split' : 'Next'}
            disabled={!answered(question, answers)}
            onPress={() => moveOn(answers)}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        </View>
      </Screen>
    </SwipeBack>
  );
}

const local = StyleSheet.create({
  content: {
    ...StyleSheet.flatten(splitStyles.page),
    gap: spacing.md,
  },
  progress: {
    paddingBottom: spacing.sm,
  },
  next: {
    paddingTop: spacing.lg,
  },
  // The split's name and how its week runs, over its days.
  head: {
    gap: 2,
  },
  overline: {
    ...typeScale.footnote,
  },
  name: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  week: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  rest: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  // An exercise of a day: its name, its sets and reps, its alternatives.
  exercise: {
    gap: 2,
    paddingVertical: spacing.sm,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  exerciseName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  sets: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  alternatives: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  alternativesLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  none: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  error: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
  saveError: {
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
});
