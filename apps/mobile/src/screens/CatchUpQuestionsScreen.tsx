import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, TextButton } from '../design/Button';
import { IconButton } from '../design/IconButton';
import { SwipeBack } from '../design/SwipeBack';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import {
  catchUpProfileInput,
  QUESTION_TEXT,
  type CatchUpAnswers,
  type CatchUpQuestion,
} from '../onboarding/catchUpQuestions';
import { OnboardingAnswers } from '../onboarding/OnboardingAnswers';
import { OnboardingProgress } from '../onboarding/OnboardingProgress';
import {
  AVERAGE_WORKOUT_LENGTH_OPTIONS,
  WORKOUT_FREQUENCY_OPTIONS,
} from '../onboarding/onboardingOptions';
import { TrainingComfortSelector } from '../onboarding/TrainingComfortSelector';
import { useProfile } from '../profile/ProfileProvider';
import { onboardingStyles as styles } from '../onboarding/onboardingStyles';

/** How long a tapped answer shows as chosen before the next question -- onboarding's pause. */
const CHOSEN_PAUSE_MS = 250;

/**
 * Onboarding's questions an account never had (Harbir's call, 2026-12-03 -- App.tsx shows it in
 * place of the app, once, while any is waiting: catchUpQuestions.ts). Each is asked exactly as
 * onboarding asks it, moving on as an answer is tapped, and each can be skipped; at the end the
 * answers are saved and every question shown is noted as asked, so none comes back -- skipped ones
 * included. If that can't be saved, Try Again, or Later to carry on into the app for now.
 */
export function CatchUpQuestionsScreen({
  questions,
  onLater,
}: {
  questions: CatchUpQuestion[];
  /** Into the app without them, for now (they're asked next time). */
  onLater: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { profile, updateProfile, markQuestionsAsked } = useProfile();
  // The questions as they were when it opened: saving changes the profile under it.
  const [asked] = useState(questions);
  const [index, setIndex] = useState(0);
  const indexNow = useRef(0);
  indexNow.current = index;
  const [answers, setAnswers] = useState<CatchUpAnswers>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingAdvance = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    },
    [],
  );

  const question = asked[index]!;
  const text = QUESTION_TEXT[question];

  async function save(final: CatchUpAnswers) {
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      if (Object.keys(final).length > 0) await updateProfile(catchUpProfileInput(profile, final));
      // Noted on the account, so none is asked again -- and the app shows.
      await markQuestionsAsked(asked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your answers could not be saved.');
      setSaving(false);
    }
  }

  function moveOn(final: CatchUpAnswers) {
    if (index + 1 < asked.length) setIndex(index + 1);
    else void save(final);
  }

  function answer(patch: CatchUpAnswers) {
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

  function skip() {
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    pendingAdvance.current = null;
    // A skipped question saves nothing, even one tapped before Skip.
    const next = { ...answers };
    if (question === 'trainingComfort') delete next.trainingComfort;
    if (question === 'workoutFrequency') delete next.workoutFrequencyDays;
    if (question === 'averageWorkoutLength') delete next.averageWorkoutLength;
    setAnswers(next);
    moveOn(next);
  }

  function back() {
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    pendingAdvance.current = null;
    setIndex((current) => Math.max(0, current - 1));
  }

  return (
    <View
      testID="catch-up-screen"
      style={[styles.screen, local.ground, { paddingTop: insets.top }]}
    >
      {/* A swipe right goes back a question, wherever Back is offered. */}
      <SwipeBack onBack={index > 0 && !saving ? back : null} testID="catch-up-swipe">
        <ScrollView
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          testID="catch-up-scroll"
        >
          <View style={styles.header}>
            {index > 0 && !saving ? (
              <IconButton
                bare
                testID="catch-up-back"
                icon="arrow-left"
                onPress={back}
                accessibilityLabel="Back"
              />
            ) : null}
            <View style={styles.progress}>
              <OnboardingProgress
                testID="catch-up-progress"
                sections={[{ steps: asked.length, done: index + 1 }]}
              />
            </View>
          </View>

          <Text
            testID="catch-up-section"
            style={styles.sectionLabel}
            accessibilityLabel={`New questions, ${index + 1} of ${asked.length}`}
          >
            New Questions · <Text style={styles.sectionFigure}>{index + 1}</Text> of{' '}
            <Text style={styles.sectionFigure}>{asked.length}</Text>
          </Text>

          <View style={styles.body}>
            <Text testID="catch-up-title" accessibilityRole="header" style={styles.stepTitle}>
              {text.title}
            </Text>
            {index === 0 ? (
              <Text testID="catch-up-intro" style={styles.stepExplanation}>
                {asked.length === 1
                  ? "We've added a question since you joined. Answer it, or skip it."
                  : "We've added a few questions since you joined. Answer them, or skip any."}
              </Text>
            ) : null}
            <Text style={styles.stepExplanation}>{text.line}</Text>

            <View pointerEvents={saving ? 'none' : 'auto'}>
              {question === 'trainingComfort' ? (
                <TrainingComfortSelector
                  testID="catch-up-training-comfort"
                  value={answers.trainingComfort ?? null}
                  onChange={(trainingComfort) => answer({ trainingComfort })}
                />
              ) : question === 'workoutFrequency' ? (
                <OnboardingAnswers
                  testID="catch-up-workout-frequency"
                  answerPrefix="catch-up-frequency"
                  options={WORKOUT_FREQUENCY_OPTIONS.map((option) => ({ ...option, unit: 'days' }))}
                  isSelected={(value) => answers.workoutFrequencyDays === value}
                  onPress={(workoutFrequencyDays) => answer({ workoutFrequencyDays })}
                />
              ) : (
                <OnboardingAnswers
                  testID="catch-up-workout-length"
                  answerPrefix="catch-up-workout-length"
                  options={AVERAGE_WORKOUT_LENGTH_OPTIONS.map((option) => ({
                    ...option,
                    unit: 'minutes',
                  }))}
                  isSelected={(value) => answers.averageWorkoutLength === value}
                  onPress={(averageWorkoutLength) => answer({ averageWorkoutLength })}
                />
              )}
            </View>
          </View>

          <View style={styles.footer}>
            {error ? (
              <>
                <Text testID="catch-up-error" style={styles.errorText}>
                  {error}
                </Text>
                <PrimaryButton
                  testID="catch-up-retry"
                  label="Try Again"
                  onPress={() => void save(answers)}
                />
                <TextButton testID="catch-up-later" label="Later" onPress={onLater} />
              </>
            ) : saving ? (
              <ActivityIndicator
                testID="catch-up-saving"
                color={colors.textSecondary}
                accessibilityLabel="Saving your answers"
              />
            ) : (
              <TextButton testID="catch-up-skip" label="Skip" onPress={skip} />
            )}
          </View>
        </ScrollView>
      </SwipeBack>
    </View>
  );
}

const local = StyleSheet.create({
  // Before the app, on the one ground.
  ground: {
    backgroundColor: colors.background,
  },
});
