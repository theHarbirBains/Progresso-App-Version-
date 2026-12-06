import { act, renderHook } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { getSocialSummary } from '../lib/api';
import { SOCIAL_WAIT_MS, useSocialSummaries } from './useSocialSummaries';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  getSocialSummary: jest.fn(),
  likeWorkout: jest.fn(),
  unlikeWorkout: jest.fn(),
}));

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'me' }, session: { access_token: 't' } });
});

afterEach(() => jest.useRealTimers());

describe('useSocialSummaries -- known', () => {
  it("knows a workout's likes and comments only once they're in, so its card comes in with them", async () => {
    let answer: (value: unknown) => void = () => undefined;
    (getSocialSummary as jest.Mock).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useSocialSummaries(['w1', 'w2']));

    expect(result.current.known('w1')).toBe(false);
    await act(async () => {
      answer({ w1: { likeCount: 2, commentCount: 1, likedByMe: false } });
    });
    expect(result.current.known('w1')).toBe(true);
    // Read and not there (none to show): known too, so its card isn't held back.
    expect(result.current.known('w2')).toBe(true);
  });

  it('waits out a read that hangs, so no card is held back for long', async () => {
    jest.useFakeTimers();
    (getSocialSummary as jest.Mock).mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useSocialSummaries(['w1']));

    expect(result.current.known('w1')).toBe(false);
    await act(async () => {
      jest.advanceTimersByTime(SOCIAL_WAIT_MS);
    });
    expect(result.current.known('w1')).toBe(true);
  });
});
