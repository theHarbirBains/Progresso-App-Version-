import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { weekSpoken } from './clientTraining';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * A client's week, Monday to Sunday, as lights (Meet Day's mark for something that counted): a
 * chalk dot for a day they finished a workout, a hollow ring for one they didn't, today ringed in
 * the accent and the days still to come fainter. `labelled` puts each day's letter under its
 * light (a client's page); a roster row is just the lights. VoiceOver hears the days trained.
 */
export function WeekLights({
  week,
  today,
  labelled = false,
  testID,
}: {
  week: readonly boolean[];
  /** Today's place in the week, Monday 0 -- the days after it are still to come. */
  today: number;
  labelled?: boolean;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  const size = labelled ? 12 : 7;
  return (
    <View
      testID={testID}
      style={[styles.row, labelled && styles.rowLabelled]}
      accessible
      accessibilityLabel={weekSpoken(week)}
    >
      {LETTERS.map((letter, i) => {
        const lit = week[i] === true;
        const ahead = i > today;
        return (
          <View key={i} style={labelled ? styles.day : undefined}>
            <View
              testID={testID ? `${testID}-${i}${lit ? '-lit' : ''}` : undefined}
              style={[
                { width: size, height: size, borderRadius: size / 2 },
                lit ? styles.lit : styles.unlit,
                i === today && { borderColor: accent, borderWidth: lit ? 1.5 : 1.25 },
                ahead && styles.ahead,
              ]}
            />
            {labelled ? (
              <Text style={[styles.letter, i === today && { color: accent }]}>{letter}</Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowLabelled: {
    gap: spacing.md,
  },
  day: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  lit: {
    backgroundColor: colors.chalk,
  },
  unlit: {
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  ahead: {
    opacity: 0.45,
  },
  letter: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
});
