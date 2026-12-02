import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type GestureResponderHandlers,
  type HostInstance,
} from 'react-native';

// Drag to reorder exercises (Harbir's call, 2026-12-02 -- the live workout, Log a Past Workout and
// Edit Workout): press and hold an exercise's name or its grip and every card shrinks to a row,
// the held one follows the finger, the others make room, and letting go puts it there -- the
// cards open again in the new order. The same touch carries on through the shrink: each card
// keeps its header (with the name and the grip under the finger) mounted while its body goes, so
// the gesture is never lost. VoiceOver moves one up or down instead (accessibility actions).
// React Native's own PanResponder and Animated, as the app's other gestures -- no gesture library.

/** A row's place on the screen once the list has shrunk. */
export interface RowLayout {
  y: number;
  height: number;
}

/** Where the dragged row lands: after every other row whose middle is above the finger. */
export function dropIndex(
  layouts: (RowLayout | undefined)[],
  from: number,
  fingerY: number,
): number {
  let index = 0;
  layouts.forEach((layout, i) => {
    if (i === from || !layout) return;
    if (layout.y + layout.height / 2 < fingerY) index += 1;
  });
  return index;
}

/** The keys with the one at `from` moved to `to`. */
export function moved<T>(keys: readonly T[], from: number, to: number): T[] {
  const next = [...keys];
  const [key] = next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}

/** How far a row moves to make room while one is dragged from `from` to `to`. */
export function shiftFor(index: number, from: number, to: number, room: number): number {
  if (from < to && index > from && index <= to) return -room;
  if (to < from && index >= to && index < from) return room;
  return 0;
}

/** The space between two rows, from the first two measured side by side; 0 without them. */
function gapBetween(layouts: (RowLayout | undefined)[]): number {
  for (let i = 0; i + 1 < layouts.length; i += 1) {
    const a = layouts[i];
    const b = layouts[i + 1];
    if (a && b) return Math.max(0, b.y - (a.y + a.height));
  }
  return 0;
}

/** How long a hold picks a card up, and how far a finger moves before it's a scroll instead. */
export const HOLD_MS = 300;
const SLOP = 10;

/** What one card takes: its handle's touches, its wrapper's place, and VoiceOver's moves. */
export interface DragItem {
  /** The grip's and the name's touch handlers -- hold to pick it up. */
  handlers: GestureResponderHandlers;
  /** Whether every card is shrunk to its row for a drag. */
  compact: boolean;
  /** Whether this is the one being dragged. */
  dragged: boolean;
  /** The wrapper's style: following the finger, or moved to make room; above the rest when held. */
  style: { transform: { translateY: Animated.Value }[]; zIndex: number };
  /** The wrapper's ref and layout, to measure its row once the list has shrunk. */
  ref: (view: HostInstance | null) => void;
  onLayout: () => void;
  /** VoiceOver's way to move it: Move Up and Move Down, where it can go. */
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
}

/** What a card itself takes: its handle, whether it's shrunk or held, and VoiceOver's moves. */
export type DragHandle = Pick<
  DragItem,
  'handlers' | 'compact' | 'dragged' | 'accessibilityActions' | 'onAccessibilityAction'
>;

export function dragHandle(item: DragItem): DragHandle {
  return {
    handlers: item.handlers,
    compact: item.compact,
    dragged: item.dragged,
    accessibilityActions: item.accessibilityActions,
    onAccessibilityAction: item.onAccessibilityAction,
  };
}

/** Whether two cards' handles show the same: shrunk, held, and the same moves offered. */
export function sameHandle(a: DragHandle | undefined, b: DragHandle | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    a.handlers === b.handlers &&
    a.compact === b.compact &&
    a.dragged === b.dragged &&
    a.accessibilityActions.map((action) => action.name).join() ===
      b.accessibilityActions.map((action) => action.name).join()
  );
}

/** The drag's own steps, as the touch handlers take them -- and as tests drive them. */
export interface DragControls {
  /** A finger down on a handle: held long enough, it picks the card up. */
  press: (key: string) => void;
  /** Picks the card up: every card shrinks to its row. */
  pickUp: (key: string) => void;
  /** The finger at `pageY`: the card follows, the others make room. */
  move: (pageY: number) => void;
  /** Let go: the card goes where it is, and the cards open again. */
  drop: () => void;
  /** The touch was taken away: nothing moves. */
  cancel: () => void;
  /** A row's place, as measured (tests give it directly). */
  setLayout: (key: string, layout: RowLayout) => void;
}

/**
 * Drag to reorder `keys` (each a card on the page, in order): `item(key)` for each card, whether
 * a drag is under way (`dragging` -- the page stops scrolling meanwhile), and `onReorder` with the
 * new order once one is let go somewhere new, or moved by VoiceOver.
 */
