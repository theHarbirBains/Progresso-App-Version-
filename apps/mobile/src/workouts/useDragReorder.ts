import { useCallback, useMemo, useRef, useState } from 'react';
import type { AccessibilityActionEvent, AccessibilityActionInfo, HostInstance } from 'react-native';
import { makeMutable, withTiming, type SharedValue } from 'react-native-reanimated';
import { haptic } from '../design/haptics';

// Drag to reorder exercises (Harbir's call, 2026-12-02 -- the live workout, Log a Past Workout and
// Edit Workout): press and hold an exercise's name or its grip and every card shrinks to a row,
// the held one lifts and follows the finger, the others make room, and letting go puts it there --
// the cards open again in the new order. The same touch carries on through the shrink: each card
// keeps its header (with the name and the grip under the finger) mounted while its body goes, so
// the gesture is never lost. VoiceOver moves one up or down instead (accessibility actions).
//
// Gesture Handler and Reanimated (Harbir's trial, kept only if it feels right on his phone -- see
// DragHold.tsx and DragRow.tsx): the hold is a native gesture, and the held card follows the
// finger on the UI thread, never waiting on JavaScript. Where it lands, and the cards making room,
// are worked out here.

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

/** How long a hold picks a card up (a finger moving first is a scroll -- the hold fails). */
export const HOLD_MS = 300;
/** How long a card takes to move aside for the one held. */
const MAKE_ROOM_MS = 140;
/** The held card's middle, not yet measured: it doesn't follow the finger until it is. */
export const NOT_MEASURED = -1;

/** The drag's own steps, as the hold gesture takes them -- and as tests drive them. */
export interface DragControls {
  /** Picks the card up: every card shrinks to its row. */
  pickUp: (key: string) => void;
  /** The finger at `pageY`: where it would land, the others making room. */
  move: (pageY: number) => void;
  /** Let go: the card goes where it is, and the cards open again. */
  drop: () => void;
  /** The touch was taken away: nothing moves. */
  cancel: () => void;
  /** A row's place, as measured (tests give it directly). */
  setLayout: (key: string, layout: RowLayout) => void;
}

/** What a card's name and grip take to be held (DragHold). */
export interface DragHoldTarget {
  key: string;
  controls: DragControls;
  /** The held card's own offset, which the finger moves on the UI thread. */
  offset: SharedValue<number>;
  /** The held card's middle as it lies shrunk, once measured (NOT_MEASURED until then). */
  center: SharedValue<number>;
}

/** What one card takes: its hold, its wrapper's place, and VoiceOver's moves. */
export interface DragItem {
  /** Its name's and grip's hold (DragHold) -- held, it picks the card up. */
  hold: DragHoldTarget;
  /** Whether every card is shrunk to its row for a drag. */
  compact: boolean;
  /** Whether this is the one being dragged. */
  dragged: boolean;
  /** The wrapper's offset (DragRow): following the finger, or moved to make room. */
  offset: SharedValue<number>;
  /** Above the rest while held. */
  zIndex: number;
  /** The wrapper's ref and layout, to measure its row once the list has shrunk. */
  ref: (view: HostInstance | null) => void;
  onLayout: () => void;
  /** VoiceOver's way to move it: Move Up and Move Down, where it can go. */
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
}

/** What a card itself takes: its hold, whether it's shrunk or held, and VoiceOver's moves. */
export type DragHandle = Pick<
  DragItem,
  'hold' | 'compact' | 'dragged' | 'accessibilityActions' | 'onAccessibilityAction'
>;

