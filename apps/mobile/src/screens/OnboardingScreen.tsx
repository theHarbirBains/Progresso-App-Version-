import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, spacing } from '../design/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glow } from '../design/Glow';
import { IconButton } from '../design/IconButton';
import { SwipeBack } from '../design/SwipeBack';
import { PrimaryButton, TextButton } from '../design/Button';
import { BirthdayStep } from '../onboarding/BirthdayStep';
import { CheckYourEmail } from '../onboarding/CheckYourEmail';
import { CountryStep } from '../onboarding/CountryStep';
import { CreateAccountStep } from '../onboarding/CreateAccountStep';
import { clampToLatest, latestBirthday, toDateStringUTC } from '../onboarding/dateWheelValues';
import { GoalSelector } from '../onboarding/GoalSelector';
import { HeightWheelPicker } from '../onboarding/HeightWheelPicker';
import { HowItWorksStep } from '../onboarding/HowItWorksStep';
import {
  ACTIVITY_GUIDES,
  AVERAGE_WORKOUT_LENGTH_OPTIONS,
  REFERRAL_SOURCE_OPTIONS,
  SEX_OPTIONS,
  WEIGHT_UNIT_OPTIONS,
  WORKOUT_FREQUENCY_OPTIONS,
} from '../onboarding/onboardingOptions';
import {
  computeStartStepIndex,
  EMPTY_DRAFT,
  hasNutrition,
  isOldEnough,
  isStepAnswered,
  MIN_SIGNUP_AGE,
  nextStepIndex,
  stepApplies,
  STEP_ORDER,
  stepPlace,
  stepsAsked,
  MAX_FITNESS_GOALS,
  type OnboardingDraft,
  type OnboardingStep,
  type StepContext,
} from '../onboarding/onboardingDraft';
import { loadOnboardingDraft, saveOnboardingDraft } from '../onboarding/onboardingDraftStorage';
import { MembershipChoices } from '../membership/MembershipChoices';
import { stepsAccess } from '../health/steps';
import { ACTIVITY_LEVELS } from '../nutrition/calorieEstimationInput';
import { AnswerRow } from '../onboarding/AnswerRow';
import { locationAvailable } from '../onboarding/countryFromLocation';
import { GetStartedIntro } from '../onboarding/GetStartedIntro';
import { NutritionTargetsStep } from '../onboarding/NutritionTargetsStep';
import { OnboardingAnswers } from '../onboarding/OnboardingAnswers';
import { AppleHealthAsk, LocationAsk, NotificationsAsk } from '../onboarding/PermissionAsks';
import { includesTrainerMode } from '../membership/membershipTiers';
import { PLAN_BUILT_MS, PlanSummary } from '../onboarding/PlanSummary';
import { EQUIPMENT_ACCESS_OPTIONS, MAX_PRIORITIES } from '../programs/programs';
import { PriorityTiles } from '../programs/PriorityChoices';
import { OnboardingProgress } from '../onboarding/OnboardingProgress';
import { QuestionSlide, type SlideDirection } from '../onboarding/QuestionSlide';
import { TrainerCodeStep } from '../onboarding/TrainerCodeStep';
import { useCreateAccount } from '../onboarding/useCreateAccount';
import { WeightField } from '../onboarding/WeightField';
import { WorkoutSplitStep } from '../onboarding/WorkoutSplitStep';
import { TrainingComfortSelector } from '../onboarding/TrainingComfortSelector';
import { QUESTION_TEXT } from '../onboarding/catchUpQuestions';
import { fromStoredDevices, toStoredDevices } from '../health/data/healthDevices';
import { DeviceChoices } from '../health/preview/DeviceChoices';
import { NO_DEVICES } from '../health/preview/healthCatalog';
import { useAppTheme } from '../theme/appThemeContext';
import { onboardingStyles as styles } from '../onboarding/onboardingStyles';

interface Props {
  onSwitchToSignIn: () => void;
}

