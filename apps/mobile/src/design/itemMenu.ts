import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { haptic } from './haptics';

/** One thing a long-press menu can do -- always something the item's own page or controls do too. */
export interface MenuAction {
  label: string;
  onPress: () => void;
  /** Delete, Remove: shown in red. Confirmed by its own action where it can't be undone. */
  destructive?: boolean;
}

/** How long a press holds before its menu opens -- about iPhone's own context menus. */
export const MENU_PRESS_MS = 450;

/**
 * An item's long-press menu (Harbir's brief, 2026-12-05 -- native iOS interaction): iPhone's own
 * action sheet, in the app's dark appearance, the item's actions in it (a destructive one in red,
 * Cancel set apart), with the medium tap iPhone's menus land with. Only ever a shortcut: every action
 * in it is on the item's own page or controls too. Elsewhere, an alert with the same choices.
 */
export function showItemMenu({
  title,
  message,
  actions,
}: {
  title?: string;
  message?: string;
  actions: MenuAction[];
}): void {
  if (actions.length === 0) return;
  haptic('medium');
  const choose = (index: number) => {
    if (index >= 0 && index < actions.length) actions[index].onPress();
  };
  if (Platform.OS === 'ios') {
    const destructive = actions.flatMap((action, i) => (action.destructive ? [i] : []));
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        message,
        options: [...actions.map((action) => action.label), 'Cancel'],
        cancelButtonIndex: actions.length,
        destructiveButtonIndex: destructive.length > 0 ? destructive : undefined,
        userInterfaceStyle: 'dark',
      },
      choose,
    );
    return;
  }
  Alert.alert(
    title ?? '',
    message,
    [
      ...actions.map((action, i) => ({
        text: action.label,
        style: action.destructive ? ('destructive' as const) : ('default' as const),
        onPress: () => choose(i),
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ],
    { cancelable: true },
  );
}

/**
 * Asks before something that can't be undone -- deleting a workout, an exercise -- with the
 * warning tap the design system keeps for it (design/haptics.ts). Something with an Undo needs no
 * asking.
 */
export function confirmDestructive({
  title,
  message,
  confirmLabel,
  keepLabel = 'Cancel',
  onConfirm,
}: {
  title: string;
  message?: string;
  confirmLabel: string;
  keepLabel?: string;
  onConfirm: () => void;
}): void {
  haptic('warning');
  Alert.alert(title, message, [
    { text: keepLabel, style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}