export function useDragReorder(
  keys: readonly string[],
  onReorder: (keys: string[]) => void,
): { dragging: boolean; item: (key: string) => DragItem; controls: DragControls } {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const keysRef = useRef(keys);
  keysRef.current = keys;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const offsets = useRef(new Map<string, Animated.Value>());
  const views = useRef(new Map<string, HostInstance>());
  const layouts = useRef(new Map<string, RowLayout>());
  const drag = useRef<{ key: string; from: number; to: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const perKey = useRef(
    new Map<
      string,
      {
        handlers: GestureResponderHandlers;
        ref: (view: HostInstance | null) => void;
        onLayout: () => void;
        onAccessibilityAction: (event: AccessibilityActionEvent) => void;
      }
    >(),
  );

  const offset = useCallback((key: string) => {
    let value = offsets.current.get(key);
    if (!value) {
      value = new Animated.Value(0);
      offsets.current.set(key, value);
    }
    return value;
  }, []);

  // Each row is measured as it lies shrunk: again whenever its layout changes (`settled`, from its
  // onLayout -- the shrink itself), and otherwise once, the frame after it's picked up, for a row
  // whose layout didn't change. Moving rows aside never changes a layout, so never re-measures.
  const measure = useCallback((key: string, settled: boolean) => {
    if (!drag.current || (!settled && layouts.current.has(key))) return;
    views.current.get(key)?.measureInWindow((_x, y, _width, height) => {
      if (!drag.current || height <= 0) return;
      if (settled || !layouts.current.has(key)) layouts.current.set(key, { y, height });
    });
  }, []);

  const controls = useMemo<DragControls>(() => {
    const clearTimer = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    const finish = (commit: boolean) => {
      clearTimer();
      const current = drag.current;
      drag.current = null;
      if (!current) return;
      for (const key of keysRef.current) {
        const value = offset(key);
        value.stopAnimation();
        value.setValue(0);
      }
      layouts.current.clear();
      setDraggingKey(null);
      if (commit && current.to !== current.from) {
        onReorderRef.current(moved(keysRef.current, current.from, current.to));
      }
    };
    const self: DragControls = {
      press(key) {
        clearTimer();
        timer.current = setTimeout(() => self.pickUp(key), HOLD_MS);
      },
      pickUp(key) {
        timer.current = null;
        const from = keysRef.current.indexOf(key);
        if (from < 0) return;
        layouts.current.clear();
        drag.current = { key, from, to: from };
        setDraggingKey(key);
        // Rows that don't change size measure as the list settles; the rest as they shrink.
        requestAnimationFrame(() => keysRef.current.forEach((each) => measure(each, false)));
      },
      move(pageY) {
        const current = drag.current;
        if (!current) return;
        const all = keysRef.current.map((key) => layouts.current.get(key));
        const own = layouts.current.get(current.key);
        if (!own) return;
        offset(current.key).setValue(pageY - (own.y + own.height / 2));
        const to = dropIndex(all, current.from, pageY);
        if (to === current.to) return;
        current.to = to;
        const room = own.height + gapBetween(all);
        keysRef.current.forEach((key, index) => {
          if (key === current.key) return;
          Animated.timing(offset(key), {
            toValue: shiftFor(index, current.from, to, room),
            duration: 140,
            useNativeDriver: true,
          }).start();
        });
      },
      drop: () => finish(true),
      cancel: () => finish(false),
      setLayout(key, layout) {
        layouts.current.set(key, layout);
      },
    };
    return self;
  }, [offset, measure]);

  const item = useCallback(
    (key: string): DragItem => {
      let own = perKey.current.get(key);
      if (!own) {
        own = {
          handlers: PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onPanResponderGrant: () => controls.press(key),
            onPanResponderMove: (_event, gesture) => {
              if (drag.current) {
                controls.move(gesture.moveY);
                return;
              }
              // Moved before it was picked up: a scroll, not a hold.
              if (Math.abs(gesture.dx) > SLOP || Math.abs(gesture.dy) > SLOP) {
                if (timer.current) clearTimeout(timer.current);
                timer.current = null;
              }
            },
            // Once picked up, the drag keeps the touch; before, a scroll may take it.
            onPanResponderTerminationRequest: () => !drag.current,
            onPanResponderRelease: () => {
              if (timer.current) clearTimeout(timer.current);
              timer.current = null;
              controls.drop();
            },
            onPanResponderTerminate: () => {
              if (timer.current) clearTimeout(timer.current);
              timer.current = null;
              controls.cancel();
            },
          }).panHandlers,
          ref: (view) => {
            if (view) views.current.set(key, view);
            else views.current.delete(key);
          },
          onLayout: () => measure(key, true),
          onAccessibilityAction: (event) => {
            const from = keysRef.current.indexOf(key);
            const to = event.nativeEvent.actionName === 'moveUp' ? from - 1 : from + 1;
            if (from < 0 || to < 0 || to >= keysRef.current.length) return;
            onReorderRef.current(moved(keysRef.current, from, to));
          },
        };
        perKey.current.set(key, own);
      }
      const index = keys.indexOf(key);
      return {
        ...own,
        compact: draggingKey !== null,
        dragged: draggingKey === key,
        style: { transform: [{ translateY: offset(key) }], zIndex: draggingKey === key ? 10 : 0 },
        accessibilityActions: [
          ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
          ...(index >= 0 && index < keys.length - 1
            ? [{ name: 'moveDown', label: 'Move down' }]
            : []),
        ],
      };
    },
    [controls, draggingKey, keys, measure, offset],
  );

  return { dragging: draggingKey !== null, item, controls };
}