// Steps with no single tap that answers them -- the birthday and height wheels, and the weight
// box -- confirmed by the shared footer Continue button below. Every pick-one question moves on
// by itself as an answer is tapped (choose, below); the rest have their own terminal controls
// (Allow/Not Now, a preset card or Skip for now, the Create Account button).
const CONTINUE_STEPS = new Set<OnboardingStep>([
  'birthday',
  'weight',
  'height',
  // Several goals can be picked, so a tap can't be the answer -- nor up to three priorities.
  'fitnessGoal',
  'trainingPriorities',
  // Several devices can be picked too.
  'healthDevices',
  // The trainer's code is typed.
  'trainerCode',
  // How Progresso works is read, then moved on from.
  'howItWorks',
  // Your plan is ready is looked over, then moved on from.
  'summary',
]);

// Steps with a button of their own that moves on (Allow / Not Now, Use These Targets, Create
// Account) never add Continue, even once answered: one filled button a screen. Every other step
// come back to with its answer shows Continue, so going back never means answering again.
const OWN_FORWARD_STEPS = new Set<OnboardingStep>([
  'location',
  'nutritionTargets',
  'pushNotifications',
  'appleHealth',
  'createAccount',
]);

// How long a tapped answer shows as chosen before the next question takes its place.
const CHOSEN_PAUSE_MS = 250;

// These steps each render either a WheelPicker or a FlatList (country's own
// search results), both virtualized -- nesting either inside the outer
// vertical ScrollView triggers React Native's "VirtualizedLists should
// never be nested inside plain ScrollViews with the same orientation"
// warning (and its real windowing cost). Every other step keeps the
// ScrollView since option lists can genuinely run long on a small device.
const NO_OUTER_SCROLL_STEPS = new Set<OnboardingStep>(['country', 'birthday', 'height']);

const DEFAULT_BIRTH_YEAR = new Date().getFullYear() - 25;

