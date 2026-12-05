import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { getTrainerStatus, listTrainerClients } from '../lib/api';
import { fetchMyOpenLiveSessions } from '../trainer/clientQueries';
import { fetchClientsNextDays } from '../trainer/clientSplit';
import { fetchClientsTraining, type ClientTraining } from '../trainer/clientTraining';
import { TrainerClientsScreen } from './TrainerClientsScreen';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ theme: { accent: '#3DDC97', onAccent: '#000000' }, weightUnit: 'kg' }),
}));

jest.mock('../lib/api', () => ({
  getTrainerStatus: jest.fn(),
  listTrainerClients: jest.fn(),
  listGroups: jest.fn(async () => []),
}));

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../trainer/clientSplit', () => ({ fetchClientsNextDays: jest.fn() }));
jest.mock('../trainer/clientQueries', () => ({ fetchMyOpenLiveSessions: jest.fn() }));
jest.mock('../trainer/clientTraining', () => ({
  ...jest.requireActual('../trainer/clientTraining'),
  fetchClientsTraining: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockGetTrainerStatus = getTrainerStatus as jest.Mock;
const mockListTrainerClients = listTrainerClients as jest.Mock;

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: mockNavigate, goBack: mockGoBack };

const managed = {
  clientId: 'client-1',
  status: 'active',
  source: 'managed',
  awaitingClaim: false,
  displayName: 'Sam',
  birthday: null,
  heightValue: 180,
  heightUnit: 'cm',
  weightValue: 80,
  weightUnit: 'kg',
};

const quiet: ClientTraining = {
  week: [false, false, false, false, false, false, false],
  thisWeek: 0,
  last30: 0,
  lastTrainedAt: null,
};

function renderScreen() {
  return render(<TrainerClientsScreen navigation={navigation} route={{} as never} />);
}

beforeEach(() => {
  mockUseAuth.mockReturnValue({ session: { access_token: 'token-123' }, user: { id: 'trainer' } });
  mockGetTrainerStatus.mockReset();
  mockListTrainerClients.mockReset();
  mockNavigate.mockClear();
  mockGoBack.mockClear();
  jest.mocked(fetchClientsNextDays).mockReset().mockResolvedValue(new Map());
  jest.mocked(fetchMyOpenLiveSessions).mockReset().mockResolvedValue([]);
  jest.mocked(fetchClientsTraining).mockReset().mockResolvedValue(new Map());
});

describe('TrainerClientsScreen', () => {
  it("lists a trainer's clients with their status, and opens one", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      managed,
      { ...managed, clientId: 'client-2', displayName: 'Ana', status: 'pending', source: 'linked' },
    ]);
    renderScreen();

    expect(await screen.findByTestId('trainer-client-client-1')).toHaveTextContent(/Sam/);
    // On Progresso: no saying so.
    expect(screen.getByTestId('trainer-client-client-1')).not.toHaveTextContent(/account/);
    expect(screen.getByTestId('trainer-client-client-2')).toHaveTextContent(
      /Waiting for them to accept/,
    );

    fireEvent.press(screen.getByTestId('trainer-client-client-1'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerClientDetail', {
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });

  it('shows an invite that is still waiting as sent, by its address, with nothing to open yet', async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      {
        clientId: null,
        inviteId: 'invite-1',
        email: 'pat@example.com',
        status: 'invited',
        source: 'managed',
        awaitingClaim: false,
        displayName: null,
        birthday: null,
        heightValue: null,
        heightUnit: 'cm',
        weightValue: null,
        weightUnit: 'kg',
      },
    ]);
    renderScreen();

    const invite = await screen.findByTestId('trainer-invite-invite-1');
    expect(invite).toHaveTextContent(/pat@example\.com/);
    expect(invite).toHaveTextContent(/Invite sent/);
    fireEvent.press(invite);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('explains that trainer mode needs a subscription, rather than showing an empty list', async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: false });
    renderScreen();

    expect(await screen.findByTestId('trainer-clients-not-trainer')).toBeTruthy();
    expect(mockListTrainerClients).not.toHaveBeenCalled();
  });

  it('invites the trainer to add their first client when they have none', async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-clients-empty-add'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerClientForm');
  });

  it('shows placeholders, then the error and a retry when loading fails', async () => {
    mockGetTrainerStatus.mockRejectedValueOnce(new Error('Network down'));
    mockGetTrainerStatus.mockResolvedValueOnce({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([managed]);
    renderScreen();

    expect(screen.getByTestId('trainer-clients-loading')).toBeTruthy();
    expect(await screen.findByTestId('trainer-clients-error')).toHaveTextContent(/Network down/);
    fireEvent.press(screen.getByText('Retry'));
    await waitFor(() => expect(screen.getByTestId('trainer-client-client-1')).toBeTruthy());
  });
});

