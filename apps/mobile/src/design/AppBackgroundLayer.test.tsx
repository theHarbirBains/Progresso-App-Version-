import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { AppThemeContext, type AppThemeValue } from '../theme/appThemeContext';
import { buildAccentTheme } from '../theme/accentColor';
import { themeById } from '../theme/appThemes';
import { AppBackgroundLayer, ScreenBackdrop } from './AppBackgroundLayer';
import { colors } from './theme';

const hidden = { includeHiddenElements: true };

function wearing(id: string) {
  const theme = themeById(id);
  return {
    theme,
    accent: buildAccentTheme(theme.accent),
  } as unknown as AppThemeValue;
}

describe('AppBackgroundLayer', () => {
  it('is the plain ground in every theme -- no design, never a photo (a theme is only its accent)', () => {
    for (const id of ['golden-hour-gym', 'forest', 'holiday-gym']) {
      const { unmount } = render(
        <AppThemeContext.Provider value={wearing(id)}>
          <AppBackgroundLayer />
        </AppThemeContext.Provider>,
      );

      const layer = screen.getByTestId('app-background-layer', hidden);
      expect(StyleSheet.flatten(layer.props.style).backgroundColor).toBe(colors.background);
      expect(layer.props.pointerEvents).toBe('none');
      expect(screen.queryByTestId('app-background-pattern', hidden)).toBeNull();
      expect(screen.queryByTestId('app-background-photo', hidden)).toBeNull();
      unmount();
    }
  });
});

describe('ScreenBackdrop', () => {
  it("paints the plain ground under a screen's own content, opaque, whatever the theme", () => {
    render(
      <AppThemeContext.Provider value={wearing('holiday-gym')}>
        <ScreenBackdrop>
          <Text>Page</Text>
        </ScreenBackdrop>
      </AppThemeContext.Provider>,
    );

    const backdrop = screen.getByTestId('screen-backdrop');
    expect(StyleSheet.flatten(backdrop.props.style)).toMatchObject({
      flex: 1,
      backgroundColor: colors.background,
    });
    expect(screen.queryByTestId('screen-backdrop-pattern', hidden)).toBeNull();
    expect(screen.getByText('Page')).toBeTruthy();
  });
});
