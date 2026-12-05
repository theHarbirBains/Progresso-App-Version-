import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, typeScale } from '../design/theme';

export interface CenteredFigure {
  value: string;
  label: string;
  /** What VoiceOver hears; defaults to the value and its label. */
  spoken?: string;
  testID?: string;
}

/**
 * The Trainer Workspace's figures across the page, each centred in its column on a hairline
 * divider (Harbir's ask, 2026-12-05: centre things rather than push them left) -- the trainer's
 * pages' answer to StatStrip, which sits left as the rest of the app's pages do.
 */
export function CenteredFigures({
  figures,
  testID,
}: {
  figures: readonly CenteredFigure[];
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.row}>
      {figures.map((figure, index) => (
        <View
          key={figure.testID ?? figure.label}
          testID={figure.testID}
          style={[styles.figure, index > 0 && styles.divided]}
          accessible
          accessibilityLabel={figure.spoken ?? `${figure.value} ${figure.label}`}
        >
          <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {figure.value}
          </Text>
          <Text style={styles.label} numberOfLines={2}>
            {figure.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  figure: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  divided: {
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
    textAlign: 'center',
  },
});