describe('TrainerClientsScreen roster', () => {
  it("shows each client's picture in their rank frame, and just the picture without one", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      { ...managed, avatarUrl: 'https://img/sam.jpg', rankPeak: 2400 },
      { ...managed, clientId: 'client-2', displayName: 'Ana', avatarUrl: null },
    ]);
    renderScreen();

    // 2,400 AP at its peak is Gold. The picture is decoration: the row says who it is.
    const hidden = { includeHiddenElements: true };
    const framed = await screen.findByTestId('trainer-client-client-1-avatar', hidden);
    expect(within(framed).getByTestId(/gold/, hidden)).toBeTruthy();
    const plain = screen.getByTestId('trainer-client-client-2-avatar', hidden);
    expect(within(plain).queryByTestId(/gold|bronze|silver/, hidden)).toBeNull();
  });

  it("says when each client last trained, and leads with who's trained this week", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      managed,
      { ...managed, clientId: 'client-2', displayName: 'Ana' },
    ]);
    const today = new Date().toISOString();
    jest.mocked(fetchClientsTraining).mockResolvedValue(
      new Map([
        [
          'client-1',
          {
            week: [true, false, true, false, false, false, false],
            thisWeek: 2,
            last30: 9,
            lastTrainedAt: today,
          },
        ],
        ['client-2', quiet],
      ]),
    );
    renderScreen();

    expect(await screen.findByTestId('trainer-client-client-1-last')).toHaveTextContent(
      'Trained today',
    );
    // The roster shows no week of days -- that's on their page.
    expect(screen.queryByTestId('trainer-client-client-1-week-0-lit')).toBeNull();
    expect(screen.getByTestId('trainer-client-client-2-last')).toHaveTextContent(
      'No workouts in 90 days',
    );
    expect(screen.getByTestId('trainer-clients-hero')).toHaveTextContent(/1\s*of 2/);
    expect(screen.getByTestId('trainer-clients-count-workouts')).toHaveTextContent(/2/);
    expect(screen.getByTestId('trainer-clients-count-month')).toHaveTextContent(/9/);
    expect(fetchClientsTraining).toHaveBeenCalledWith(['client-1', 'client-2']);
  });

  it('opens a group workout of your clients from the page itself', async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([managed]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-clients-group'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerGroupStart');
  });

  it('lists what you are running now, to pick back up', async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([managed]);
    const { listGroups } = jest.requireMock('../lib/api') as { listGroups: jest.Mock };
    listGroups.mockResolvedValueOnce([
      {
        id: 'g1',
        name: 'Bootcamp',
        hostId: 'trainer',
        startedAt: '2026-12-05T09:00:00Z',
        myRole: 'host',
      },
    ]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-clients-group-g1'));
    expect(mockNavigate).toHaveBeenCalledWith('GroupSession', { groupId: 'g1' });
  });

  it("filters the roster by this week's training, and finds a client by name", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    const names = ['Sam', 'Ana', 'Lee', 'Kai', 'Mo', 'Rae'];
    mockListTrainerClients.mockResolvedValue(
      names.map((displayName, i) => ({ ...managed, clientId: `client-${i + 1}`, displayName })),
    );
    jest
      .mocked(fetchClientsTraining)
      .mockResolvedValue(
        new Map(
          names.map((_, i) => [
            `client-${i + 1}`,
            i === 0 ? { ...quiet, thisWeek: 1, week: [true, ...Array(6).fill(false)] } : quiet,
          ]),
        ),
      );
    renderScreen();

    fireEvent.press(await screen.findByTestId('trainer-clients-filters-week'));
    expect(screen.getByTestId('trainer-client-client-1')).toBeTruthy();
    expect(screen.queryByTestId('trainer-client-client-2')).toBeNull();

    fireEvent.press(screen.getByTestId('trainer-clients-filters-quiet'));
    expect(screen.queryByTestId('trainer-client-client-1')).toBeNull();
    expect(screen.getByTestId('trainer-client-client-2')).toBeTruthy();

    fireEvent.press(screen.getByTestId('trainer-clients-filters-all'));
    fireEvent.changeText(screen.getByTestId('trainer-clients-search'), 'ra');
    expect(screen.getByTestId('trainer-client-client-6')).toBeTruthy();
    expect(screen.queryByTestId('trainer-client-client-1')).toBeNull();

    fireEvent.changeText(screen.getByTestId('trainer-clients-search'), 'zed');
    expect(screen.getByTestId('trainer-clients-none-match')).toHaveTextContent(/No clients match/);
  });

  it("marks the client whose live workout you're running", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      managed,
      { ...managed, clientId: 'client-2', displayName: 'Ana' },
    ]);
    jest.mocked(fetchMyOpenLiveSessions).mockResolvedValue([
      {
        workoutId: 'w1',
        clientId: 'client-2',
        clientName: 'Ana',
        startedAt: '2026-12-05T10:00:00Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByTestId('trainer-client-client-2-live')).toHaveTextContent('Live');
    expect(screen.queryByTestId('trainer-client-client-1-live')).toBeNull();
  });
});

