import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Image, StyleSheet, Text } from 'react-native';
import { useProfile } from '../profile/ProfileProvider';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { useAppTheme } from '../theme/appThemeContext';
import { AppThemeProvider } from '../theme/AppThemeProvider';
import { SettingsAppearanceScreen } from './SettingsAppearanceScreen';
import { AchievementsContext, type AchievementsValue } from '../achievements/achievementsContext';

jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));

const mockUseProfile = useProfile as jest.Mock;
const mockGoBack = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { goBack: mockGoBack, navigate: jest.fn() };

// What the rest of the app sees: the theme showing.
function ShownTheme() {
  const { theme } = useAppTheme();
  return <Text testID="shown-theme">{theme.id}</Text>;
}

/** Your achievements as the rank themes read them: none in (undefined) or at this peak. */
async function renderScreen(peakPoints?: number) {
  const screenTree = (
    <AppThemeProvider>
      <SettingsAppearanceScreen navigation={navigation} route={{} as never} />
      <ShownTheme />
    </AppThemeProvider>
  );
  render(
    peakPoints === undefined ? (
      screenTree
    ) : (
      <AchievementsContext.Provider
        value={{
          definitions: [{ id: 'first-steps' }] as unknown as AchievementsValue['definitions'],
          awards: [],
          progress: [],
          points: peakPoints,
          peakPoints,
          loading: false,
          error: null,
          evaluate: async () => undefined,
          unlocks: [],
          dismissUnlock: () => undefined,
        }}
      >
        {screenTree}
      </AchievementsContext.Provider>
    ),
  );
  await screen.findByTestId('appearance-theme-golden-hour-gym');
  await act(async () => {});
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUseProfile.mockReturnValue({ profile: { country: 'CA' } });
});

describe('SettingsAppearanceScreen', () => {
  it('offers the eight themes, Golden Hour Gym first and chosen to start -- no Holiday Gym', async () => {
    await renderScreen();

    // Everyone's; the rank themes are a group of their own.
    const tiles = screen.getAllByTestId(/^appearance-theme-(?!rank-)[a-z-]+$/);
    expect(tiles).toHaveLength(8);
    expect(tiles[0]).toHaveTextContent(/Golden Hour Gym/);
    expect(tiles[7]).toHaveTextContent(/Winter/);
    expect(screen.queryByText(/Holiday/)).toBeNull();
    // No holiday switches, whatever the date.
    expect(screen.queryByTestId('appearance-snowfall-row')).toBeNull();
    expect(screen.queryByTestId('appearance-decorations-row')).toBeNull();
    expect(screen.getByTestId('appearance-theme-golden-hour-gym').props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true }),
    );
    expect(screen.getByTestId('shown-theme')).toHaveTextContent('golden-hour-gym');
  });

  it('locks each rank theme until its rank is first reached, then lets it be worn', async () => {
    await renderScreen(7_200);

    // Diamond reached: Platinum and Diamond open, the rest locked.
    expect(screen.getByTestId('appearance-rank-themes-note')).toHaveTextContent(
      'Each rank from Platinum up unlocks its colour as you first reach it. Yours to keep.',
    );
    expect(screen.queryByTestId('appearance-theme-rank-platinum-locked')).toBeNull();
    expect(screen.queryByTestId('appearance-theme-rank-diamond-locked')).toBeNull();
    expect(screen.getByTestId('appearance-theme-rank-vanguard-locked')).toBeTruthy();
    expect(screen.getByTestId('appearance-theme-rank-legacy').props.accessibilityLabel).toBe(
      'Legacy theme, locked: reach Legacy to unlock it',
    );

    fireEvent.press(screen.getByTestId('appearance-theme-rank-titan'));
    expect(screen.getByTestId('shown-theme')).toHaveTextContent('golden-hour-gym');
    fireEvent.press(screen.getByTestId('appearance-theme-rank-diamond'));
    await waitFor(() =>
      expect(screen.getByTestId('shown-theme')).toHaveTextContent('rank-diamond'),
    );
  });

  it('keeps every rank theme locked until your achievements are in', async () => {
    await renderScreen();
    expect(screen.getByTestId('appearance-theme-rank-platinum-locked')).toBeTruthy();
  });

  it("previews each theme as its accent on the app's own ground, in the app's own face -- never a photo", async () => {
    await renderScreen();

    expect(screen.getByTestId('appearance-themes-note')).toHaveTextContent(
      /^Each theme sets the app.s accent colour\. Your widgets use its photo\.$/,
    );
    const forest = screen.getByTestId('appearance-theme-forest');
    expect(forest.props.accessibilityLabel).toBe('Forest theme');
    const forestSample = StyleSheet.flatten(screen.getByTestId('theme-sample-forest').props.style);
    const alpineSample = StyleSheet.flatten(screen.getByTestId('theme-sample-alpine').props.style);
    expect(forestSample.fontFamily).toBe(alpineSample.fontFamily);
    expect(forestSample.color).toBe('#9DBF7A');
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });

  it('changes the whole app’s look at once when a theme is picked', async () => {
    await renderScreen();

    fireEvent.press(screen.getByTestId('appearance-theme-winter'));

    expect(screen.getByTestId('shown-theme')).toHaveTextContent('winter');
    expect(screen.getByTestId('appearance-theme-winter').props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true }),
    );
    await waitFor(async () =>
      expect(await AsyncStorage.getItem('@progresso/appearance')).toContain('winter'),
    );
  });

  it('ticks as a new theme is picked, and not for the one already showing', async () => {
    await renderScreen();
    (Haptics.selectionAsync as jest.Mock).mockClear();

    fireEvent.press(screen.getByTestId('appearance-theme-golden-hour-gym'));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('appearance-theme-winter'));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('follows the seasons only when switched on, and says which it is showing', async () => {
    await renderScreen();
    expect(screen.getByTestId('appearance-seasons').props.value).toBe(false);

    fireEvent(screen.getByTestId('appearance-seasons'), 'valueChange', true);

    expect(screen.getByTestId('appearance-seasons-row')).toHaveTextContent(
      /Showing \w+ for the season/,
    );
    expect(['spring', 'summer', 'autumn', 'winter']).toContain(
      screen.getByTestId('shown-theme').props.children,
    );
  });

  it('credits no one else: every photo is Progresso’s own', async () => {
    await renderScreen();

    expect(screen.queryByTestId('appearance-credits')).toBeNull();
    expect(screen.queryByText(/Unsplash/)).toBeNull();
  });

  it('goes back from its header, and renders no bare text', async () => {
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Back'));
    expect(mockGoBack).toHaveBeenCalled();
    expectNoBareText();
  });
});
