import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// A live set swiped away (or removed with VoiceOver's action) waits a moment with Undo where it
// was (Harbir's pick: swipe to remove, Undo instead of being asked first), then is removed for
// good. Until then it's only hidden: nothing is deleted, so Undo is simply showing it again.
// Every set waiting is kept here too, so Finish can remove them first (useSetAutosave's
// readyToFinish) -- a set swiped away is never saved with the workout.

/** How long Undo stays before a set swiped away is removed. */
export const UNDO_MS = 5000;
/** With VoiceOver on, Undo is a few swipes away rather than a glance: it stays longer. */
export const UNDO_MS_SCREEN_READER = 15000;

/** Removes a set (and whatever goes with it), resolving the ids removed -- none if it failed. */
export type RemoveSetNow = (setId: string) => Promise<string[]>;

const waiting = new Map<string, () => Promise<string[]>>();

/** Takes a waiting set off the list, resolving its removal -- or nothing, if it isn't waiting. */
function take(key: string): Promise<string[]> | null {
  const remove = waiting.get(key);
  if (!remove) return null;
  waiting.delete(key);
  return remove();
}

/**
 * Removes every set still waiting on its Undo, now -- Finish's first step -- resolving the ids of
 * every row removed (a working set's drops and a unilateral set's two sides included).
 */
export async function removeWaitingSets(): Promise<string[]> {
  const keys = Array.from(waiting.keys());
  const removed = await Promise.all(keys.map((key) => take(key) ?? Promise.resolve([])));
  return removed.flat();
}

export interface WaitingRemoval {
  /** The set swiped away (a unilateral set by its left side's id). */
  key: string;
  /** The rows hidden while it waits: the set and, for a working set, the drops under it. */
  hidden: string[];
  /** What its Undo line says ("Set 2 removed"). */
  label: string;
  /** Undo's time is up and it's being removed: still hidden, with no Undo. */
  going: boolean;
}

/**
 * One exercise's set waiting on its Undo. `hold` hides a set and starts its time (a set already
 * waiting is removed at once -- one Undo at a time); `undo` shows it again; time up, or the card
 * gone, it's removed with `remove`.
 */
export function useUndoableRemoval(remove: RemoveSetNow | undefined) {
  const [current, setShown] = useState<WaitingRemoval | null>(null);
  // Kept as it's set, not as it's rendered: a second swipe straight after the first sees it.
  const currentRef = useRef(current);
  const setCurrent = useCallback((next: (now: WaitingRemoval | null) => WaitingRemoval | null) => {
    currentRef.current = next(currentRef.current);
    setShown(currentRef.current);
  }, []);
  const removeRef = useRef(remove);
  removeRef.current = remove;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const finish = useCallback(
    (key: string) => {
      const removing = take(key);
      if (!removing) {
        // Finish removed it already.
        setCurrent((now) => (now?.key === key ? null : now));
        return;
      }
      setCurrent((now) => (now?.key === key ? { ...now, going: true } : now));
      void removing.finally(() => setCurrent((now) => (now?.key === key ? null : now)));
    },
    [setCurrent],
  );

  const hold = useCallback(
    (removal: Omit<WaitingRemoval, 'going'>) => {
      const before = currentRef.current;
      if (before && !before.going) {
        stopTimer();
        finish(before.key);
      }
      waiting.set(removal.key, () => removeRef.current?.(removal.key) ?? Promise.resolve([]));
      setCurrent(() => ({ ...removal, going: false }));
      AccessibilityInfo.announceForAccessibility(`${removal.label}. Undo available.`);
      const startTimer = (ms: number) => {
        stopTimer();
        timer.current = setTimeout(() => finish(removal.key), ms);
      };
      startTimer(UNDO_MS);
      // With VoiceOver on, longer -- once it's known (undone, replaced or gone by then: nothing).
      void AccessibilityInfo.isScreenReaderEnabled()
        .catch(() => false)
        .then((screenReader) => {
          if (screenReader && waiting.has(removal.key)) startTimer(UNDO_MS_SCREEN_READER);
        });
    },
    [finish, setCurrent],
  );

  const undo = useCallback(() => {
    const now = currentRef.current;
    if (!now || now.going) return;
    stopTimer();
    waiting.delete(now.key);
    setCurrent(() => null);
  }, [setCurrent]);

  // The card gone (the exercise removed, the workout left) with a set still waiting: it goes now.
  useEffect(
    () => () => {
      stopTimer();
      const now = currentRef.current;
      if (now && !now.going) void take(now.key);
    },
    [],
  );

  return { waiting: current, hold, undo };
}
