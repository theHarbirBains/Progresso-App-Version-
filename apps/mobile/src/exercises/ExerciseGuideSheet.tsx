import { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { readExerciseGuide, useBuiltinExtras, type ExerciseGuide } from './builtinExtras';
import { ExerciseDemoGuide } from './guide/ExerciseDemoGuide';
import { EXERCISE_DEMOS } from './guide/exerciseDemos.generated';
import { PushedPage } from './guide/PushedPage';

interface Props {
  visible: boolean;
  onClose: () => void;
  exerciseId: string;
  /** Shown while the guide is read. */
  exerciseName: string;
  testID?: string;
}

/** An exercise's guide, read once `active` (a sheet open, a tab shown), with Try Again. */
export function useExerciseGuide(exerciseId: string, active: boolean) {
  const [guide, setGuide] = useState<ExerciseGuide | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setError(null);
    readExerciseGuide(exerciseId)
      .then((read) => {
        if (cancelled) return;
        if (read) setGuide(read);
        else setError("This exercise's guide isn't available.");
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load the guide. Check your connection and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [active, exerciseId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { guide: guide && guide.name ? guide : null, error, retry };
}

/** The exercise's catalogue slug (from its extras, or its guide once read) and its video, if any. */
function useDemo(exerciseId: string, guide: ExerciseGuide | null) {
  const slug = useBuiltinExtras(exerciseId)?.slug ?? guide?.slug ?? null;
  return { slug, demo: slug ? (EXERCISE_DEMOS[slug] ?? null) : null };
}

/**
 * How to do a built-in exercise: the Exercise Guide (Harbir's design, 2026-12-04 -- every
 * built-in's since 2026-12-05, his call), its own page over whatever opened it, pushed in from the
 * right with Back (`PushedPage`) -- the video (or, until it has one, a blank stage), name and
 * muscles at once, its steps once read; PRs and Logs on its bar.
 */
export function ExerciseGuideSheet({
  visible,
  onClose,
  exerciseId,
  exerciseName,
  testID = 'exercise-guide',
}: Props) {
  const state = useExerciseGuide(exerciseId, visible);
  const { slug, demo } = useDemo(exerciseId, state.guide);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* A Modal is outside the app's gesture root: the page's swipe back needs one of its own. */}
      <GestureHandlerRootView style={styles.root}>
        <PushedPage visible={visible} onClosed={onClose} testID={`${testID}-page`}>
          {(back) => (
            <ExerciseDemoGuide
              exerciseId={exerciseId}
              exerciseName={exerciseName}
              slug={slug}
              demo={demo}
              guide={state.guide}
              guideError={state.error}
              onRetry={state.retry}
              onBack={back}
              testID={testID}
            />
          )}
        </PushedPage>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

/**
 * The guide inline, filling the room it's given -- an exercise page's How To tab: the Exercise
 * Guide with no bar of its own (that page's own tabs hold its records and history).
 */
export function ExerciseGuideBody({
  exerciseId,
  exerciseName,
  state,
  testID = 'exercise-guide',
}: {
  exerciseId: string;
  exerciseName: string;
  state: ReturnType<typeof useExerciseGuide>;
  testID?: string;
}) {
  const { slug, demo } = useDemo(exerciseId, state.guide);
  return (
    <ExerciseDemoGuide
      exerciseId={exerciseId}
      exerciseName={exerciseName}
      slug={slug}
      demo={demo}
      guide={state.guide}
      guideError={state.error}
      onRetry={state.retry}
      testID={testID}
    />
  );
}
