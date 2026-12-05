import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { createGroup, getTrainerStatus, listFollowing, listTrainerClients } from '../lib/api';
import { GroupStartScreen } from './GroupStartScreen';
import { swipeRight } from '../testUtils/swipeRight';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  createGroup: jest.fn(),
  getTrainerStatus: jest.fn(),
  listFollowing: jest.fn(),
  listTrainerClients: jest.fn(),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({
    theme: { accent: '#3DDC97', onAccent: '#000000' },
    activeWorkoutSplitId: 'split-1',
    weightUnit: 'kg',
  }),
}));

jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplitDetail: jest.fn(async () => ({
    id: 'split-1',
    name: 'Main',
    days: [
      { id: 'day-1', name: 'Push', orderIndex: 1, muscleGroups: ['chest'] },
      { id: 'day-2', name: 'Pull', orderIndex: 2, muscleGroups: ['back'] },
    ],
  })),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockCreate = createGroup as jest.Mock;
const mockFollowing = listFollowing as jest.Mock;
const mockTrainer = getTrainerStatus as jest.Mock;
const mockClients = listTrainerClients as jest.Mock;

const mockReplace = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { replace: mockReplace, goBack: jest.fn() };

beforeEach(() => {
  mockUseAuth.mockReturnValue({ session: { access_token: 'token-1' }, user: { id: 'me' } });
  mockCreate.mockReset().mockResolvedValue({ groupId: 'g9', skipped: [] });
  mockFollowing
    .mockReset()
    .mockResolvedValue([{ id: 'f1', username: 'sam_lifts', displayName: 'Sam', avatarUrl: null }]);
  mockTrainer.mockReset().mockResolvedValue({ isTrainer: true });
  mockClients.mockReset().mockResolvedValue([
    {
      clientId: 'c1',
      inviteId: null,
      email: null,
      status: 'active',
      awaitingClaim: false,
      source: 'managed',
      displayName: 'Pat',
      birthday: null,
      heightValue: null,
      heightUnit: 'cm',
      weightValue: null,
      weightUnit: 'kg',
    },
  ]);
  mockReplace.mockClear();
});

/** Step one: who is working out today, then on to the workout. */
async function continueToWorkout() {
  fireEvent.press(await screen.findByTestId('group-start-continue'));
}

describe('GroupStartScreen', () => {
  it('puts each person ticked into the crew stack, with a tick felt each way', async () => {
    // The faces are hidden from VoiceOver, which reads the line alone.
    const hidden = { includeHiddenElements: true };
    const Haptics = jest.requireMock<{ selectionAsync: jest.Mock }>('expo-haptics');
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);
    const sam = await screen.findByTestId('group-start-friend-f1');
    expect(screen.getByTestId('group-start-crew-summary')).toHaveTextContent('Just you');
    expect(screen.getByTestId('group-start-crew-face-me', hidden)).toBeTruthy();
    Haptics.selectionAsync.mockClear();

    fireEvent.press(sam);
    expect(screen.getByTestId('group-start-crew-face-friend-f1', hidden)).toBeTruthy();
    expect(screen.getByTestId('group-start-crew-summary')).toHaveTextContent('You and 1 other');
    expect(screen.getByTestId('group-start-crew')).toHaveProp(
      'accessibilityLabel',
      'You and 1 other',
    );

    fireEvent.press(screen.getByTestId('group-start-friend-f1'));
    expect(screen.queryByTestId('group-start-crew-face-friend-f1', hidden)).toBeNull();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
  });

  it('asks who is working out today before the workout', async () => {
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByTestId('group-start-guests')).toBeTruthy();
    expect(screen.getByTestId('group-start-friends')).toHaveTextContent(/Friends/);
    expect(screen.getByTestId('group-start-clients')).toHaveTextContent(/Clients/);
    expect(screen.queryByTestId('group-start-split')).toBeNull();
  });

  it('keeps Start disabled until a workout is chosen', async () => {
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);

    await continueToWorkout();
    expect(screen.getByTestId('group-start-submit')).toBeDisabled();
    fireEvent.press(screen.getByTestId('group-start-submit'));
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('opens with a friend chosen already, from Train on their profile', async () => {
    render(
      <GroupStartScreen navigation={navigation} route={{ params: { invite: 'f1' } } as never} />,
    );

    await continueToWorkout();
    fireEvent.press(screen.getByTestId('group-start-day-day-2'));
    fireEvent.press(screen.getByTestId('group-start-submit'));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        'token-1',
        expect.objectContaining({ friendUsernames: ['sam_lifts'] }),
      ),
    );
  });

  it('starts a split day, with a friend and a client in the group', async () => {
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);

    fireEvent.press(await screen.findByTestId('group-start-friend-f1'));
    fireEvent.press(screen.getByTestId('group-start-client-c1'));
    await continueToWorkout();
    fireEvent.press(screen.getByTestId('group-start-day-day-2'));
    fireEvent.press(screen.getByTestId('group-start-submit'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('GroupSession', { groupId: 'g9' }),
    );
    expect(mockCreate).toHaveBeenCalledWith('token-1', {
      name: 'Pull',
      splitDayId: 'day-2',
      friendUsernames: ['sam_lifts'],
      clientIds: ['c1'],
      guestNames: [],
    });
  });

  it('creates an own workout by name, with a guest added by name', async () => {
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);

    fireEvent.changeText(await screen.findByTestId('group-start-guest-name'), 'Alex');
    fireEvent.press(screen.getByTestId('group-start-guest-add'));
    await continueToWorkout();
    fireEvent.press(screen.getByTestId('group-start-own'));
    fireEvent.changeText(screen.getByTestId('group-start-own-name'), 'Arms and abs');
    fireEvent.press(screen.getByTestId('group-start-submit'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledWith('token-1', {
      name: 'Arms and abs',
      workoutName: 'Arms and abs',
      friendUsernames: [],
      clientIds: [],
      guestNames: ['Alex'],
    });
  });

  it('goes back to change who is training, keeping the picks', async () => {
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);

    fireEvent.press(await screen.findByTestId('group-start-friend-f1'));
    await continueToWorkout();
    fireEvent.press(screen.getByTestId('group-start-back-people'));

    expect(await screen.findByTestId('group-start-guests')).toBeTruthy();
    expect(screen.getByTestId('group-start-friend-f1')).toBeTruthy();
  });

  it('goes back to who is training with a swipe right', async () => {
    render(<GroupStartScreen navigation={navigation} route={{} as never} />);

    fireEvent.press(await screen.findByTestId('group-start-friend-f1'));
    expect(swipeRight(screen.getByTestId('group-start-swipe'))).toBe(false);
    await continueToWorkout();
    expect(swipeRight(screen.getByTestId('group-start-swipe'))).toBe(true);

    expect(await screen.findByTestId('group-start-guests', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByTestId('group-start-friend-f1')).toBeTruthy();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});
