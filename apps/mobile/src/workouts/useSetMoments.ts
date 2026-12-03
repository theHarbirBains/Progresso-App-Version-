import { useEffect, useRef, useState } from 'react';
import { haptic } from '../design/haptics';
import type { RecordMark } from './progression';

/**
 * A live set's two moments (Meet Day), felt on the frame they happen: done -- its lights come on
 * (design/Lights) with a selection tick -- and a record -- its mark pops in and a gold sweep
 * crosses it, with a success haptic instead. Only changes while the set is showing count: a set
 * shown already done, or already a record (the workout reopened), stays quiet.
 *
 * `fresh`: whether its record was set while it's been showing (so its mark pops); `flash` goes up
 * by one each time a record is set, to key the sweep.
 */
export function useSetMoments(
  completed: boolean,
  record: RecordMark | null,
): { fresh: boolean; flash: number } {
  const wasDone = useRef(completed);
  const wasRecord = useRef(record);
  const shownWith = useRef(record);
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    const newRecord = record !== null && wasRecord.current === null;
    const newlyDone = completed && !wasDone.current;
    if (newRecord) {
      haptic('success');
      setFlash((count) => count + 1);
    } else if (newlyDone) {
      haptic('selection');
    }
    wasDone.current = completed;
    wasRecord.current = record;
  }, [completed, record]);

  return { fresh: record !== null && record !== shownWith.current, flash };
}