export function dragHandle(item: DragItem): DragHandle {
  return {
    hold: item.hold,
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
    a.hold === b.hold &&
    a.compact === b.compact &&
    a.dragged === b.dragged &&
    a.accessibilityActions.map((action) => action.name).join() ===
      b.accessibilityActions.map((action) => action.name).join()
  );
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

  const offsets = useRef(new Map<string, SharedValue<number>>());
  const center = useRef(makeMutable(NOT_MEASURED)).current;
  const views = useRef(new Map<string, HostInstance>());
  const layouts = useRef(new Map<string, RowLayout>());
  const drag = useRef<{ key: string; from: number; to: number } | null>(null);
  const perKey = useRef(
    new Map<
      string,
      {
        hold: DragHoldTarget;
        ref: (view: HostInstance | null) => void;
        onLayout: () => void;
        onAccessibilityAction: (event: AccessibilityActionEvent) => void;
      }
    >(),
  );

  const offset = useCallback((key: string) => {
    let value = offsets.current.get(key);
    if (!value) {
      value = makeMutable(0);
      offsets.current.set(key, value);
    }
    return value;
  }, []);

  /** A row's place as it lies shrunk -- the held one's middle handed to the UI thread. */
  const place = useCallback(
    (key: string, layout: RowLayout) => {
      layouts.current.set(key, layout);
      if (drag.current?.key === key) center.value = layout.y + layout.height / 2;
    },
    [center],
  );

  // Each row is measured as it lies shrunk: again whenever its layout changes (`settled`, from its
  // onLayout -- the shrink itself), and otherwise once, the frame after it's picked up, for a row
  // whose layout didn't change. Moving rows aside never changes a layout, so never re-measures.
  const measure = useCallback(
    (key: string, settled: boolean) => {
      if (!drag.current || (!settled && layouts.current.has(key))) return;
      views.current.get(key)?.measureInWindow((_x, y, _width, height) => {
        if (!drag.current || height <= 0) return;
        if (settled || !layouts.current.has(key)) place(key, { y, height });
      });
    },
    [place],
  );

  const controls = useMemo<DragControls>(() => {
    const finish = (commit: boolean) => {
      const current = drag.current;
      drag.current = null;
      center.value = NOT_MEASURED;
      if (!current) return;
      for (const key of keysRef.current) offset(key).value = 0;
      layouts.current.clear();
      setDraggingKey(null);
      if (commit && current.to !== current.from) {
        onReorderRef.current(moved(keysRef.current, current.from, current.to));
      }
    };
    return {
      pickUp(key) {
        const from = keysRef.current.indexOf(key);
        if (from < 0 || drag.current) return;
        layouts.current.clear();
        center.value = NOT_MEASURED;
        drag.current = { key, from, to: from };
        setDraggingKey(key);
        haptic('medium');
        // Rows that don't change size measure as the list settles; the rest as they shrink.
        requestAnimationFrame(() => keysRef.current.forEach((each) => measure(each, false)));
      },
      move(pageY) {
        const current = drag.current;
        if (!current) return;
        const all = keysRef.current.map((key) => layouts.current.get(key));
        const own = layouts.current.get(current.key);
        if (!own) return;
        const to = dropIndex(all, current.from, pageY);
        if (to === current.to) return;
        current.to = to;
        // A slot passed: a tick, and the cards it passed move aside.
        haptic('selection');
        const room = own.height + gapBetween(all);
        keysRef.current.forEach((key, index) => {
          if (key === current.key) return;
          offset(key).value = withTiming(shiftFor(index, current.from, to, room), {
            duration: MAKE_ROOM_MS,
          });
        });
      },
      drop: () => finish(true),
      cancel: () => finish(false),
      setLayout: place,
    };
  }, [offset, measure, place, center]);

  const item = useCallback(
    (key: string): DragItem => {
      let own = perKey.current.get(key);
      if (!own) {
        own = {
          hold: { key, controls, offset: offset(key), center },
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
        offset: offset(key),
        zIndex: draggingKey === key ? 10 : 0,
        accessibilityActions: [
          ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
          ...(index >= 0 && index < keys.length - 1
            ? [{ name: 'moveDown', label: 'Move down' }]
            : []),
        ],
      };
    },
    [controls, draggingKey, keys, measure, offset, center],
  );

  return { dragging: draggingKey !== null, item, controls };
}
