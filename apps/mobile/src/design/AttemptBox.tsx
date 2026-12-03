import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, radii, typeScale } from './theme';

/**
 * A planned set as an attempt box (Meet Day): last time's figure faint inside until today's is
 * done. 6pt corners, a hairline edge, the ground's fill; done, it fills with the raised surface
 * and its figure in full ink. The figure is mono, and shrinks to fit rather than wrap.
 */
export function AttemptBox({
  value,
  done = false,
  testID,
}: {
  /** The figure inside -- last time's ("100×8"), or today's once done; nothing for an empty box. */
  value?: string | null;
  done?: boolean;
  testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.box, done && styles.done]}>
      {value ? (
        <Text
          style={[styles.value, done && styles.doneValue]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {value}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minWidth: 40,
    height: 28,
    paddingHorizontal: 4,
    borderRadius: radii.sm - 2,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  done: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.hairlineStrong,
  },
  value: {
    ...typeScale.figureS,
    fontSize: 10.5,
    lineHeight: 14,
    color: colors.textMuted,
  },
  doneValue: {
    color: colors.textPrimary,
  },
});
