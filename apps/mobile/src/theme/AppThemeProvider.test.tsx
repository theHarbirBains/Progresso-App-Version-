import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { useProfile } from '../profile/ProfileProvider';
import { useAppTheme } from './appThemeContext';
import { AppThemeProvider } from './AppThemeProvider';

jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));

const mockUseProfile = useProfile as jest.Mock;
const KEY = '@progresso/appearance';

function wrapper({ children }: PropsWithChildren) {
  return <AppThemeProvider>{children}</AppThemeProvider>;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUseProfile.mockReturnValue({ profile: { country: 'CA' } });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AppThemeProvider', () => {
  it('starts on Golden Hour Gym, the amber default, and says when the saved choice has been read', async () => {
    const { result } = renderHook(() => useAppTheme(), { wrapper });

    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.theme.id).toBe('golden-hour-gym');
    expect(result.current.accent.accent).toBe('#D99A50');
  });

  it('applies a chosen theme at once and keeps it on the phone', async () => {
    const { result } = renderHook(() => useAppTheme(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.choose('forest'));

    expect(result.current.theme.id).toBe('forest');
    expect(result.current.accent.accent).toBe('#9DBF7A');
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toEqual({
        themeId: 'forest',
        followSeasons: false,
        snowfallOn: false,
        decorationsOn: false,
      }),
    );
  });

  it('opens on the theme saved last time', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ themeId: 'coast', followSeasons: false }));

    const { result } = renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.theme.id).toBe('coast');
  });

  it('ignores a saved value it doesn’t know', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ themeId: 'midnight', followSeasons: 'yes' }));

    const { result } = renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.theme.id).toBe('golden-hour-gym');
    expect(result.current.followSeasons).toBe(false);
  });

  it('shows the season where the person lives only while following the seasons', async () => {
    // Only the clock is faked: 25 October.
    jest.useFakeTimers({
      now: new Date(2026, 9, 25),
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'hrtime',
        'performance',
      ],
    });
    const { result } = renderHook(() => useAppTheme(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.setFollowSeasons(true));
    expect(result.current.theme.id).toBe('autumn');

    mockUseProfile.mockReturnValue({ profile: { country: 'AU' } });
    const southern = renderHook(() => useAppTheme(), { wrapper });
    await waitFor(() => expect(southern.result.current.loaded).toBe(true));
    expect(southern.result.current.theme.id).toBe('spring');
  });

  it('stops following the seasons when a theme is picked, so the pick shows', async () => {
    const { result } = renderHook(() => useAppTheme(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.setFollowSeasons(true));

    act(() => result.current.choose('alpine'));

    expect(result.current.followSeasons).toBe(false);
    expect(result.current.theme.id).toBe('alpine');
  });

  describe('snowfall', () => {
    // Only the clock is faked.
    function on(date: Date) {
      jest.useFakeTimers({
        now: date,
        doNotFake: [
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'setImmediate',
          'clearImmediate',
          'nextTick',
          'queueMicrotask',
        ],
      });
    }

    it('never snows unless turned on -- opt-in, even through the holidays', async () => {
      on(new Date(2026, 11, 20));
      const { result } = renderHook(() => useAppTheme(), { wrapper });
      await waitFor(() => expect(result.current.loaded).toBe(true));

      expect(result.current).toMatchObject({ snowSeason: true, snowfall: false, snowing: false });

      act(() => result.current.setSnowfall(true));

      expect(result.current.snowing).toBe(true);
      await waitFor(async () =>
        expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toMatchObject({ snowfallOn: true }),
      );
      // The theme is left as it was.
      expect(result.current.theme.id).toBe('golden-hour-gym');
    });

    it("ignores the old on-unless-turned-off keys, so nobody's holiday layer is on without choosing it", async () => {
      on(new Date(2026, 11, 20));
      await AsyncStorage.setItem(
        KEY,
        JSON.stringify({
          themeId: 'winter',
          followSeasons: false,
          snowfall: true,
          decorations: true,
        }),
      );
      const { result } = renderHook(() => useAppTheme(), { wrapper });
      await waitFor(() => expect(result.current.loaded).toBe(true));

      expect(result.current).toMatchObject({ snowing: false, decorating: false });
      expect(result.current.theme.id).toBe('winter');
    });

    it('never snows out of season, even turned on', async () => {
      on(new Date(2027, 6, 1));
      await AsyncStorage.setItem(KEY, JSON.stringify({ themeId: 'winter', snowfallOn: true }));
      const { result } = renderHook(() => useAppTheme(), { wrapper });
      await waitFor(() => expect(result.current.loaded).toBe(true));

      expect(result.current).toMatchObject({ snowSeason: false, snowfall: true, snowing: false });
    });

    it('decorates through the holidays only once turned on, apart from the snow', async () => {
      on(new Date(2026, 11, 20));
      const { result } = renderHook(() => useAppTheme(), { wrapper });
      await waitFor(() => expect(result.current.loaded).toBe(true));

      expect(result.current).toMatchObject({ decorations: false, decorating: false });

      act(() => result.current.setDecorations(true));

      expect(result.current).toMatchObject({ decorating: true, snowing: false });
      await waitFor(async () =>
        expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toMatchObject({
          decorationsOn: true,
          snowfallOn: false,
        }),
      );
    });

    it('never decorates out of season, even turned on', async () => {
      on(new Date(2027, 6, 1));
      await AsyncStorage.setItem(KEY, JSON.stringify({ themeId: 'winter', decorationsOn: true }));
      const { result } = renderHook(() => useAppTheme(), { wrapper });
      await waitFor(() => expect(result.current.loaded).toBe(true));
      expect(result.current).toMatchObject({ decorations: true, decorating: false });
    });
  });
});
