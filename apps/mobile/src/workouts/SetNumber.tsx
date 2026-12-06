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
 * A set's number at the start of its row -- and the set's own key. **A tap marks it a warm-up, or
 * back to a working set** (Harbir, 2026-12-05: the boxed number with its down-arrow didn't look
 * right -- now one tap, no menu in the way): the number alone, plain in mono; a warm-up a "W" on a
 * soft tint of the accent, with a light tap. **A hold** opens iPhone's own menu -- the same choice
 * and Remove Set, as a swipe does -- and VoiceOver has both as actions. A drop has an arrow turning
 * in under its set in place of a number, a tap or hold its menu: just Remove Drop.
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
  const toggle = onToggleWarmup;
  const menu = open([
    { label: warmup ? 'Make Working Set' : 'Mark as Warm-up', onPress: toggle },
    ...removeAction,
  ]);
  return (
    <Press
      testID={testID ? `${testID}-number` : undefined}
      onPress={toggle}
      onLongPress={menu}
      haptic="light"
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={warmup ? `Set ${index}, warm-up` : `Set ${index}`}
      accessibilityHint={warmup ? 'Makes it a working set' : 'Marks it a warm-up'}
      accessibilityActions={onRemove ? [{ name: 'remove', label: 'Remove Set' }] : undefined}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'remove') onRemove?.();
      }}
      style={styles.slot}
    >
      <View
        style={[
          styles.key,
          warmup && {
            backgroundColor: withAlpha(accentColor, 0.16),
            borderColor: withAlpha(accentColor, 0.45),
          },
        ]}
      >
        <Text style={[styles.label, { color: warmup ? accentColor : colors.textSecondary }]}>
          {warmup ? 'W' : index}
        </Text>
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
  // The set's key: the number alone, in a square that only shows itself as a warm-up's tint.
  key: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm - 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  // Lined up under the set's number above it.
  dropGlyph: {
    marginLeft: 6,
  },
  label: {
    ...typeScale.figureM,
    fontSize: 15,
  },
});
