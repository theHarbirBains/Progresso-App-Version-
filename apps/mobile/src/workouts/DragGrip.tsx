import { Feather } from '@expo/vector-icons';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../design/theme';
import { DragHold } from './DragHold';
import type { DragHandle } from './useDragReorder';

/**
 * The grip at a draggable row's end: held, it picks the row up (DragHold); VoiceOver moves the
 * row up or down from it instead. Its glyph lights in the accent while the row is held. Shared by
 * the live workout, Log a Past Workout and Edit Workout, the guided workout's folded rows, a split's
 * days and a day's plan.
 */
export function DragGrip({
  handle,
  label,
  accentColor,
  style,
  testID,
}: {
  handle: Pick<DragHandle, 'hold' | 'dragged' | 'accessibilityActions' | 'onAccessibilityAction'>;
  /** What's moved, as VoiceOver names it: "Move Bench Press". */
  label: string;
  accentColor: string;
  /** Its own target's size: each list keeps its own. */
  style: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <DragHold hold={handle.hold} testID={testID}>
      <View
        testID={testID}
        style={style}
        accessible
        accessibilityLabel={`Move ${label}`}
        accessibilityHint="Hold and drag to move it"
        accessibilityActions={handle.accessibilityActions}
        onAccessibilityAction={handle.onAccessibilityAction}
      >
        <Feather name="menu" size={18} color={handle.dragged ? accentColor : colors.textMuted} />
      </View>
    </DragHold>
  );
}
