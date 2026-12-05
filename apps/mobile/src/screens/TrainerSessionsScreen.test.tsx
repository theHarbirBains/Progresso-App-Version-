import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { listTrainerClients } from '../lib/api';
import { forgetShown } from '../lib/lastShown';
import { fetchMyOpenLiveSessions } from '../trainer/clientQueries';
import { TrainerSessionsScreen } from './TrainerSessionsScreen';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  listTrainerClients: jest.fn(),
  listGroups: jest.fn(async () => []),
}));

jest.mock('../trainer/clientQueries', () => ({
  fetchMyOpenLiveSessions: jest.fn(),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ theme: { accent: '#3DDC97', onAccent: '#000000' }, weightUnit: 'kg' }),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockListTrainerClients = listTrainerClients as jest.Mock;
const mockFetchOpen = fetchMyOpenLiveSessions as jest.Mock;

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  // The page loads on focus -- which, as in the app, comes once as it opens.
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};

const sam = {
  clientId: 'client-1',
  status: 'active',
  source: 'managed',
  displayName: 'Sam',
  birthday: null,
  heightValue: 180,
  heightUnit: 'cm',
  weightValue: 80,
  weightUnit: 'kg',
};
const ana = { ...sam, clientId: 'client-2', displayName: 'Ana' };

const openForAna = {
  workoutId: 'live-1',
  clientId: 'client-2',
  clientName: 'Ana',
  startedAt: '2026-10-17T09:30:00.000Z',
};

function renderScreen() {
  return render(<TrainerSessionsScreen navigation={navigation} route={{} as never} />);
}

beforeEach(() => {
  forgetShown();
  mockUseAuth.mockReturnValue({
    session: { access_token: 'token-123' },
    user: { id: 'trainer-1' },
  });
  mockListTrainerClients.mockReset();
  mockFetchOpen.mockReset();
  mockNavigate.mockClear();
});

describe('TrainerSessionsScreen', () => {
  it('lists the live sessions running now, and picks one back up', async () => {
    mockFetchOpen.mockResolvedValue([openForAna]);
    mockListTrainerClients.mockResolvedValue([sam, ana]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-sessions-live-live-1'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerLiveWorkout', {
      workoutId: 'live-1',
      clientId: 'client-2',
      clientName: 'Ana',
    });
  });

  it('shows no Live now widget when nothing is running', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([sam]);
    renderScreen();

    await screen.findByTestId('trainer-sessions-clients');
    expect(screen.queryByTestId('trainer-sessions-live')).toBeNull();
  });

  it('lists active clients by name, and offers Resume for one with a session already running', async () => {
    mockFetchOpen.mockResolvedValue([openForAna]);
    mockListTrainerClients.mockResolvedValue([
      sam,
      ana,
      { ...sam, clientId: 'client-3', displayName: 'Lee', status: 'pending', source: 'linked' },
    ]);
    renderScreen();

    await screen.findByTestId('trainer-sessions-client-client-1');
    expect(screen.queryByTestId('trainer-sessions-client-client-3')).toBeNull();
    expect(screen.getByTestId('trainer-sessions-start-client-2')).toHaveTextContent(/Resume/);
    expect(screen.getByTestId('trainer-sessions-start-client-1')).toHaveTextContent(/Start/);
    // One live session at a time: Sam's Start waits for Ana's session to finish.
    expect(screen.getByTestId('trainer-sessions-start-client-1')).toBeDisabled();
    expect(screen.getByTestId('trainer-sessions-clients-note')).toHaveTextContent(
      /Finish Ana’s to start another/,
    );

    fireEvent.press(screen.getByTestId('trainer-sessions-start-client-2'));
    expect(mockNavigate).toHaveBeenCalledWith(
      'TrainerLiveWorkout',
      expect.objectContaining({ workoutId: 'live-1', clientId: 'client-2' }),
    );
  });

  // Harbir's call, 2026-12-04: the trainer link is the client's say-so -- nobody is asked.
  it('starts their workout without asking: Start Workout on their split', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([sam]);
    const alert = jest.spyOn(Alert, 'alert');
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-sessions-start-client-1'));

    expect(alert).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout', {
      client: { id: 'client-1', name: 'Sam' },
    });
    alert.mockRestore();
  });

  it('reopens showing what it showed last time, while it refreshes', async () => {
    mockFetchOpen.mockResolvedValue([openForAna]);
    mockListTrainerClients.mockResolvedValue([sam, ana]);
    const first = renderScreen();
    await screen.findByTestId('trainer-sessions-live-live-1');
    first.unmount();

    mockFetchOpen.mockReturnValue(new Promise(() => undefined));
    renderScreen();

    expect(screen.getByTestId('trainer-sessions-live-live-1')).toBeTruthy();
    expect(screen.queryByTestId('trainer-sessions-loading')).toBeNull();
  });

  it('logs a past workout for a client', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([sam]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-sessions-log-client-1'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerLogWorkout', {
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });

  it('offers Add Client when there is no one to train yet', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-sessions-add-client'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerClientForm');
  });

  it('shows an error with a retry when nothing can be loaded', async () => {
    mockFetchOpen.mockRejectedValueOnce(new Error('Network down'));
    mockListTrainerClients.mockResolvedValue([sam]);
    renderScreen();

    expect(await screen.findByTestId('trainer-sessions-error')).toHaveTextContent(/Network down/);

    mockFetchOpen.mockResolvedValue([]);
    fireEvent.press(screen.getByTestId('trainer-sessions-error-retry'));
    expect(await screen.findByTestId('trainer-sessions-client-client-1')).toBeTruthy();
  });
});

describe('TrainerSessionsScreen -- groups', () => {
  const { listGroups } = jest.requireMock('../lib/api') as { listGroups: jest.Mock };

  it('offers a group workout of your clients alone', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([sam, ana]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-sessions-start-group'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerGroupStart');
  });

  it('lists the live group workouts you are in under Live now, and opens one', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([sam]);
    listGroups.mockResolvedValueOnce([
      {
        id: 'g1',
        name: 'Bootcamp',
        hostId: 'trainer-1',
        startedAt: '2026-12-05T09:00:00Z',
        myRole: 'host',
      },
    ]);
    renderScreen();

    const row = await screen.findByTestId('trainer-sessions-group-g1');
    expect(row).toHaveTextContent(/Bootcamp/);
    expect(row).toHaveTextContent(/Group workout/);
    fireEvent.press(row);
    expect(mockNavigate).toHaveBeenCalledWith('GroupSession', { groupId: 'g1' });
  });

  it('still shows your clients when the groups cannot be read', async () => {
    mockFetchOpen.mockResolvedValue([]);
    mockListTrainerClients.mockResolvedValue([sam]);
    listGroups.mockRejectedValueOnce(new Error('down'));
    renderScreen();

    expect(await screen.findByTestId('trainer-sessions-client-client-1')).toBeTruthy();
    expect(screen.queryByTestId('trainer-sessions-live')).toBeNull();
  });
});