// Onboarding runs entirely pre-auth now -- account creation is the LAST
// step (see onboarding/onboardingDraft.ts's own header comment for the
// full reasoning), so every answer lives in local draft state until
// CreateAccountStep's own submit, which is the one point this screen
// touches the network for real profile data. A local on-device draft (see
// onboardingDraftStorage) is what makes this resumable across an app kill,
// the same guarantee the old profile-backed flow had.
export function OnboardingScreen({ onSwitchToSignIn }: Props) {
  const { accent } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [draft, setDraft] = useState<OnboardingDraft>(EMPTY_DRAFT);
  const [stepIndex, setStepIndex] = useState(0);
  const [restoringDraft, setRestoringDraft] = useState(true);
  // "Let's get you started!" over everything as onboarding opens (GetStartedIntro): showing on
  // its own, then opening onto the first question (which rises in beneath it), then gone.
  const [intro, setIntro] = useState<'showing' | 'opening' | 'done'>('showing');
  const [resumed, setResumed] = useState(false);

  const [birthdayMonth, setBirthdayMonth] = useState(0);
  const [birthdayDay, setBirthdayDay] = useState(1);
  const [birthdayYear, setBirthdayYear] = useState(DEFAULT_BIRTH_YEAR);

  // Whether Apple Health is here to ask about (an iPhone, in a copy of the app that has it).
  const [healthAvailable, setHealthAvailable] = useState(false);
  useEffect(() => {
    let mounted = true;
    stepsAccess()
      .then((access) => {
        if (mounted) setHealthAvailable(access !== 'unavailable');
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);
  const context: StepContext = { healthAvailable, locationAvailable: locationAvailable() };
  // The latest of each, for a tapped answer's move on to read once it's shown as chosen.
  const latest = useRef({ draft, context });
  latest.current = { draft, context };

  // Restores a draft left on disk by a previous, killed-mid-flow session --
  // once, on mount. Nothing renders until this resolves, so the user never
  // sees a flash of step 0 before landing back where they left off.
  useEffect(() => {
    let mounted = true;
    loadOnboardingDraft().then((stored) => {
      if (!mounted) return;
      if (stored) {
        setResumed(true);
        setDraft(stored.draft);
        if (stored.draft.birthday) {
          // One later than the wheels go (13 years ago today) comes back as that latest date.
          const [y, m, d] = stored.draft.birthday.split('-').map(Number);
          const shown = clampToLatest(
            { year: y, month: m - 1, day: d },
            latestBirthday(MIN_SIGNUP_AGE),
          );
          setBirthdayYear(shown.year);
          setBirthdayMonth(shown.month);
          setBirthdayDay(shown.day);
          if (!isOldEnough(stored.draft.birthday)) {
            stored.draft = {
              ...stored.draft,
              birthday: toDateStringUTC(shown.month, shown.day, shown.year),
            };
            setDraft(stored.draft);
          }
        }
        setStepIndex(computeStartStepIndex(stored.draft));
      }
      setRestoringDraft(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persists on every change, not just on step advance -- a selection on
  // the current step (before Continue is pressed) is still worth saving,
  // and this is cheap (a small JSON blob, AsyncStorage).
  useEffect(() => {
    if (restoringDraft) return;
    void saveOnboardingDraft(draft, stepIndex);
  }, [draft, stepIndex, restoringDraft]);

  function updateDraft(patch: Partial<OnboardingDraft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function goToStep(index: number) {
    setStepIndex(Math.min(STEP_ORDER.length - 1, Math.max(0, index)));
  }

  // Create Account: the account made and every answer saved to it (useCreateAccount).
  const account = useCreateAccount({ draft, stepIndex, updateDraft });

  // Set when an answer is opened from Your plan is ready: moving on from it goes straight back
  // there -- by way of any question it newly asks (Nutrition's, once it's in the membership).
  const editingFromSummary = useRef(false);

  /** The nearest step asked, a way from this one -- a step that doesn't apply is passed by. */
  function stepFrom(index: number, direction: 1 | -1): number {
    const { draft: current, context: here } = latest.current;
    if (direction === 1 && editingFromSummary.current) {
      const summary = STEP_ORDER.indexOf('summary');
      for (let i = index + 1; i < summary; i += 1) {
        const next = STEP_ORDER[i];
        if (stepApplies(next, current, here) && !isStepAnswered(next, current)) return i;
      }
      editingFromSummary.current = false;
      return summary;
    }
    return nextStepIndex(index, direction, current, here);
  }

  function editFromSummary(target: OnboardingStep) {
    cancelPendingAdvance();
    editingFromSummary.current = true;
    goToStep(STEP_ORDER.indexOf(target));
  }

  // Whether the step showing already had its answer when it was reached -- come back to with Back,
  // or picked up from a saved draft -- so Continue can take it forward again.
  const arrival = useRef<{ index: number; answered: boolean } | null>(null);
  // Which way the question just shown came: on from the one before, or back from the one after.
  const slideDirection = useRef<SlideDirection>('forward');
  // Plan builds: once the summary's rows have cascaded in, Looks Good glows.
  const onSummary = STEP_ORDER[stepIndex] === 'summary';
  const [planBuilt, setPlanBuilt] = useState(false);
  useEffect(() => {
    setPlanBuilt(false);
    if (!onSummary) return undefined;
    const timer = setTimeout(() => setPlanBuilt(true), PLAN_BUILT_MS);
    return () => clearTimeout(timer);
  }, [onSummary]);

  // A tapped answer's move to the next question, waiting out CHOSEN_PAUSE_MS.
  const pendingAdvance = useRef<ReturnType<typeof setTimeout> | null>(null);
  function cancelPendingAdvance() {
    if (pendingAdvance.current) clearTimeout(pendingAdvance.current);
    pendingAdvance.current = null;
  }
  useEffect(() => cancelPendingAdvance, []);

  function goBackStep() {
    cancelPendingAdvance();
    goToStep(stepFrom(stepIndex, -1));
  }

  function advance() {
    cancelPendingAdvance();
    // How ranks work and Your plan is ready are answered by moving on from them.
    if (STEP_ORDER[stepIndex] === 'howItWorks') updateDraft({ howItWorksSeen: true });
    if (STEP_ORDER[stepIndex] === 'summary') updateDraft({ summarySeen: true });
    goToStep(stepFrom(stepIndex, 1));
  }

  /**
   * Saves a tapped answer and moves on to the next question once it's shown as chosen. Tapping
   * another answer first only changes the answer; going back first stays back.
   */
  function choose(patch: Partial<OnboardingDraft>) {
    updateDraft(patch);
    cancelPendingAdvance();
    const from = stepIndex;
    pendingAdvance.current = setTimeout(() => {
      pendingAdvance.current = null;
      // The answer's in by now, so a step it rules out (Nutrition's, without it) is passed by.
      setStepIndex((current) => (current === from ? stepFrom(from, 1) : current));
    }, CHOSEN_PAUSE_MS);
  }

  /** An answer from a step with its own way on (Allow / Not Now, Skip, a split): saved, moving on. */
  function answer(patch: Partial<OnboardingDraft>) {
    updateDraft(patch);
    advance();
  }

  function canContinue(step: OnboardingStep): boolean {
    // How ranks work and Your plan is ready are only read.
    return step === 'howItWorks' || step === 'summary' || isStepAnswered(step, draft);
  }

  if (restoringDraft) {
    // A moment's read from the phone; the intro follows at once, so nothing shows meanwhile.
    return <View testID="onboarding-loading" style={styles.screen} />;
  }

  const step = STEP_ORDER[stepIndex];
  const isNoScrollStep = NO_OUTER_SCROLL_STEPS.has(step);
  // The progress bar and "About You · 2 of 6" count only the steps asked.
  const asked = stepsAsked(draft, context);
  const place = stepPlace(step, asked);
  if (arrival.current?.index !== stepIndex) {
    // Which way it moved, for the slide: the first question comes in as the intro opens onto it.
    slideDirection.current =
      arrival.current && stepIndex < arrival.current.index ? 'back' : 'forward';
    arrival.current = { index: stepIndex, answered: isStepAnswered(step, draft) };
  }
  // A question answered as it shows moves on by itself; one already answered when it was reached
  // has Continue, so going back to look never means answering again to go forward.
  const showContinue =
    CONTINUE_STEPS.has(step) ||
    (!OWN_FORWARD_STEPS.has(step) && arrival.current.answered && isStepAnswered(step, draft));

  // Nothing about food is said or asked without Nutrition in the membership (Harbir's rule).
  const nutrition = hasNutrition(draft);

  const continueButton = (
    <PrimaryButton
      testID="onboarding-continue"
      label={step === 'summary' ? 'Looks Good' : 'Continue'}
      onPress={advance}
      disabled={!canContinue(step)}
    />
  );

  const content = (
    <>
      <View style={styles.header}>
        {stepIndex > 0 ? (
          <IconButton
            bare
            testID="onboarding-back"
            icon="arrow-left"
            onPress={goBackStep}
            accessibilityLabel="Back"
          />
        ) : null}
        <View style={styles.progress}>
          <OnboardingProgress testID="onboarding-progress" sections={place.progress} />
        </View>
      </View>

      {/* Where this question is, in words: which part, and how far through it. */}
      <Text
        testID="onboarding-section"
        style={styles.sectionLabel}
        accessibilityLabel={`${place.section}, step ${place.stepInSection} of ${place.stepsInSection}`}
      >
        {place.section} · <Text style={styles.sectionFigure}>{place.stepInSection}</Text> of{' '}
        <Text style={styles.sectionFigure}>{place.stepsInSection}</Text>
      </Text>

      {account.error ? (
        <Text testID="onboarding-error" style={styles.errorText}>
          {account.error}
        </Text>
      ) : null}

      {/* Each question slides in as it opens: from the right moving on, from the left going back. */}
      <QuestionSlide key={step} direction={slideDirection.current} style={styles.body}>
        <View style={styles.body}>
          {step === 'referralSource' ? (
            <>
              <Text style={styles.stepTitle}>Where did you hear about us?</Text>
              <Text style={styles.stepExplanation}>
                Just so we know -- it helps more people find Progresso.
              </Text>
              <OnboardingAnswers
                testID="onboarding-step-referral-source"
                answerPrefix="onboarding-referral-source"
                options={REFERRAL_SOURCE_OPTIONS}
                isSelected={(value) => draft.referralSource === value}
                onPress={(referralSource) => choose({ referralSource })}
              />
            </>
          ) : null}

          {step === 'location' ? <LocationAsk onAnswer={answer} /> : null}

          {step === 'country' ? (
            <>
              <Text style={styles.stepTitle}>Where are you from?</Text>
              <Text style={styles.stepExplanation}>
                It reads your phone number the right way, and finds your friends in your contacts.
              </Text>
              <CountryStep
                testID="onboarding-step-country"
                value={draft.country}
                located={draft.locatedCountry}
                onChange={(code) => choose({ country: code })}
              />
            </>
          ) : null}

          {step === 'gender' ? (
            <>
              <Text style={styles.stepTitle}>What is your sex?</Text>
              <Text style={styles.stepExplanation}>
                {nutrition
                  ? "It's used for your calorie and nutrient targets, and the body on your muscle map."
                  : 'It sets the body shown on your muscle map.'}
              </Text>
              <OnboardingAnswers
                testID="onboarding-step-gender"
                answerPrefix="onboarding-gender"
                options={SEX_OPTIONS.map((option) => ({
                  ...option,
                  art: (
                    <MaterialCommunityIcons
                      name={option.value === 'male' ? 'gender-male' : 'gender-female'}
                      size={22}
                      color={colors.textSecondary}
                    />
                  ),
                }))}
                isSelected={(value) => draft.gender === value}
                onPress={(gender) => choose({ gender })}
              />
            </>
          ) : null}

          {step === 'birthday' ? (
            <BirthdayStep
              wheels={{ month: birthdayMonth, day: birthdayDay, year: birthdayYear }}
              birthday={draft.birthday}
              nutrition={nutrition}
              onChange={({ month, day, year }) => {
                setBirthdayMonth(month);
                setBirthdayDay(day);
                setBirthdayYear(year);
                updateDraft({ birthday: toDateStringUTC(month, day, year) });
              }}
            />
          ) : null}

          {step === 'weightUnit' ? (
            <>
              <Text style={styles.stepTitle}>Do you lift in kg or lb?</Text>
              <Text style={styles.stepExplanation}>
                Every weight you log and see is in it. You can change it in Settings.
              </Text>
              <OnboardingAnswers
                testID="onboarding-step-lift-unit"
                answerPrefix="onboarding-lift-unit"
                options={WEIGHT_UNIT_OPTIONS.map((option) => ({
                  ...option,
                  art: (
                    <MaterialCommunityIcons
                      name={option.value === 'kg' ? 'weight-kilogram' : 'weight-pound'}
                      size={22}
                      color={colors.textSecondary}
                    />
                  ),
                }))}
                isSelected={(value) => draft.weightUnitChosen && draft.weightUnit === value}
                onPress={(weightUnit) => choose({ weightUnit, weightUnitChosen: true })}
              />
            </>
          ) : null}

          {step === 'weight' ? (
            <>
              <Text style={styles.stepTitle}>What&apos;s your weight?</Text>
              <Text style={styles.stepExplanation}>Used for your protein and calorie targets.</Text>
              <WeightField
                testID="onboarding-step-weight"
                unit={draft.weightUnit}
                weightKg={draft.weightValue}
                onChangeUnit={(weightUnit) => updateDraft({ weightUnit })}
                onChangeWeightKg={(weightValue) => updateDraft({ weightValue })}
              />
            </>
          ) : null}

          {step === 'height' ? (
            <>
              <Text style={styles.stepTitle}>What&apos;s your height?</Text>
              <Text style={styles.stepExplanation}>
                Used with your weight for your calorie targets.
              </Text>
              <View style={styles.wheels}>
                <HeightWheelPicker
                  testID="onboarding-step-height"
                  unit={draft.heightUnit}
                  heightCm={draft.heightValue ?? 170}
                  onChangeUnit={(heightUnit) => updateDraft({ heightUnit })}
                  onChangeHeightCm={(heightValue) => updateDraft({ heightValue })}
                />
              </View>
            </>
          ) : null}

          {step === 'fitnessGoal' ? (
            <>
              <Text style={styles.stepTitle}>What are your fitness goals?</Text>
              {/* The very first screen: what's ahead, and that nothing here is final. */}
              <Text testID="onboarding-intro" style={styles.stepExplanation}>
                A few quick questions to set Progresso up around you. You can change any answer
                later in Settings.
              </Text>
              <Text style={styles.stepExplanation}>
                Pick up to {MAX_FITNESS_GOALS} -- they shape what Progresso suggests.
                {draft.fitnessGoals.length > 0
                  ? ` ${draft.fitnessGoals.length} of ${MAX_FITNESS_GOALS} picked.`
                  : ''}
              </Text>
              <GoalSelector
                testID="onboarding-step-fitness-goal"
                value={draft.fitnessGoals}
                onChange={(fitnessGoals) => updateDraft({ fitnessGoals })}
                max={MAX_FITNESS_GOALS}
              />
            </>
          ) : null}

          {step === 'trainingPriorities' ? (
            <>
              <Text style={styles.stepTitle}>What would you like to prioritize in the gym?</Text>
              <Text style={styles.stepExplanation}>
                Pick up to {MAX_PRIORITIES}. These get extra attention in the programs we suggest --
                you&apos;ll still train everything.
              </Text>
              <PriorityTiles
                testID="onboarding-step-training-priorities"
                tilePrefix="onboarding-priority"
                value={draft.trainingPriorities}
                onChange={(trainingPriorities) =>
                  updateDraft({ trainingPriorities, prioritiesSkipped: false })
                }
              />
              <View style={styles.footer}>
                <TextButton
                  testID="onboarding-skip-training-priorities"
                  label="Skip for now"
                  onPress={() => {
                    updateDraft({ trainingPriorities: [], prioritiesSkipped: true });
                    advance();
                  }}
                />
              </View>
            </>
          ) : null}

          {step === 'trainingComfort' ? (
            <>
              <Text style={styles.stepTitle}>{QUESTION_TEXT.trainingComfort.title}</Text>
              <Text style={styles.stepExplanation}>{QUESTION_TEXT.trainingComfort.line}</Text>
              <TrainingComfortSelector
                testID="onboarding-step-training-comfort"
                value={draft.trainingComfort}
                onChange={(trainingComfort) => choose({ trainingComfort })}
              />
            </>
          ) : null}

          {step === 'workoutFrequency' ? (
            <>
              <Text style={styles.stepTitle}>{QUESTION_TEXT.workoutFrequency.title}</Text>
              <Text style={styles.stepExplanation}>{QUESTION_TEXT.workoutFrequency.line}</Text>
              <OnboardingAnswers
                testID="onboarding-step-workout-frequency"
                answerPrefix="onboarding-frequency"
                options={WORKOUT_FREQUENCY_OPTIONS.map((option) => ({
                  ...option,
                  unit: 'days',
                }))}
                isSelected={(value) => draft.workoutFrequencyDays === value}
                onPress={(workoutFrequencyDays) => choose({ workoutFrequencyDays })}
              />
            </>
          ) : null}

          {step === 'averageWorkoutLength' ? (
            <>
              <Text style={styles.stepTitle}>{QUESTION_TEXT.averageWorkoutLength.title}</Text>
              <Text style={styles.stepExplanation}>{QUESTION_TEXT.averageWorkoutLength.line}</Text>
              <OnboardingAnswers
                testID="onboarding-step-average-workout-length"
                answerPrefix="onboarding-workout-length"
                options={AVERAGE_WORKOUT_LENGTH_OPTIONS.map((option) => ({
                  ...option,
                  unit: 'minutes',
                }))}
                isSelected={(value) => draft.averageWorkoutLength === value}
                onPress={(averageWorkoutLength) => choose({ averageWorkoutLength })}
              />
            </>
          ) : null}

          {step === 'equipmentAccess' ? (
            <>
              <Text style={styles.stepTitle}>Where do you train?</Text>
              <Text style={styles.stepExplanation}>
                So the programs we suggest fit what you have.
              </Text>
              <View testID="onboarding-step-equipment-access">
                {EQUIPMENT_ACCESS_OPTIONS.map((option, index) => (
                  <AnswerRow
                    key={option.value}
                    testID={`onboarding-equipment-${option.value}`}
                    first={index === 0}
                    edge={spacing.lg}
                    glyph={option.icon}
                    title={option.label}
                    description={option.description}
                    selected={draft.equipmentAccess === option.value}
                    onPress={() =>
                      choose({ equipmentAccess: option.value, equipmentSkipped: false })
                    }
                  />
                ))}
              </View>
              <View style={styles.footer}>
                <TextButton
                  testID="onboarding-skip-equipment-access"
                  label="Skip for now"
                  onPress={() => {
                    updateDraft({ equipmentAccess: null, equipmentSkipped: true });
                    advance();
                  }}
                />
              </View>
            </>
          ) : null}

          {step === 'membership' ? (
            <>
              <Text style={styles.stepTitle}>Choose your membership</Text>
              <Text style={styles.stepExplanation}>
                It decides what Progresso shows you: workouts, food tracking, coaching. All free for
                now -- change it any time in Settings.
              </Text>
              <MembershipChoices
                testID="onboarding-step-membership"
                value={draft.membershipTier}
                onChoose={(membershipTier) => choose({ membershipTier })}
              />
            </>
          ) : null}

          {step === 'activityLevel' ? (
            <>
              <Text style={styles.stepTitle}>How active are you?</Text>
              <Text style={styles.stepExplanation}>
                On a typical day, counting your workouts. It sets your daily calories.
              </Text>
              <View testID="onboarding-step-activity-level">
                {ACTIVITY_LEVELS.map((option, index) => {
                  const guide = ACTIVITY_GUIDES[option.value];
                  return (
                    <AnswerRow
                      key={option.value}
                      testID={`onboarding-activity-${option.value}`}
                      first={index === 0}
                      edge={spacing.lg}
                      glyph={guide.icon}
                      title={option.label}
                      pill={guide.steps}
                      description={guide.examples}
                      selected={draft.activityLevel === option.value}
                      onPress={() => choose({ activityLevel: option.value })}
                    />
                  );
                })}
              </View>
            </>
          ) : null}

          {step === 'nutritionTargets' ? (
            <>
              <Text style={styles.stepTitle}>Your daily targets</Text>
              <Text style={styles.stepExplanation}>
                Worked out from your answers. Change any of them, or set them later.
              </Text>
              <NutritionTargetsStep
                testID="onboarding-step-nutrition-targets"
                gender={draft.gender}
                birthday={draft.birthday}
                weightKg={draft.weightValue}
                heightCm={draft.heightValue}
                activityLevel={draft.activityLevel}
                fitnessGoals={draft.fitnessGoals}
                value={draft.nutritionTargets}
                onUse={(nutritionTargets) => {
                  updateDraft({ nutritionTargets, skippedNutritionTargets: false });
                  advance();
                }}
                onSkip={() => {
                  updateDraft({ nutritionTargets: null, skippedNutritionTargets: true });
                  advance();
                }}
              />
            </>
          ) : null}

          {step === 'howItWorks' ? (
            <HowItWorksStep
              nutrition={nutrition}
              coaching={includesTrainerMode(draft.membershipTier ?? 'workouts')}
            />
          ) : null}

          {step === 'workoutSplit' ? (
            <WorkoutSplitStep
              draft={draft}
              onChange={updateDraft}
              onAnswer={answer}
              onDone={advance}
            />
          ) : null}

          {step === 'emailPreference' ? (
            <>
              <Text style={styles.stepTitle}>Would you like to receive emails from Progresso?</Text>
              <Text style={styles.stepExplanation}>
                If you&apos;d like to hear from us by email. You can change this any time in
                Settings.
              </Text>
              <OnboardingAnswers
                testID="onboarding-step-email-preference"
                answerPrefix="onboarding-email"
                options={[
                  { value: 'yes', label: 'Yes, please', icon: 'mail' },
                  { value: 'no', label: 'No, thanks', icon: 'x' },
                ]}
                isSelected={(value) =>
                  draft.emailOptIn !== null && draft.emailOptIn === (value === 'yes')
                }
                onPress={(value) => choose({ emailOptIn: value === 'yes' })}
              />
            </>
          ) : null}

          {step === 'pushNotifications' ? <NotificationsAsk onAnswer={answer} /> : null}

          {step === 'healthDevices' ? (
            <>
              <Text style={styles.stepTitle}>Do you use a fitness tracker?</Text>
              <Text style={styles.stepExplanation}>
                Pick everything you have, so Health shows only what your devices measure.
              </Text>
              <View testID="onboarding-step-health-devices">
                <DeviceChoices
                  chosen={draft.healthDevices ? fromStoredDevices(draft.healthDevices) : NO_DEVICES}
                  none={draft.healthDevices?.[0] === 'none'}
                  accent={accent.accent}
                  onChange={({ chosen, none }) => {
                    const devices = toStoredDevices(none ? NO_DEVICES : chosen);
                    updateDraft({
                      healthDevices: none || devices[0] !== 'none' ? devices : null,
                      healthDevicesSkipped: false,
                    });
                  }}
                />
              </View>
              <View style={styles.footer}>
                <TextButton
                  testID="onboarding-skip-health-devices"
                  label="Skip for now"
                  onPress={() => {
                    updateDraft({ healthDevices: null, healthDevicesSkipped: true });
                    advance();
                  }}
                />
              </View>
            </>
          ) : null}

          {step === 'appleHealth' ? <AppleHealthAsk onAnswer={answer} /> : null}

          {step === 'trainerCode' ? (
            <TrainerCodeStep code={draft.trainerCode} onChange={updateDraft} onAnswer={answer} />
          ) : null}

          {step === 'summary' ? (
            <>
              <Text style={styles.stepTitle}>Your plan is ready</Text>
              <Text style={styles.stepExplanation}>
                Here&apos;s what you chose. Tap any of it to change it.
              </Text>
              <PlanSummary
                testID="onboarding-step-summary"
                draft={draft}
                onEdit={editFromSummary}
              />
            </>
          ) : null}

          {step === 'createAccount' ? (
            account.confirmationSent ? (
              <CheckYourEmail email={account.confirmationEmail} onSignIn={onSwitchToSignIn} />
            ) : (
              <>
                <Text style={styles.stepTitle}>Create your account</Text>
                <Text style={styles.stepExplanation}>
                  Last step -- this saves everything you just answered.
                </Text>
                <CreateAccountStep
                  testID="onboarding-step-create-account"
                  country={draft.country}
                  submitting={account.saving}
                  error={account.error}
                  onSubmit={account.createAccount}
                  onGoogleSignUp={account.googleSignUp}
                  googleSubmitting={account.googleSubmitting}
                />
              </>
            )
          ) : null}
        </View>
      </QuestionSlide>

      {showContinue ? (
        <View style={styles.footer}>
          {step === 'summary' && planBuilt ? (
            <Glow color={accent.accent} testID="onboarding-looks-good-glow">
              {continueButton}
            </Glow>
          ) : (
            continueButton
          )}
        </View>
      ) : null}

      {stepIndex === 0 ? (
        <View style={styles.footer}>
          <TextButton
            testID="onboarding-switch-to-sign-in"
            label="Already have an account? Sign In"
            onPress={onSwitchToSignIn}
          />
        </View>
      ) : null}
    </>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {intro !== 'showing' ? (
        // A swipe right goes back a question, wherever Back is offered.
        <SwipeBack onBack={stepIndex > 0 ? goBackStep : null} testID="onboarding-swipe">
          <KeyboardAvoidingView
            style={styles.keyboardAvoiding}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {isNoScrollStep ? (
              <View style={styles.scrollContent}>{content}</View>
            ) : (
              <ScrollView
                keyboardDismissMode="on-drag"
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                testID="onboarding-scroll"
              >
                {content}
              </ScrollView>
            )}
          </KeyboardAvoidingView>
        </SwipeBack>
      ) : null}
      {intro !== 'done' ? (
        <GetStartedIntro
          returning={resumed}
          onReveal={() => setIntro((current) => (current === 'showing' ? 'opening' : current))}
          onFinish={() => setIntro('done')}
        />
      ) : null}
    </View>
  );
}
