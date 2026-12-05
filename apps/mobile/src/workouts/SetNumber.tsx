import { Feather } from '@expo/vector-icons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MENU_PRESS_MS, showItemMenu, type MenuAction } from '../design/itemMenu';
import { Text } from '../design/Text';
import { colors, radii, typeScale } from '../design/theme';
import { liveWorkoutStyles } from '../screens/liveWorkoutStyles';
import { withAlpha } from '../theme/accentColor';

interface Props {
  index: number;
  /** A warm-up set: shown as "W", counted toward nothing. */
  warmup?: boolean;
  /** A drop set under set `index`: shown as an arrow turning in under it, never tapped. */
  drop?: boolean;
  /** Marks or unmarks the set as a warm-up; without it the number is plain text. */
  onToggleWarmup?: () => void;
  /** Takes the set away, as swiping its row does (its Undo with it, where it has one). */
  onRemove?: () => void;
  accentColor: string;
  testID?: string;
}

/**
 * A set's number at the start of its row. In a live workout it's also how a set is marked a
 * warm-up: tapped, it turns into a small "W" on a soft tint of the accent -- quiet, but clear at a
 * glance -- and tapped again it's a working set. A faint ring shows it can be tapped. Held, its
 * row's actions in iPhone's own menu: warm-up or working set, and Remove (as a swipe does).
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
  const menu = (actions: MenuAction[]) => () =>
    showItemMenu({ title: drop ? `Drop set, set ${index}` : `Set ${index}`, actions });
  const removeAction: MenuAction[] = onRemove
    ? [{ label: drop ? 'Remove Drop' : 'Remove Set', destructive: true, onPress: onRemove }]
    : [];
  // A drop is part of the set above it: an arrow turning in under that set, in the accent, where a
  // number would be -- it has none of its own.
  if (drop) {
    return (
      <TouchableOpacity
        testID={testID ? `${testID}-drop` : undefined}
        style={styles.slot}
        disabled={!onRemove}
        onLongPress={onRemove ? menu(removeAction) : undefined}
        delayLongPress={MENU_PRESS_MS}
        activeOpacity={1}
        accessible
        accessibilityLabel={`Drop set, set ${index}`}
      >
        <Feather name="corner-down-right" size={16} color={accentColor} style={styles.dropGlyph} />
      </TouchableOpacity>
    );
  }
  if (!onToggleWarmup) return <Text style={liveWorkoutStyles.setIndex}>{index}</Text>;
  return (
    <TouchableOpacity
      testID={testID ? `${testID}-number` : undefined}
      onPress={onToggleWarmup}
      onLongPress={menu([
        { label: warmup ? 'Make Working Set' : 'Mark as Warm-up', onPress: onToggleWarmup },
        ...removeAction,
      ])}
      delayLongPress={MENU_PRESS_MS}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: warmup }}
      accessibilityLabel={warmup ? `Set ${index}, warm-up` : `Set ${index}`}
      accessibilityHint={warmup ? 'Makes it a working set' : 'Marks it as a warm-up'}
      style={styles.slot}
    >
      <View
        style={[
          styles.chip,
          warmup
            ? {
                backgroundColor: withAlpha(accentColor, 0.16),
                borderColor: withAlpha(accentColor, 0.45),
              }
            : styles.plain,
        ]}
      >
        <Text style={[styles.label, warmup && { color: accentColor }]}>{warmup ? 'W' : index}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  slot: {
    width: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  chip: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 4,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plain: {
    borderColor: colors.border,
  },
  // Lined up under the set's number above it.
  dropGlyph: {
    marginLeft: 4,
  },
  label: {
    ...typeScale.statSmall,
    fontSize: 13,
    color: colors.textSecondary,
  },
});
