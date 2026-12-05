import { useState, type ReactNode } from 'react';
import { ExerciseGuideSheet } from './ExerciseGuideSheet';

/**
 * How to Do It, opened from a tap on something small (an exercise's picture, a card's play
 * button): `open` shows the guide, and `sheet` is the sheet to render beside it -- made the first
 * time it's opened, then kept, so it can slide away (a list of rows never makes one each).
 */
export function useGuideSheet({
  exerciseId,
  exerciseName,
  testID,
}: {
  exerciseId: string | null | undefined;
  exerciseName: string;
  testID?: string;
}): { open: () => void; sheet: ReactNode } {
  const [visible, setVisible] = useState(false);
  const [made, setMade] = useState(false);
  return {
    open: () => {
      setMade(true);
      setVisible(true);
    },
    sheet:
      made && exerciseId ? (
        <ExerciseGuideSheet
          testID={testID}
          visible={visible}
          onClose={() => setVisible(false)}
          exerciseId={exerciseId}
          exerciseName={exerciseName}
        />
      ) : null,
  };
}
