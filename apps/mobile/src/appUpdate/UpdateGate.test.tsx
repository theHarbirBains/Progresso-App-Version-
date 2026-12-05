import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Linking, Text } from 'react-native';
import { UpdateGate } from './UpdateGate';
import { mustUpdate, webFallback, type MinimumBuild } from './minimumBuild';

jest.mock('../lib/supabase', () => ({ supabase: {} }));

const TESTFLIGHT = 'itms-beta://beta.itunes.apple.com/v1/app/6814102541';
const required = (build: number): MinimumBuild => ({ build, updateUrl: TESTFLIGHT });

function renderGate(installed: number | null, readMinimum: () => Promise<MinimumBuild | null>) {
  return render(
    <UpdateGate installed={installed} readMinimum={readMinimum}>
      <Text testID="the-app">Feed</Text>
    </UpdateGate>,
  );
}

describe('mustUpdate', () => {
  it('holds back only a build older than the oldest allowed, and never on an unknown', () => {
    expect(mustUpdate(56, required(57))).toBe(true);
    expect(mustUpdate(57, required(57))).toBe(false);
    expect(mustUpdate(58, required(57))).toBe(false);
    expect(mustUpdate(null, required(57))).toBe(false);
    expect(mustUpdate(56, null)).toBe(false);
  });

  it("opens a TestFlight or App Store link's web address where its app can't", () => {
    expect(webFallback(TESTFLIGHT)).toBe('https://beta.itunes.apple.com/v1/app/6814102541');
    expect(webFallback('itms-apps://apps.apple.com/app/id1')).toBe(
      'https://apps.apple.com/app/id1',
    );
  });
});

describe('UpdateGate', () => {
  it('shows only Update Progresso on an older build, which opens where to update', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    renderGate(56, () => Promise.resolve(required(57)));

    await waitFor(() => expect(screen.getByTestId('update-required')).toBeTruthy());
    expect(screen.queryByTestId('the-app')).toBeNull();
    expect(screen.getByText('Update Progresso')).toBeTruthy();
    fireEvent.press(screen.getByTestId('update-required-open'));
    expect(open).toHaveBeenCalledWith(TESTFLIGHT);
    open.mockRestore();
  });

  it('opens the app as usual on the latest build', async () => {
    const read = jest.fn(() => Promise.resolve(required(57)));
    renderGate(57, read);
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(screen.getByTestId('the-app')).toBeTruthy();
    expect(screen.queryByTestId('update-required')).toBeNull();
  });

  it('never blocks when the oldest allowed can’t be read, or there’s no build to go by', async () => {
    const failing = jest.fn(() => Promise.reject(new Error('offline')));
    renderGate(56, failing);
    await waitFor(() => expect(failing).toHaveBeenCalled());
    expect(screen.getByTestId('the-app')).toBeTruthy();

    const read = jest.fn(() => Promise.resolve(required(57)));
    renderGate(null, read);
    expect(read).not.toHaveBeenCalled();
  });

  it('checks again as the app comes back to the front', async () => {
    let change: ((state: string) => void) | undefined;
    const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
      change = handler as (state: string) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    const read = jest
      .fn<Promise<MinimumBuild | null>, []>()
      .mockResolvedValueOnce(required(56))
      .mockResolvedValueOnce(required(57));
    renderGate(56, read);
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('the-app')).toBeTruthy();

    // A newer build is required while the app was in the background.
    await act(async () => change?.('active'));
    await waitFor(() => expect(screen.getByTestId('update-required')).toBeTruthy());
    listen.mockRestore();
  });
});
