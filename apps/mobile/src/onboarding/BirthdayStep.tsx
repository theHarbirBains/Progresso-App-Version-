import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { ageFromBirthday } from '../nutrition/calorieEstimationInput';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { latestBirthday, MONTH_NAMES } from './dateWheelValues';
import { DateWheelPicker } from './DateWheelPicker';
import { questionText } from './catchUpQuestions';
import { MIN_SIGNUP_AGE } from './onboardingOptions';
import { onboardingStyles as styles } from './onboardingStyles';

/** The birthday wheels' place: a month (0-11), a day and a year. */
export interface WheelDate {
  month: number;
  day: number;
  year: number;
}

/**
 * Onboarding's When's your birthday? -- the wheels, ending on their 13th birthday's date, with
 * the date they give and the age it makes (from the draft's `birthday`) above them.
 */
export function BirthdayStep({
  wheels,
  birthday,
  nutrition,
  heading = true,
  testID = 'onboarding-step-birthday',
  onChange,
}: {
  wheels: WheelDate;
  birthday: string | null;
  /** With Nutrition in the membership, the line says what it's used for. */
  nutrition: boolean;
  /** Its title and line; false where the page shows them itself (CatchUpQuestionsScreen). */
  heading?: boolean;
  testID?: string;
  onChange: (date: WheelDate) => void;
}) {
  const { accent } = useAppTheme();
  const age = birthday ? ageFromBirthday(birthday) : null;
  return (
    <>
      {heading ? (
        <>
          <Text style={styles.stepTitle}>{questionText('birthday', nutrition).title}</Text>
          <Text style={styles.stepExplanation}>{questionText('birthday', nutrition).line}</Text>
        </>
      ) : null}
      <View style={styles.wheels}>
        {/* The date the wheels give, and the age it makes, above them. */}
        <View style={local.birthdayHead}>
          <View style={local.birthdayHeadText}>
            <Text testID="onboarding-birthday-date" style={local.birthdayDate}>
              {MONTH_NAMES[wheels.month]} {wheels.day}, {wheels.year}
            </Text>
          </View>
          {age !== null ? (
            <View
              testID="onboarding-birthday-age"
              style={[local.agePill, { backgroundColor: withAlpha(accent.accent, 0.14) }]}
            >
              <Text style={[local.agePillText, { color: accent.accent }]}>
                <Text style={local.ageFigure}>{age}</Text> years old
              </Text>
            </View>
          ) : null}
        </View>
        <DateWheelPicker
          testID={testID}
          month={wheels.month}
          day={wheels.day}
          year={wheels.year}
          // Nobody younger than 13: the wheels end on their 13th birthday's date.
          latest={latestBirthday(MIN_SIGNUP_AGE)}
          showPreview={false}
          onChange={onChange}
        />
      </View>
    </>
  );
}

const local = StyleSheet.create({
  // The date the wheels give, in Barlow, and the age it makes in a pill, over a hairline.
  birthdayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.lg,
    marginBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineStrong,
  },
  birthdayHeadText: {
    flex: 1,
  },
  birthdayDate: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  agePill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  agePillText: {
    ...typeScale.footnote,
  },
  ageFigure: {
    ...typeScale.figureS,
  },
});
