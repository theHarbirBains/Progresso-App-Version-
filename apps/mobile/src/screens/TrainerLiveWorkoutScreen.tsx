import type { RootStackScreenProps } from '../navigation/types';
import { LiveWorkoutView } from './ActiveWorkoutScreen';

type Props = RootStackScreenProps<'TrainerLiveWorkout'>;

/**
 * A live workout a trainer runs for their client: the live workout itself (Harbir's call,
 * 2026-12-04 -- "the same as what it would be like for the user themselves"), on the client's data
 * -- their Last Time, rep range and records, a split day's plan guided, warm-ups, drop sets and
 * cardio -- with the client's name in its bar and Back to step out (it stays open, under Live Now
 * on Sessions and on Feed). Finished or discarded through the trainer API. See LiveWorkoutView.
 */
export function TrainerLiveWorkoutScreen({ navigation, route }: Props) {
  const { workoutId, clientId, clientName, planned, planError } = route.params;
  return (
    <LiveWorkoutView
      workoutId={workoutId}
      planned={planned}
      planError={planError}
      client={{ id: clientId, name: clientName ?? 'Client' }}
      navigation={navigation}
    />
  );
}
