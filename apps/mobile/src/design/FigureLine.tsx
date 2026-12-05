import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { Text } from './Text';
import { colors, fonts, typeScale } from './theme';

/**
 * A figure inside a line of words (Meet Day): mono, in ink, the line's own size -- each of a
 * FigureLine's figures, and every other line with a figure in it ("trained this week · 7
 * workouts", "1h 15m · 3 exercises").
 */
export const inlineFigure: TextStyle = {
  fontFamily: fonts.mono,
  color: colors.textPrimary,
};

export interface LineFigure {
  /** Already formatted ("1,204", "48.2 km", "3 of 7"), set in mono. */
  value: string;
  /** What it counts, after it ("sets", "a day on average"); none where the value says it. */
  words?: string;
  testID?: string;
}

/**
 * A few figures as one line of words (Meet Day -- Feed's workout rows' "1h 15m · 3 exercises · 12
 * sets"): each figure in mono, in ink, its words after it in the line's quieter colour, the figures
 * apart by " · ". It's what a page's big figure has under it in place of a strip of columns
 * (Harbir's no-AI-slop critique, 2026-12-05: the big figure over a row of stat columns on every
 * summary was the dashboard template), so the page goes straight on to its own marks -- its bars,
 * its records. VoiceOver reads it as the line it is.
 */
export function FigureLine({
  figures,
  testID,
  style,
}: {
  figures: readonly LineFigure[];
  testID?: string;
  style?: StyleProp<TextStyle>;
}) {
  if (figures.length === 0) return null;
  return (
    <Text testID={testID} style={[styles.line, style]}>
      {figures.map((figure, index) => (
        <Text key={figure.testID ?? `${index}`} testID={figure.testID}>
          {index > 0 ? ' · ' : ''}
          <Text style={styles.figure}>{figure.value}</Text>
          {figure.words ? ` ${figure.words}` : ''}
        </Text>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  figure: inlineFigure,
});
