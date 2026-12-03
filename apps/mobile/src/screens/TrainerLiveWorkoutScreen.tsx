import { useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { PrimaryButton, TextButton } from '../design/Button';
import { Screen } from '../design/Screen';
import { useProgressTheme } from '../progress/useProgressTheme';
import { cancelLiveWorkout, finishLiveWorkout, resolveClientExercise } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { GroupWorkoutEditor, type LiveWorkoutFinish } from '../workouts/GroupWorkoutEditor';
import { LiveWorkoutBar } from '../workouts/LiveWorkoutBar';
import { useLiveFooterInset } from '../workouts/useLiveFooterInset';
import { liveWorkoutStyles as styles } from './liveWorkoutStyles';

type Props = RootStackScreenProps<'TrainerLiveWorkout'>;

/**
 * A live session the trainer runs for a client, laid out like the client\'s own live
 * workout (Meet Day, section 8): the slim bar -- their name, the clock and the sets done -- then
 * the exercise cards, and Finish with Cancel under it, with only the client in it.
 * Changes save as they are made, and the session stays open until the trainer finishes
 * it. Exercises the trainer picks (including their own custom ones) are resolved to the
 * client\'s copies, so the client can read them.
 */
export function TrainerLiveWorkoutScreen({ navigation, route }: Props) {
  const { workoutId, clientId, clientName, startedAt } = route.params;
  const footerInset = useLiveFooterInset();
  const { session, user } = useAuth();
  const { theme } = useProgressTheme();
  const accessToken = session?.access_token;
  const trainerId = user?.id ?? '';
  const title = clientName ?? 'Client';
  // The clock starts from the session's own start; one opened without it, from now (once).
  const [started] = useState(() => startedAt ?? new Date().toISOString());
  const [shownSets, setShownSets] = useState(0);
  // The editor's Finish step, called before the session is finished.
  const editorFinish = useRef<LiveWorkoutFinish | null>(null);

  function resolveExerciseId(exerciseId: string): Promise<string> {
    if (!accessToken) return Promise.reject(new Error('You are signed out'));
    return resolveClientExercise(accessToken, clientId, exerciseId).then(
      (result) => result.exerciseId,
    );
  }

  // Discards the session: nothing from it is kept, and the client\'s stats do not count it.
  function cancel() {
    if (!accessToken) return;
    Alert.alert(
      'Discard this session?',
      "Nothing from it will be kept, and it will not count towards the client's stats.",
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Discard session',
          style: 'destructive',
          onPress: () => {
            void cancelLiveWorkout(accessToken, clientId, workoutId)
              .then(() => navigation.goBack())
              .catch((err: unknown) =>
                Alert.alert('Could not discard', err instanceof Error ? err.message : 'Try again'),
              );
          },
        },
      ],
    );
  }

  function finish() {
    if (!accessToken) return;
    Alert.alert('Finish the session', "The client's workout is complete from here on.", [
      { text: 'Keep going', style: 'cancel' },
      {
        text: 'Finish',
        style: 'destructive',
        onPress: () =>
          void (async () => {
            // Timers stopped, sets left empty asked about, and everything typed saved first.
            if (!((await editorFinish.current?.readyToFinish()) ?? true)) return;
            try {
              await finishLiveWorkout(accessToken, clientId, workoutId);
              navigation.goBack();
            } catch (err) {
              Alert.alert('Could not finish', err instanceof Error ? err.message : 'Try again');
            }
          })(),
      },
    ]);
  }

  return (
    <Screen
      scroll={false}
      padded={false}
      keyboardAvoiding
      // The editor rolls its own widgets out.
      rollout={false}
      header={
        <LiveWorkoutBar
          testID="trainer-live-header"
          name={title}
          performedAt={started}
          active
          totalSets={shownSets}
          onBack={() => navigation.goBack()}
        />
      }
    >
      <ScrollView
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.liveContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <GroupWorkoutEditor
          members={[{ userId: clientId, displayName: title, workoutId }]}
          finishRef={editorFinish}
          startedAt={started}
          userId={trainerId}
          resolveExerciseId={resolveExerciseId}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
          slim
          onShownSets={setShownSets}
          testID="trainer-live"
        />
      </ScrollView>

      <View style={[styles.footer, footerInset]}>
        <PrimaryButton
          testID="trainer-live-finish"
          label="Finish Session"
          onPress={finish}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
        />
        <TextButton
          testID="trainer-live-cancel"
          label="Cancel Session"
          destructive
          onPress={cancel}
        />
      </View>
    </Screen>
  );
}
