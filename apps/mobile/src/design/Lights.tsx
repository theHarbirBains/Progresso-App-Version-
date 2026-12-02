import { StyleSheet, View } from 'react-native';
import { colors } from './theme';

const SIZE = 6;
const GAP = 3;

/**
 * The judges' three lights (Meet Day's signature mark): three chalk dots that mean a set or a
 * workout counted, three hollow rings that mean planned and not yet done. Chalk appears nowhere
 * else as a mark, so the lights stay unmistakable -- and they read by shape and count, not colour.
 * VoiceOver hears "Done" or "Not done", never three images.
 */
export function Lights({
  done,
  testID,
  accessibilityLabel,
}: {
  done: boolean;
  testID?: string;
  /** Defaults to "Done" / "Not done". */
  accessibilityLabel?: string;
}) {
  return (
    <View
      testID={testID}
      style={styles.row}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? (done ? 'Done' : 'Not done')}
    >
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.light, done ? styles.on : styles.off]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
  },
  light: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
  },
  on: {
    backgroundColor: colors.chalk,
  },
  off: {
    borderWidth: 1.25,
    borderColor: colors.textMuted,
  },
});
