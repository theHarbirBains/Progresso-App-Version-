import { StyleSheet, View } from 'react-native';
import { addDays } from '../lib/dayKey';
import { sundayOf } from '../progress/trainingOverTime';
import { useAppTheme } from '../theme/appThemeContext';
import { Text } from './Text';
import { colors, fonts, spacing, typeScale } from './theme';

// Each day's letter, by its day of the week (Sunday first).
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY = 38;

/**
 * A week as a calendar's week row (Harbir's ask, 2026-12-05: "a better way to display the days a
 * client has trained"): seven days across the page, each day's letter over its date in a circle --
 * filled with the accent on a day they finished a workout, ringed in the accent for today, faint
 * for the days still to come. VoiceOver hears `spoken` (the days trained). A client's page has
 * trainer mode's Sunday-to-Saturday week; Progress's This Week its own Monday-to-Sunday one.
 */
export function WeekStrip({
  week,
  now = new Date(),
  weekStart,
  spoken,
  testID,
}: {
  /** The week's seven days, from its first: whether they trained that day. */
  week: readonly boolean[];
  now?: Date;
  /** The week's first day; this week's Sunday unless given. */
  weekStart?: Date;
  /** What VoiceOver hears: the days trained. */
  spoken: string;
  testID?: string;
}) {
  const { accent, onAccent } = useAppTheme().accent;
  const first = weekStart ?? sundayOf(now);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return (
    <View testID={testID} style={styles.row} accessible accessibilityLabel={spoken}>
      {week.map((_, i) => {
        const day = addDays(first, i);
        const letter = LETTERS[day.getDay()];
        const date = day.getDate();
        const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
        const trained = week[i] === true;
        const isToday = dayStart === todayStart;
        const ahead = dayStart > todayStart;
        return (
          <View key={i} style={styles.day}>
            <Text style={[styles.letter, isToday && { color: accent }]}>{letter}</Text>
            <View
              testID={testID ? `${testID}-${i}${trained ? '-trained' : ''}` : undefined}
              style={[
                styles.circle,
                trained && { backgroundColor: accent },
                !trained && isToday && { borderColor: accent, borderWidth: 1.5 },
                !trained && !isToday && !ahead && styles.missed,
              ]}
            >
              <Text
                style={[
                  styles.date,
                  trained && { color: onAccent, fontFamily: fonts.monoBold },
                  ahead && styles.ahead,
                ]}
              >
                {date}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  letter: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  circle: {
    width: DAY,
    height: DAY,
    borderRadius: DAY / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missed: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  date: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  ahead: {
    color: colors.textMuted,
    opacity: 0.6,
  },
});
