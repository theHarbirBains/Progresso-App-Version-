import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';
import { colors, spacing } from '../design/theme';
import type { ActivityLevel, Gender } from '../lib/api';
import { ACTIVITY_LEVELS } from '../nutrition/calorieEstimationInput';
import { TRAINING_PLACE_OPTIONS, trainingPlaceShown } from '../programs/programs';
import type { TrainingPlace } from '../programs/programTypes';
import { AnswerRow } from './AnswerRow';
import { OnboardingAnswers } from './OnboardingAnswers';
import { ACTIVITY_GUIDES, SEX_OPTIONS } from './onboardingOptions';

// The answers to onboarding's questions that are more than a plain list, drawn the same way in
// onboarding (OnboardingScreen) and when they're asked once the account exists
// (CatchUpQuestionsScreen). Each test id is the caller's, so both keep their own.

/** What is your sex? -- Man or Woman, each with its symbol. */
export function SexAnswers({
  testID,
  answerPrefix,
  value,
  onPick,
}: {
  testID: string;
  answerPrefix: string;
  value: Gender | null;
  onPick: (gender: Gender) => void;
}) {
  return (
    <OnboardingAnswers
      testID={testID}
      answerPrefix={answerPrefix}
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
      isSelected={(option) => value === option}
      onPress={onPick}
    />
  );
}

/** Where do you train? -- Full Gym or Home (Harbir's call, 2026-12-06), with what each means. */
export function EquipmentAnswers({
  testID,
  rowPrefix,
  value,
  onPick,
}: {
  testID: string;
  rowPrefix: string;
  value: TrainingPlace | null;
  onPick: (equipmentAccess: TrainingPlace) => void;
}) {
  return (
    <View testID={testID}>
      {TRAINING_PLACE_OPTIONS.map((option, index) => (
        <AnswerRow
          key={option.value}
          testID={`${rowPrefix}-${option.value}`}
          first={index === 0}
          edge={spacing.lg}
          glyph={option.icon}
          title={option.label}
          description={option.description}
          selected={trainingPlaceShown(value) === option.value}
          onPress={() => onPick(option.value)}
        />
      ))}
    </View>
  );
}

/** How active are you? -- a row a level, its steps a day and what it looks like. */
export function ActivityAnswers({
  testID,
  rowPrefix,
  value,
  onPick,
}: {
  testID: string;
  rowPrefix: string;
  value: ActivityLevel | null;
  onPick: (activityLevel: ActivityLevel) => void;
}) {
  return (
    <View testID={testID}>
      {ACTIVITY_LEVELS.map((option, index) => {
        const guide = ACTIVITY_GUIDES[option.value];
        return (
          <AnswerRow
            key={option.value}
            testID={`${rowPrefix}-${option.value}`}
            first={index === 0}
            edge={spacing.lg}
            glyph={guide.icon}
            title={option.label}
            pill={guide.steps}
            description={guide.examples}
            selected={value === option.value}
            onPress={() => onPick(option.value)}
          />
        );
      })}
    </View>
  );
}

/** Would you like to receive emails from Progresso? -- yes or no. */
export function EmailAnswers({
  testID,
  answerPrefix,
  value,
  onPick,
}: {
  testID: string;
  answerPrefix: string;
  value: boolean | null;
  onPick: (emailOptIn: boolean) => void;
}) {
  return (
    <OnboardingAnswers
      testID={testID}
      answerPrefix={answerPrefix}
      options={[
        { value: 'yes', label: 'Yes, please', icon: 'mail' },
        { value: 'no', label: 'No, thanks', icon: 'x' },
      ]}
      isSelected={(option) => value !== null && value === (option === 'yes')}
      onPress={(option) => onPick(option === 'yes')}
    />
  );
}
