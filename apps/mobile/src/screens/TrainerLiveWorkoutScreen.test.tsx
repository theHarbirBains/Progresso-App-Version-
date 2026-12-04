import { render, screen } from '@testing-library/react-native';
import { TrainerLiveWorkoutScreen } from './TrainerLiveWorkoutScreen';

// The live workout itself is ActiveWorkoutScreen's LiveWorkoutView, tested there with a client
// ("a trainer running their client's live workout"); here, only that the session is that page,
// for that client.
jest.mock('./ActiveWorkoutScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    LiveWorkoutView: jest.fn(
      ({ workoutId, client }: { workoutId: string; client: { id: string; name: string } }) => (
        <Text testID="live-workout">{`${workoutId} for ${client.id} (${client.name})`}</Text>
      ),
    ),
  };
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { goBack: jest.fn(), navigate: jest.fn() };

describe('TrainerLiveWorkoutScreen', () => {
  it('is the live workout itself, for the client', () => {
    render(
      <TrainerLiveWorkoutScreen
        navigation={navigation}
        route={{ params: { workoutId: 'w9', clientId: 'c1', clientName: 'Pat' } } as never}
      />,
    );

    expect(screen.getByTestId('live-workout')).toHaveTextContent('w9 for c1 (Pat)');
  });

  it('carries a planned day on, as a person’s own workout does', () => {
    const { LiveWorkoutView } = jest.requireMock('./ActiveWorkoutScreen') as {
      LiveWorkoutView: jest.Mock;
    };
    render(
      <TrainerLiveWorkoutScreen
        navigation={navigation}
        route={
          {
            params: { workoutId: 'w9', clientId: 'c1', planned: true, planError: 'Not all' },
          } as never
        }
      />,
    );

    expect(LiveWorkoutView).toHaveBeenLastCalledWith(
      expect.objectContaining({
        planned: true,
        planError: 'Not all',
        client: { id: 'c1', name: 'Client' },
        navigation,
      }),
      undefined,
    );
  });
});
