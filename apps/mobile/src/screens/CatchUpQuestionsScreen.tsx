import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, TextButton } from '../design/Button';
import { IconButton } from '../design/IconButton';
import { SwipeBack } from '../design/SwipeBack';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { useHealthSetup } from '../health/data/useHealthSetup';
import { DeviceChoices } from '../health/preview/DeviceChoices';
import { anyDevice, NO_DEVICES } from '../health/preview/healthCatalog';
import { includesNutrition } from '../membership/membershipTiers';
import { BirthdayStep, type WheelDate } from '../onboarding/BirthdayStep';
import {
  ANSWER_KEYS,
  catchUpProfileInput,
  questionText,
  type CatchUpAnswers,
  type CatchUpQuestion,
} from '../onboarding/catchUpQuestions';
import { CountryStep } from '../onboarding/CountryStep';
import { toDateStringUTC } from '../onboarding/dateWheelValues';
import { GoalSelector } from '../onboarding/GoalSelector';
import { HeightWheelPicker } from '../onboarding/HeightWheelPicker';
import { OnboardingAnswers } from '../onboarding/OnboardingAnswers';
import { OnboardingProgress } from '../onboarding/OnboardingProgress';
import {
  AVERAGE_WORKOUT_LENGTH_OPTIONS,
  MAX_FITNESS_GOALS,
  REFERRAL_SOURCE_OPTIONS,
  WORKOUT_FREQUENCY_OPTIONS,
} from '../onboarding/onboardingOptions';
import {
  ActivityAnswers,
  EmailAnswers,
  EquipmentAnswers,
  SexAnswers,
} from '../onboarding/QuestionAnswers';
import { TrainingComfortSelector } from '../onboarding/TrainingComfortSelector';
import { WeightField } from '../onboarding/WeightField';
import { useProfile } from '../profile/ProfileProvider';
import { PriorityTiles } from '../programs/PriorityChoices';
import { onboardingStyles as styles } from '../onboarding/onboardingStyles';

/** How long a tapped answer shows as chosen before the next question -- onboarding's pause. */
const CHOSEN_PAUSE_MS = 250;

/** Questions with no single tap that answers them: several picks, wheels or a typed figure. */
const CONTINUE_QUESTIONS = new Set<CatchUpQuestion>([
  'fitnessGoal',
  'trainingPriorities',
  'birthday',
  'weight',
  'height',
  'healthDevices',
]);

/** A list or wheel that scrolls itself: never inside the page's own scroll view (onboarding's rule). */
const NO_OUTER_SCROLL = new Set<CatchUpQuestion>(['country', 'birthday', 'height']);

const DEFAULT_BIRTH_YEAR = new Date().getFullYear() - 25;

/** Whether a question has its answer yet: its first answer key holds something. */
function hasAnswer(question: CatchUpQuestion, answers: CatchUpAnswers): boolean {
  const value = answers[ANSWER_KEYS[question][0]];
  return Array.isArray(value) ? value.length > 0 : value !== undefined;
}

