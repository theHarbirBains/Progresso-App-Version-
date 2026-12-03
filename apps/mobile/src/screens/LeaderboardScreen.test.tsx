import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { getLeaderboard } from '../lib/api';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { LeaderboardScreen } from './LeaderboardScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({ getLeaderboard: jest.fn() }));
jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({
    theme: { accent: '#D99A50', onAccent: '#000000', accentBg: '#332211' },
    weightUnit: 'lb',
  }),
}));

const mockNavigate = jest.fn();
const listeners: Record<string, () => void> = {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  goBack: jest.fn(),
  addListener: (event: string, listener: () => void) => {
    listeners[event] = listener;
    return () => undefined;
  },
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const route: any = { key: 'Leaderboard', name: 'Leaderboard' };

const person = (id: string, displayName: string) => ({
  id,
  username: displayName.toLowerCase(),
  displayName,
  avatarUrl: null,
});

function board(metric: string, entries: [string, string, number, boolean][], extra = {}) {
  return {
    metric,
    period: metric === 'ap' ? 'all' : 'month',
    muscle: null,
    entries: entries.map(([id, name, value, isYou], index) => ({
      place: index + 1,
      user: person(id, name),
      value,
      isYou,
    })),
    ...extra,
  };
}

beforeEach(() => {
  mockNavigate.mockReset();
  (useAuth as jest.Mock).mockReturnValue({ session: { access_token: 'token-1' } });
  (getLeaderboard as jest.Mock).mockReset().mockImplementation(async (_token, query) =>
    query.metric === 'ap'
      ? board('ap', [
          ['sam', 'Sam Lee', 2250, false],
          ['me', 'Harbir', 900, true],
        ])
      : board(query.metric, [
          ['me', 'Harbir', 21867.5, true],
          ['sam', 'Sam Lee', 9000, false],
        ]),
  );
});

describe('LeaderboardScreen', () => {
  it('opens on Rank: you and the people you follow, each with their rank, you lit', async () => {
    render(<LeaderboardScreen navigation={navigation} route={route} />);

    expect(await screen.findByTestId('leaderboard-row-sam')).toHaveTextContent(
      /1.*Sam Lee.*Gold.*2,250 AP/,
    );
    expect(getLeaderboard).toHaveBeenCalledWith('token-1', {
      metric: 'ap',
      period: 'month',
      muscle: null,
    });
    expect(screen.getByTestId('leaderboard-row-me')).toHaveTextContent(/2.*Harbir · You.*900 AP/);
    // Rank is lifetime: no window to pick.
    expect(screen.queryByTestId('leaderboard-period')).toBeNull();
    expect(screen.queryByTestId('leaderboard-alone')).toBeNull();
    expectNoBareText();

    fireEvent.press(screen.getByTestId('leaderboard-row-sam'));
    expect(mockNavigate).toHaveBeenCalledWith('PersonProfile', { userId: 'sam' });
  });

  it('switches to a workout board, this month or all time, weight in your unit', async () => {
    render(<LeaderboardScreen navigation={navigation} route={route} />);
    await screen.findByTestId('leaderboard-row-sam');

    fireEvent.press(screen.getByTestId('leaderboard-boards-volume'));
    expect(await screen.findByText('48,210 lb')).toBeTruthy();
    expect(getLeaderboard).toHaveBeenLastCalledWith('token-1', {
      metric: 'volume',
      period: 'month',
      muscle: null,
    });

    fireEvent.press(screen.getByTestId('leaderboard-period-all'));
    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenLastCalledWith('token-1', {
        metric: 'volume',
        period: 'all',
        muscle: null,
      }),
    );
  });

  it('ranks one muscle, chosen from a short list', async () => {
    render(<LeaderboardScreen navigation={navigation} route={route} />);
    await screen.findByTestId('leaderboard-row-sam');

    fireEvent.press(screen.getByTestId('leaderboard-boards-muscle'));
    // Nothing read until a muscle is picked.
    expect(getLeaderboard).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('leaderboard-muscle-full_body')).toBeNull();
    fireEvent.press(screen.getByTestId('leaderboard-muscle-chest'));

    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenLastCalledWith('token-1', {
        metric: 'muscle',
        period: 'month',
        muscle: 'chest',
      }),
    );
    expect(await screen.findByText(/Chest ▾/)).toBeTruthy();
  });

  it('asks you to follow people when it is just you', async () => {
    (getLeaderboard as jest.Mock).mockResolvedValue(board('ap', [['me', 'Harbir', 900, true]]));
    render(<LeaderboardScreen navigation={navigation} route={route} />);

    expect(await screen.findByTestId('leaderboard-alone')).toHaveTextContent(
      /Follow people to see how you compare/,
    );
    fireEvent.press(screen.getByTestId('leaderboard-find-people'));
    expect(mockNavigate).toHaveBeenCalledWith('FindPeople');
  });

  it("says so when it can't be read, reads it again on Retry, and again back from a profile", async () => {
    (getLeaderboard as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));
    render(<LeaderboardScreen navigation={navigation} route={route} />);

    expect(await screen.findByTestId('leaderboard-error')).toBeTruthy();
    fireEvent.press(screen.getByTestId('leaderboard-error-retry'));
    expect(await screen.findByTestId('leaderboard-row-sam')).toBeTruthy();
    const reads = (getLeaderboard as jest.Mock).mock.calls.length;

    // The first focus is the opening read; the next is coming back.
    await act(async () => listeners.focus?.());
    await act(async () => listeners.focus?.());
    expect(getLeaderboard).toHaveBeenCalledTimes(reads + 1);
  });
});
