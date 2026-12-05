import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import { addDays } from '../lib/dayKey';
import { sundayOf } from '../progress/trainingOverTime';
import { useAppTheme } from '../theme/appThemeContext';
import { weekSpoken } from './clientTraining';

// Trainer mode's week runs Sunday to Saturday (Harbir's call, 2026-12-05).
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY = 38;

/**
 * A client's week as a calendar's week row (Harbir's ask, 2026-12-05: "a better way to display the
 * days a client has trained"): Sunday to Saturday across the page, each day's letter over its date
 * in a circle -- filled with the accent on a day they finished a workout, ringed in the accent for
 * today, faint for the days still to come. VoiceOver hears the days trained.
 */
export function WeekStrip({
  week,
  now = new Date(),
  testID,
}: {
  /** Sunday to Saturday: whether they trained that day. */
  week: readonly boolean[];
  now?: Date;
  testID?: string;
}) {
  const { accent, onAccent } = useAppTheme().accent;
  const sunday = sundayOf(now);
  const today = now.getDay();
  return (
    <View testID={testID} style={styles.row} accessible accessibilityLabel={weekSpoken(week)}>
      {LETTERS.map((letter, i) => {
        const date = addDays(sunday, i).getDate();
        const trained = week[i] === true;
        const isToday = i === today;
        const ahead = i > today;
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
