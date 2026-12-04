import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { ListRow } from '../design/ListRow';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { FitnessGoal, ProfileResponse, TrainingComfort } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { AnswerRow } from '../onboarding/AnswerRow';
import { QUESTION_TEXT } from '../onboarding/catchUpQuestions';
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
import { preferencesFrom } from '../programs/programPreferences';
import { EQUIPMENT_ACCESS_OPTIONS } from '../programs/programs';
import type { EquipmentAccess } from '../programs/programTypes';
import { findSplits, type SplitSuggestion } from '../programs/splitFinder';
import { useProgressTheme } from '../progress/useProgressTheme';
import { materializeWorkoutSplitPreset } from '../workouts/workoutSplitQueries';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'FindSplit'>;

/** The four questions, in Harbir's order (2026-12-04): what decides most of a recommendation. */
const QUESTIONS = [
  'workoutFrequency',
  'fitnessGoals',
  'trainingComfort',
  'equipmentAccess',
] as const;
type Question = (typeof QUESTIONS)[number];

/** Each question in onboarding's own words, where they hold here too. */
const TEXT: Record<Question, { title: string; line: string }> = {
  workoutFrequency: QUESTION_TEXT.workoutFrequency,
  fitnessGoals: {
    title: 'What are your fitness goals?',
    line: `Pick up to ${MAX_FITNESS_GOALS} -- they shape what Progresso suggests.`,
  },
  trainingComfort: {
    title: QUESTION_TEXT.trainingComfort.title,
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
  trainingComfort: TrainingComfort | null;
  equipmentAccess: EquipmentAccess | null;
}

/** Their answers as saved, where onboarding (or Settings) has them. */
function savedAnswers(profile: ProfileResponse | null): Answers {
  return {
    workoutFrequencyDays: profile?.workoutFrequencyDays ?? null,
    fitnessGoals: (profile?.fitnessGoals ?? []).filter(isOfferedGoal),
    trainingComfort: profile?.trainingComfort ?? null,
    equipmentAccess: profile?.equipmentAccess ?? null,
  };
}

/** How long a tapped answer shows as chosen before the next question -- onboarding's pause. */
const CHOSEN_PAUSE_MS = 250;

function answered(question: Question, answers: Answers): boolean {
  if (question === 'workoutFrequency') return answers.workoutFrequencyDays !== null;
  if (question === 'fitnessGoals') return answers.fitnessGoals.length > 0;
  if (question === 'trainingComfort') return answers.trainingComfort !== null;
  return answers.equipmentAccess !== null;
}

/** A suggestion's name, what kind it is, its days and why, as the results show it. */
function described(suggestion: SplitSuggestion) {
  if (suggestion.kind === 'program') {
    const { program, variation, reasons } = suggestion.recommendation;
    return {
      key: `program-${program.id}-${variation.id}`,
      name: program.name,
      kind: `${variation.schedule} program · exercises included`,
      days: variation.days.map((day) => day.name).join(' · '),
      why: reasons.join(' · '),
    };
  }
  const { preset, reason } = suggestion;
  return {
    key: `preset-${preset.id}`,
    name: preset.name,
    kind: 'Ready-made split · add your own exercises',
    days: preset.days.map((day) => day.name).join(' · '),
    why: reason,
  };
}

/**
 * Find My Split (Harbir's call, 2026-12-04): four of onboarding's questions -- days a week, goals,
 * how confident they are, where they train -- each starting on their saved answer, then the split
 * to use: a written program that fits, else the ready-made split for their days
 * (programs/splitFinder.ts). The answers are saved to their Workout Preferences, as onboarding's
 * are. A program opens on its own page to be used; a ready-made split is made theirs and active.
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
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);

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
              trainingPriorities: profile?.trainingPriorities ?? [],
              equipmentAccess: answers.equipmentAccess,
              trainingExclusions: profile?.trainingExclusions ?? [],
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

  async function makePresetSplit(suggestion: Extract<SplitSuggestion, { kind: 'preset' }>) {
    if (!userId || busyPresetId) return;
    setUseError(null);
    setBusyPresetId(suggestion.preset.id);
    try {
      const made = await materializeWorkoutSplitPreset(userId, suggestion.preset);
      await updateProfile({ activeWorkoutSplitId: made.id });
      navigation.replace('WorkoutSplitView', { splitId: made.id });
    } catch (err) {
      setUseError(err instanceof Error ? err.message : 'That split couldn’t be made.');
      setBusyPresetId(null);
    }
  }

  function choose(suggestion: SplitSuggestion) {
    if (suggestion.kind === 'program') {
      const { program, variation } = suggestion.recommendation;
      navigation.navigate('ProgramDetail', { programId: program.id, variationId: variation.id });
    } else {
      void makePresetSplit(suggestion);
    }
  }

  const header = <AppHeader title="Find My Split" onBack={back} />;

  if (onResults) {
    const [top, ...rest] = suggestions;
    const best = top ? described(top) : null;
    return (
      <Screen testID="find-split-results" contentContainerStyle={local.content} header={header}>
        {best && top ? (
          <AppCard hero testID="find-split-best">
            <View style={local.best}>
              <Text style={[local.overline, { color: theme.accent }]}>Best Match</Text>
              <Text testID="find-split-best-name" accessibilityRole="header" style={local.bestName}>
                {best.name}
              </Text>
              <Text style={local.bestDays}>{best.days}</Text>
              <Text style={local.bestKind}>{best.kind}</Text>
              {best.why ? (
                <Text testID="find-split-best-why" style={local.bestWhy}>
                  {best.why}
                </Text>
              ) : null}
              <View style={local.bestAction}>
                <PrimaryButton
                  testID="find-split-best-use"
                  label={top.kind === 'program' ? 'See Program' : 'Use This Split'}
                  loading={top.kind === 'preset' && busyPresetId === top.preset.id}
                  disabled={busyPresetId !== null}
                  onPress={() => choose(top)}
                  accentColor={theme.accent}
                  onAccentColor={theme.onAccent}
                />
              </View>
            </View>
          </AppCard>
        ) : (
          <Text testID="find-split-none" style={local.none}>
            Nothing to suggest yet. Answer again, or browse every split.
          </Text>
        )}

        {rest.length > 0 ? (
          <Part title="Also Fits" testID="find-split-also">
            {rest.map((suggestion, i) => {
              const shown = described(suggestion);
              const busy = suggestion.kind === 'preset' && busyPresetId === suggestion.preset.id;
              return (
                <ListRow
                  key={shown.key}
                  testID={`find-split-also-${shown.key}`}
                  divider={i > 0}
                  title={shown.name}
                  subtitle={shown.kind}
                  detail={shown.why}
                  disabled={busyPresetId !== null}
                  trailing={
                    suggestion.kind === 'preset' ? (
                      busy ? (
                        <ActivityIndicator color={theme.accent} />
                      ) : (
                        <Text style={[local.use, { color: theme.accent }]}>Use</Text>
                      )
                    ) : undefined
                  }
                  accessibilityLabel={
                    suggestion.kind === 'preset'
                      ? `Use ${shown.name}, ${shown.kind}`
                      : `${shown.name}, ${shown.kind}`
                  }
                  onPress={() => choose(suggestion)}
                />
              );
            })}
          </Part>
        ) : null}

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
          <TextButton testID="find-split-again" label="Answer Again" onPress={() => setIndex(0)} />
          <TextButton
            testID="find-split-browse"
            label="Browse All Splits"
            onPress={() => navigation.navigate('BrowseSplits')}
          />
        </View>
      </Screen>
    );
  }

  const text = TEXT[question];
  return (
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
      <Text testID="find-split-title" accessibilityRole="header" style={onboardingStyles.stepTitle}>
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
      ) : question === 'trainingComfort' ? (
        <TrainingComfortSelector
          testID="find-split-training-comfort"
          value={answers.trainingComfort}
          onChange={(trainingComfort) => answerAndMoveOn({ trainingComfort })}
        />
      ) : (
        <View testID="find-split-equipment-access">
          {EQUIPMENT_ACCESS_OPTIONS.map((option, i) => (
            <AnswerRow
              key={option.value}
              testID={`find-split-equipment-${option.value}`}
              first={i === 0}
              edge={spacing.lg}
              glyph={option.icon}
              title={option.label}
              description={option.description}
              selected={answers.equipmentAccess === option.value}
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
  best: {
    gap: spacing.xs,
  },
  overline: {
    ...typeScale.footnote,
  },
  bestName: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  bestDays: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  bestKind: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  bestWhy: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  bestAction: {
    paddingTop: spacing.md,
  },
  none: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  use: {
    ...typeScale.callout,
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
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
});
