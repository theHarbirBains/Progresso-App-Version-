import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { showItemMenu, type MenuAction } from '../design/itemMenu';
import { Press } from '../design/Press';
import { Text } from '../design/Text';
import { colors, radii, typeScale } from '../design/theme';
import { liveWorkoutStyles, SET_NUMBER_WIDTH } from '../screens/liveWorkoutStyles';
import { withAlpha } from '../theme/accentColor';

interface Props {
  index: number;
  /** A warm-up set: shown as "W", counted toward nothing. */
  warmup?: boolean;
  /** A drop set under set `index`: shown as an arrow turning in under it. */
  drop?: boolean;
  /** Marks or unmarks the set as a warm-up; without it the number is plain text. */
  onToggleWarmup?: () => void;
  /** Takes the set away, as swiping its row does (its Undo with it, where it has one). */
  onRemove?: () => void;
  accentColor: string;
  testID?: string;
}

/**
 * A set's number at the start of its row -- and the set's own button (Harbir's pick, 2026-12-05,
 * so a warm-up is plainly a tap away): a small key with the number and a down-arrow, which a tap
 * (or a hold) opens to iPhone's own menu -- Mark as Warm-up or Make Working Set, and Remove Set, as
 * a swipe does. A warm-up's key is a "W" on a soft tint of the accent. A drop has an arrow turning
 * in under its set in place of a number, its menu just Remove Drop.
 */
export function SetNumber({
  index,
  warmup = false,
  drop = false,
  onToggleWarmup,
  onRemove,
  accentColor,
  testID,
}: Props) {
  const open = (actions: MenuAction[]) => () =>
    showItemMenu({ title: drop ? `Drop set, set ${index}` : `Set ${index}`, actions });
  const removeAction: MenuAction[] = onRemove
    ? [{ label: drop ? 'Remove Drop' : 'Remove Set', destructive: true, onPress: onRemove }]
    : [];
  // A drop is part of the set above it: an arrow turning in under that set, in the accent, where a
  // number would be -- it has none of its own.
  if (drop) {
    const menu = onRemove ? open(removeAction) : undefined;
    return (
      <Press
        testID={testID ? `${testID}-drop` : undefined}
        style={styles.slot}
        disabled={!menu}
        onPress={menu}
        onLongPress={menu}
        hitSlop={8}
        accessibilityRole={menu ? 'button' : undefined}
        accessibilityLabel={`Drop set, set ${index}`}
        accessibilityHint={menu ? 'Opens its options' : undefined}
      >
        <Feather name="corner-down-right" size={16} color={accentColor} style={styles.dropGlyph} />
      </Press>
    );
  }
  if (!onToggleWarmup) return <Text style={liveWorkoutStyles.setIndex}>{index}</Text>;
  const menu = open([
    { label: warmup ? 'Make Working Set' : 'Mark as Warm-up', onPress: onToggleWarmup },
    ...removeAction,
  ]);
  const ink = warmup ? accentColor : colors.textPrimary;
  return (
    <Press
      testID={testID ? `${testID}-number` : undefined}
      onPress={menu}
      onLongPress={menu}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={warmup ? `Set ${index}, warm-up` : `Set ${index}`}
      accessibilityHint="Opens its options: warm-up or working set, and remove"
      style={styles.slot}
    >
      <View
        style={[
          styles.key,
          warmup
            ? {
                backgroundColor: withAlpha(accentColor, 0.16),
                borderColor: withAlpha(accentColor, 0.45),
              }
            : styles.plain,
        ]}
      >
        <Text style={[styles.label, { color: ink }]}>{warmup ? 'W' : index}</Text>
        <Feather
          name="chevron-down"
          size={11}
          color={warmup ? accentColor : colors.textMuted}
          style={styles.chevron}
        />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  slot: {
    width: SET_NUMBER_WIDTH,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  // The set's key: a small raised button, the number and its down-arrow.
  key: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 28,
    paddingLeft: 7,
    paddingRight: 4,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  plain: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.hairlineStrong,
  },
  // Lined up under the set's number above it.
  dropGlyph: {
    marginLeft: 6,
  },
  label: {
    ...typeScale.figureM,
    fontSize: 13,
  },
  chevron: {
    marginLeft: 1,
  },
});
