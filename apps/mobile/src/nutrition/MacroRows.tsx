import { StyleSheet, View } from 'react-native';
import { AnimatedBar } from '../design/AnimatedBar';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { wholeFigure } from './wholeFigures';

export type MacroKey = 'protein' | 'carbs' | 'fat';

export interface MacroFigure {
  key: MacroKey;
  label: string;
  /** Grams eaten -- or, on Progress, eaten a day on average. */
  consumed: number;
  /** The daily target in grams; null with none. */
  goal: number | null;
}

interface Props {
  macros: MacroFigure[];
  accentColor: string;
  /** Put before each figure's testIDs: "protein-row" becomes "progress-nutrition-protein-row". */
  testIDPrefix?: string;
  /** Read out after each figure: "a day on average". */
  spokenSuffix?: string;
  /** A bar just reached its target: the soft tick that goes with its light. */
  onLit?: () => void;
  /** What the figures measure (the day shown): a new one moves the bars without the tick. */
  resetKey?: string;
}

/**
 * Protein, carbs and fat as three figures side by side (Meet Day) -- the Nutrition screen's hero,
 * and Progress's average day: each its name, its grams in mono against "/180 g", and a thin bar of
 * the way there in the accent, never past full, that lights up in chalk once the target is
 * reached. With no target, no "/ target" and no bar.
 */
export function MacroRows({
  macros,
  accentColor,
  testIDPrefix = '',
  spokenSuffix,
  onLit,
  resetKey,
}: Props) {
  return (
    <View style={styles.strip}>
      {macros.map((macro) => {
        const fraction =
          macro.goal !== null && macro.goal > 0 ? Math.min(macro.consumed / macro.goal, 1) : 0;
        const reached = macro.goal !== null && macro.goal > 0 && macro.consumed >= macro.goal;
        const spoken =
          macro.goal !== null
            ? `${macro.label}, ${wholeFigure(macro.consumed)} of ${wholeFigure(macro.goal)} grams`
            : `${macro.label}, ${wholeFigure(macro.consumed)} grams`;
        return (
          <View
            key={macro.key}
            testID={`${testIDPrefix}${macro.key}-row`}
            style={styles.figure}
            accessible
            accessibilityLabel={spokenSuffix ? `${spoken} ${spokenSuffix}` : spoken}
          >
            <Text style={styles.label}>{macro.label}</Text>
            <Text
              style={styles.line}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              <Text testID={`${testIDPrefix}${macro.key}-consumed`} style={styles.value}>
                {wholeFigure(macro.consumed)}
              </Text>
              {macro.goal !== null ? (
                <Text testID={`${testIDPrefix}${macro.key}-goal`} style={styles.goal}>
                  /{wholeFigure(macro.goal)} g
                </Text>
              ) : (
                <Text style={styles.goal}> g</Text>
              )}
            </Text>
            {macro.goal !== null ? (
              <AnimatedBar
                testID={`${testIDPrefix}${macro.key}-bar`}
                fraction={fraction}
                color={accentColor}
                lit={reached}
                onLit={onLit}
                resetKey={resetKey}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  figure: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  label: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  line: {
    marginTop: -2,
  },
  value: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  goal: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
});