/**
 * Onboarding's questions an account has no answer to (catchUpQuestions.ts -- App.tsx shows it in
 * place of the app while any is waiting): never asked, or skipped in onboarding. Each is asked
 * exactly as onboarding asks it -- moving on as an answer is tapped, or with Continue where it
 * takes more than a tap -- and each can be skipped; at the end the answers are saved and every
 * question shown is noted as asked, so none comes back -- skipped ones included. If that can't be
 * saved, Try Again, or Later to carry on into the app for now.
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
  const health = useHealthSetup();
  // The questions as they were when it opened: saving changes the profile under it.
  const [asked] = useState(questions);
  const [index, setIndex] = useState(0);
  const indexNow = useRef(0);
  indexNow.current = index;
  const [answers, setAnswers] = useState<CatchUpAnswers>({});
  const [wheels, setWheels] = useState<WheelDate>({ month: 0, day: 1, year: DEFAULT_BIRTH_YEAR });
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
  const nutrition = profile ? includesNutrition(profile.membershipTier) : false;
  const text = questionText(question, nutrition);

  async function save(final: CatchUpAnswers) {
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      // What they use, for Health: a setting of its own, as in onboarding -- never a reason the
      // rest can't save (Health asks again with Set Up Health).
      if (final.healthDevices) await health.save(final.healthDevices).catch(() => undefined);
      const input = catchUpProfileInput(profile, final);
      if (Object.keys(input).length > 0) await updateProfile(input);
      // Noted on the account, so none is asked again -- and the app shows.
      await markQuestionsAsked(asked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your answers could not be saved.');
      setSaving(false);
    }
  }

  function cancelPendingAdvance() {
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    pendingAdvance.current = null;
  }

  function moveOn(final: CatchUpAnswers) {
    if (index + 1 < asked.length) setIndex(index + 1);
    else void save(final);
  }

  /** An answer that takes more than a tap: kept, and Continue moves on. */
  function update(patch: CatchUpAnswers) {
    setAnswers((current) => ({ ...current, ...patch }));
  }

  /** A tapped answer: kept, then on to the next question once it's shown as chosen. */
  function answer(patch: CatchUpAnswers) {
    const next = { ...answers, ...patch };
    setAnswers(next);
    cancelPendingAdvance();
    const from = index;
    pendingAdvance.current = setTimeout(() => {
      pendingAdvance.current = null;
      // Gone back meanwhile: stay back.
      if (indexNow.current === from) moveOn(next);
    }, CHOSEN_PAUSE_MS);
  }

  function skip() {
    cancelPendingAdvance();
    // A skipped question saves nothing, even one tapped before Skip.
    const next = { ...answers };
    for (const key of ANSWER_KEYS[question]) delete next[key];
    setAnswers(next);
    moveOn(next);
  }

  function back() {
    cancelPendingAdvance();
    setIndex((current) => Math.max(0, current - 1));
  }

  const takesContinue = CONTINUE_QUESTIONS.has(question);
  const devices = answers.healthDevices;

  const content = (
    <>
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
        accessibilityLabel={`Quick questions, ${index + 1} of ${asked.length}`}
      >
        Quick Questions · <Text style={styles.sectionFigure}>{index + 1}</Text> of{' '}
        <Text style={styles.sectionFigure}>{asked.length}</Text>
      </Text>

      <View style={styles.body}>
        <Text testID="catch-up-title" accessibilityRole="header" style={styles.stepTitle}>
          {text.title}
        </Text>
        {index === 0 ? (
          <Text testID="catch-up-intro" style={styles.stepExplanation}>
            {asked.length === 1
              ? "There's a question you haven't answered yet. Answer it, or skip it."
              : "A few questions you haven't answered yet. Answer them, or skip any."}
          </Text>
        ) : null}
        <Text style={styles.stepExplanation}>
          {text.line}
          {question === 'fitnessGoal' && (answers.fitnessGoals?.length ?? 0) > 0
            ? ` ${answers.fitnessGoals!.length} of ${MAX_FITNESS_GOALS} picked.`
            : ''}
        </Text>

        <View
          style={NO_OUTER_SCROLL.has(question) ? local.fill : null}
          pointerEvents={saving ? 'none' : 'auto'}
        >
          {question === 'fitnessGoal' ? (
            <GoalSelector
              testID="catch-up-fitness-goal"
              value={answers.fitnessGoals ?? []}
              onChange={(fitnessGoals) => update({ fitnessGoals })}
              max={MAX_FITNESS_GOALS}
            />
          ) : null}
          {question === 'trainingComfort' ? (
            <TrainingComfortSelector
              testID="catch-up-training-comfort"
              value={answers.trainingComfort ?? null}
              onChange={(trainingComfort) => answer({ trainingComfort })}
            />
          ) : null}
          {question === 'workoutFrequency' ? (
            <OnboardingAnswers
              testID="catch-up-workout-frequency"
              answerPrefix="catch-up-frequency"
              options={WORKOUT_FREQUENCY_OPTIONS.map((option) => ({ ...option, unit: 'days' }))}
              isSelected={(value) => answers.workoutFrequencyDays === value}
              onPress={(workoutFrequencyDays) => answer({ workoutFrequencyDays })}
            />
          ) : null}
          {question === 'averageWorkoutLength' ? (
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
          ) : null}
          {question === 'trainingPriorities' ? (
            <PriorityTiles
              testID="catch-up-training-priorities"
              tilePrefix="catch-up-priority"
              value={answers.trainingPriorities ?? []}
              onChange={(trainingPriorities) => update({ trainingPriorities })}
            />
          ) : null}
          {question === 'equipmentAccess' ? (
            <EquipmentAnswers
              testID="catch-up-equipment-access"
              rowPrefix="catch-up-equipment"
              value={answers.equipmentAccess ?? null}
              onPick={(equipmentAccess) => answer({ equipmentAccess })}
            />
          ) : null}
          {question === 'country' ? (
            <CountryStep
              testID="catch-up-country"
              value={answers.country ?? null}
              located={null}
              onChange={(country) => answer({ country })}
            />
          ) : null}
          {question === 'gender' ? (
            <SexAnswers
              testID="catch-up-gender"
              answerPrefix="catch-up-gender"
              value={answers.gender ?? null}
              onPick={(gender) => answer({ gender })}
            />
          ) : null}
          {question === 'birthday' ? (
            <BirthdayStep
              testID="catch-up-birthday"
              heading={false}
              wheels={wheels}
              birthday={answers.birthday ?? null}
              nutrition={nutrition}
              onChange={(date) => {
                setWheels(date);
                update({ birthday: toDateStringUTC(date.month, date.day, date.year) });
              }}
            />
          ) : null}
          {question === 'weight' ? (
            <WeightField
              testID="catch-up-weight"
              unit={answers.weightUnit ?? profile?.weightUnit ?? 'lb'}
              weightKg={answers.weightValue ?? null}
              onChangeUnit={(weightUnit) => update({ weightUnit })}
              onChangeWeightKg={(weightValue) => update({ weightValue: weightValue ?? undefined })}
            />
          ) : null}
          {question === 'height' ? (
            <View style={styles.wheels}>
              <HeightWheelPicker
                testID="catch-up-height"
                unit={answers.heightUnit ?? profile?.heightUnit ?? 'cm'}
                heightCm={answers.heightValue ?? 170}
                onChangeUnit={(heightUnit) => update({ heightUnit })}
                onChangeHeightCm={(heightValue) => update({ heightValue })}
              />
            </View>
          ) : null}
          {question === 'activityLevel' ? (
            <ActivityAnswers
              testID="catch-up-activity-level"
              rowPrefix="catch-up-activity"
              value={answers.activityLevel ?? null}
              onPick={(activityLevel) => answer({ activityLevel })}
            />
          ) : null}
          {question === 'emailPreference' ? (
            <EmailAnswers
              testID="catch-up-email-preference"
              answerPrefix="catch-up-email"
              value={answers.emailOptIn ?? null}
              onPick={(emailOptIn) => answer({ emailOptIn })}
            />
          ) : null}
          {question === 'healthDevices' ? (
            <View testID="catch-up-health-devices">
              <DeviceChoices
                chosen={devices ?? NO_DEVICES}
                none={devices !== undefined && !anyDevice(devices)}
                onChange={({ chosen, none }) =>
                  update({
                    // None of these is an answer; nothing picked yet isn't.
                    healthDevices: none ? NO_DEVICES : anyDevice(chosen) ? chosen : undefined,
                  })
                }
              />
            </View>
          ) : null}
          {question === 'referralSource' ? (
            <OnboardingAnswers
              testID="catch-up-referral-source"
              answerPrefix="catch-up-referral-source"
              options={REFERRAL_SOURCE_OPTIONS}
              isSelected={(value) => answers.referralSource === value}
              onPress={(referralSource) => answer({ referralSource })}
            />
          ) : null}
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
          <>
            {takesContinue ? (
              <PrimaryButton
                testID="catch-up-continue"
                label="Continue"
                disabled={!hasAnswer(question, answers)}
                onPress={() => moveOn(answers)}
              />
            ) : null}
            <TextButton testID="catch-up-skip" label="Skip" onPress={skip} />
          </>
        )}
      </View>
    </>
  );

  return (
    <View
      testID="catch-up-screen"
      style={[styles.screen, local.ground, { paddingTop: insets.top }]}
    >
      {/* A swipe right goes back a question, wherever Back is offered. */}
      <SwipeBack onBack={index > 0 && !saving ? back : null} testID="catch-up-swipe">
        <KeyboardAvoidingView
          style={styles.keyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {NO_OUTER_SCROLL.has(question) ? (
            <View style={styles.scrollContent}>{content}</View>
          ) : (
            <ScrollView
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              testID="catch-up-scroll"
            >
              {content}
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </SwipeBack>
    </View>
  );
}

const local = StyleSheet.create({
  // Before the app, on the one ground.
  ground: {
    backgroundColor: colors.background,
  },
  // A list or wheel that scrolls itself takes the room left.
  fill: {
    flex: 1,
  },
});
