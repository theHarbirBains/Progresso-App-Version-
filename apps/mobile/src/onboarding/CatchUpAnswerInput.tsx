import { View } from 'react-native';
import { DeviceChoices } from '../health/preview/DeviceChoices';
import { anyDevice, NO_DEVICES } from '../health/preview/healthCatalog';
import type { ProfileResponse } from '../lib/api';
import { PriorityTiles } from '../programs/PriorityChoices';
import { BirthdayStep, type WheelDate } from './BirthdayStep';
import type { CatchUpAnswers, CatchUpQuestion } from './catchUpQuestions';
import { CountryStep } from './CountryStep';
import { toDateStringUTC } from './dateWheelValues';
import { GoalSelector } from './GoalSelector';
import { HeightWheelPicker } from './HeightWheelPicker';
import { OnboardingAnswers } from './OnboardingAnswers';
import {
  AVERAGE_WORKOUT_LENGTH_OPTIONS,
  MAX_FITNESS_GOALS,
  REFERRAL_SOURCE_OPTIONS,
  WORKOUT_FREQUENCY_OPTIONS,
} from './onboardingOptions';
import { onboardingStyles as styles } from './onboardingStyles';
import { ActivityAnswers, EmailAnswers, EquipmentAnswers, SexAnswers } from './QuestionAnswers';
import { TrainingComfortSelector } from './TrainingComfortSelector';
import { WeightField } from './WeightField';

/**
 * One catch-up question's answers (CatchUpQuestionsScreen), drawn as onboarding draws them: a
 * tapped answer goes through `answer` (on to the next question), one that takes more than a tap
 * through `update` (Continue moves on).
 */
export function CatchUpAnswerInput({
  question,
  answers,
  profile,
  nutrition,
  wheels,
  onWheels,
  update,
  answer,
}: {
  question: CatchUpQuestion;
  answers: CatchUpAnswers;
  profile: ProfileResponse | null;
  nutrition: boolean;
  /** The birthday's wheels, where they rest. */
  wheels: WheelDate;
  onWheels: (wheels: WheelDate) => void;
  update: (patch: CatchUpAnswers) => void;
  answer: (patch: CatchUpAnswers) => void;
}) {
  switch (question) {
    case 'fitnessGoal':
      return (
        <GoalSelector
          testID="catch-up-fitness-goal"
          value={answers.fitnessGoals ?? []}
          onChange={(fitnessGoals) => update({ fitnessGoals })}
          max={MAX_FITNESS_GOALS}
        />
      );
    case 'trainingComfort':
      return (
        <TrainingComfortSelector
          testID="catch-up-training-comfort"
          value={answers.trainingComfort ?? null}
          onChange={(trainingComfort) => answer({ trainingComfort })}
        />
      );
    case 'workoutFrequency':
      return (
        <OnboardingAnswers
          testID="catch-up-workout-frequency"
          answerPrefix="catch-up-frequency"
          options={WORKOUT_FREQUENCY_OPTIONS.map((option) => ({ ...option, unit: 'days' }))}
          isSelected={(value) => answers.workoutFrequencyDays === value}
          onPress={(workoutFrequencyDays) => answer({ workoutFrequencyDays })}
        />
      );
    case 'averageWorkoutLength':
      return (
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
      );
    case 'trainingPriorities':
      return (
        <PriorityTiles
          testID="catch-up-training-priorities"
          tilePrefix="catch-up-priority"
          value={answers.trainingPriorities ?? []}
          onChange={(trainingPriorities) => update({ trainingPriorities })}
        />
      );
    case 'equipmentAccess':
      return (
        <EquipmentAnswers
          testID="catch-up-equipment-access"
          rowPrefix="catch-up-equipment"
          value={answers.equipmentAccess ?? null}
          onPick={(equipmentAccess) => answer({ equipmentAccess })}
        />
      );
    case 'country':
      return (
        <CountryStep
          testID="catch-up-country"
          value={answers.country ?? null}
          located={null}
          onChange={(country) => answer({ country })}
        />
      );
    case 'gender':
      return (
        <SexAnswers
          testID="catch-up-gender"
          answerPrefix="catch-up-gender"
          value={answers.gender ?? null}
          onPick={(gender) => answer({ gender })}
        />
      );
    case 'birthday':
      return (
        <BirthdayStep
          testID="catch-up-birthday"
          heading={false}
          wheels={wheels}
          birthday={answers.birthday ?? null}
          nutrition={nutrition}
          onChange={(date) => {
            onWheels(date);
            update({ birthday: toDateStringUTC(date.month, date.day, date.year) });
          }}
        />
      );
    case 'weight':
      return (
        <WeightField
          testID="catch-up-weight"
          unit={answers.weightUnit ?? profile?.weightUnit ?? 'lb'}
          weightKg={answers.weightValue ?? null}
          onChangeUnit={(weightUnit) => update({ weightUnit })}
          onChangeWeightKg={(weightValue) => update({ weightValue: weightValue ?? undefined })}
        />
      );
    case 'height':
      return (
        <View style={styles.wheels}>
          <HeightWheelPicker
            testID="catch-up-height"
            unit={answers.heightUnit ?? profile?.heightUnit ?? 'cm'}
            heightCm={answers.heightValue ?? 170}
            onChangeUnit={(heightUnit) => update({ heightUnit })}
            onChangeHeightCm={(heightValue) => update({ heightValue })}
          />
        </View>
      );
    case 'activityLevel':
      return (
        <ActivityAnswers
          testID="catch-up-activity-level"
          rowPrefix="catch-up-activity"
          value={answers.activityLevel ?? null}
          onPick={(activityLevel) => answer({ activityLevel })}
        />
      );
    case 'emailPreference':
      return (
        <EmailAnswers
          testID="catch-up-email-preference"
          answerPrefix="catch-up-email"
          value={answers.emailOptIn ?? null}
          onPick={(emailOptIn) => answer({ emailOptIn })}
        />
      );
    case 'healthDevices': {
      const devices = answers.healthDevices;
      return (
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
      );
    }
    case 'referralSource':
      return (
        <OnboardingAnswers
          testID="catch-up-referral-source"
          answerPrefix="catch-up-referral-source"
          options={REFERRAL_SOURCE_OPTIONS}
          isSelected={(value) => answers.referralSource === value}
          onPress={(referralSource) => answer({ referralSource })}
        />
      );
  }
}
