import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { RollingNumber } from './RollingNumber';
import { Text } from './Text';
import { colors, spacing, typeScale } from './theme';

export interface StripFigure {
  /** Already formatted ("12", "2,140", "5 of 6"), set in mono. */
  value: string;
  /** What it is, in a word or two, under it. */
  label: string;
  /** What VoiceOver says, where the figure alone wouldn't read well ("9 of 14 muscles"). */
  accessibilityLabel?: string;
  testID?: string;
  /** The figure's own text, for a screen that needs to read it alone. */
  valueTestID?: string;
}

/**
 * Meet Day's StatStrip: a few figures side by side in aligned columns, each its mono figure over
 * its words, divided by hairlines -- never tiles. It sits under a screen's one hero figure
 * (`HeroFigure`), or on its own. Each column reads to VoiceOver as one line.
 */
export function StatStrip({ figures, testID }: { figures: StripFigure[]; testID?: string }) {
  return (
    <View testID={testID} style={styles.strip}>
      {figures.map((figure, index) => (
        <View
          key={figure.testID ?? figure.label}
          testID={figure.testID}
          style={[styles.figure, index > 0 && styles.divided]}
          accessible
          accessibilityLabel={figure.accessibilityLabel ?? `${figure.value} ${figure.label}`}
        >
          <Text
            testID={figure.valueTestID}
            style={styles.value}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {figure.value}
          </Text>
          <Text style={styles.label}>{figure.label}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The one figure a screen leads with (Meet Day's `figureHero`): the number, an optional quieter
 * tail to it (" of 4"), and its words under it. Something beside it (a week's arrows) sits to its
 * right. With `accessibilityLabel`, the figure and its words read to VoiceOver as that one line.
 */
export function HeroFigure({
  value,
  tail,
  label,
  beside,
  accessibilityLabel,
  roll = false,
  testID,
}: {
  value: string;
  tail?: string;
  label: ReactNode;
  beside?: ReactNode;
  accessibilityLabel?: string;
  /** Its digits roll into place as it first shows (RollingNumber) -- Health's load-in. */
  roll?: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.heroRow}>
      <View
        style={styles.heroText}
        accessible={accessibilityLabel !== undefined}
        accessibilityLabel={accessibilityLabel}
      >
        {roll ? (
          <View style={styles.heroRolling}>
            <RollingNumber testID={testID} value={value} style={styles.hero} />
            {tail ? <Text style={styles.heroTail}>{tail}</Text> : null}
          </View>
        ) : (
          <Text testID={testID} style={styles.hero}>
            {value}
            {tail ? <Text style={styles.heroTail}>{tail}</Text> : null}
          </Text>
        )}
        {typeof label === 'string' ? <Text style={styles.heroLabel}>{label}</Text> : label}
      </View>
      {beside}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  divided: {
    paddingLeft: spacing.md,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.hairline,
  },
  value: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  label: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  heroRolling: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  hero: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  heroTail: {
    ...typeScale.figureM,
    color: colors.textSecondary,
  },
  heroLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
});
