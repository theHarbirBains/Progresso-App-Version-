import * as Haptics from 'expo-haptics';

/**
 * The haptics Progresso uses, each for its own kind of moment (the design system's map; DESIGN.md's
 * Native interactions): `selection` -- a tab, a segment, a set done, a drag passing a slot, a
 * muscle tapped, a day changed; `light` -- a like, a warm-up toggled, an Undo; `medium` -- a press
 * landing something: a long-press menu opening, a drag picked up, a barcode locked on, Start;
 * `success` -- only once it has landed: a record, Finish saved, a food logged, a product found;
 * `warning` -- as something that can't be undone is asked about; `error` -- something asked for that
 * failed: a log, a save, Finish, a delete, a product nobody has. Never ahead of the outcome, and
 * never on ordinary navigation or a repeated interaction.
 */
export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error';

function run(kind: HapticKind): Promise<void> {
  switch (kind) {
    case 'selection':
      return Haptics.selectionAsync();
    case 'light':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    case 'medium':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    case 'success':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    case 'warning':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    case 'error':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }
}

/**
 * Plays a haptic on the same frame as the change it marks. Best-effort: a phone without haptics
 * (or with them off) simply feels nothing, and nothing ever waits on it or fails because of it.
 */
export function haptic(kind: HapticKind): void {
  try {
    run(kind).catch(() => undefined);
  } catch {
    // The native module isn't there (a test, a build without it): nothing to feel.
  }
}