describe('TrainerClientsScreen grouping', () => {
  it("says each client you train's next split day -- or that they have no split yet", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      managed,
      { ...managed, clientId: 'client-2', displayName: 'Ana', source: 'linked' },
      { ...managed, clientId: 'client-3', displayName: 'Lee', status: 'pending', source: 'linked' },
    ]);
    jest.mocked(fetchClientsNextDays).mockResolvedValue(
      new Map([
        [
          'client-1',
          { splitId: 's', splitName: 'PPL', day: { name: 'Push' }, previousDayName: null },
        ],
        ['client-2', null],
      ]) as never,
    );
    renderScreen();

    expect(await screen.findByText('Next: Push')).toBeTruthy();
    expect(screen.getByText('No split yet')).toBeTruthy();
    // Only those you train: a request waiting to be accepted isn't read.
    expect(fetchClientsNextDays).toHaveBeenCalledWith(['client-1', 'client-2']);
    expect(screen.getByTestId('trainer-client-client-3')).toHaveTextContent(
      /Waiting for them to accept/,
    );
  });

  it("lists your clients -- saying only who's not on Progresso -- then who you're waiting on", async () => {
    mockGetTrainerStatus.mockResolvedValue({ isTrainer: true });
    mockListTrainerClients.mockResolvedValue([
      { ...managed, clientId: 'client-2', displayName: 'Purnima', awaitingClaim: true },
      { ...managed, clientId: 'client-3', displayName: 'Ana', status: 'pending', source: 'linked' },
      { ...managed, clientId: null, inviteId: 'invite-1', displayName: 'Pat', status: 'invited' },
      managed,
    ]);
    renderScreen();

    const yours = await screen.findByTestId('trainer-clients-list');
    expect(yours).toHaveTextContent(/Purnima/);
    expect(yours).toHaveTextContent(/Sam/);
    expect(screen.getByTestId('trainer-client-client-2')).toHaveTextContent(/Not on Progresso yet/);
    const waiting = screen.getByTestId('trainer-clients-waiting');
    expect(waiting).toHaveTextContent(/Ana/);
    expect(waiting).toHaveTextContent(/Pat/);
    expect(screen.getByTestId('trainer-clients-count-waiting')).toHaveTextContent(/2\s*Waiting/);
  });
});
