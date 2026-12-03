import { StyleSheet } from 'react-native';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { PROGRESSO_MARK } from '../design/brandMark';
import { colors } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { LAUNCH_MARK_WIDTH, LaunchScreen } from './LaunchScreen';

jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

const appJson = require('../../app.json') as {
  expo: { plugins: (string | [string, Record<string, unknown>])[] };
};

function opacityOf(testID: string): number {
  const style = StyleSheet.flatten(screen.getByTestId(testID).props.style);
  return typeof style.opacity === 'number' ? style.opacity : Number(style.opacity);
}

describe('LaunchScreen', () => {
  beforeEach(() => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
  });

  it('is the native splash carried on: the same cream P, the same size, the same ground', () => {
    const splash = appJson.expo.plugins.find(
      (plugin): plugin is [string, Record<string, unknown>] =>
        Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
    )![1];
    expect(splash.image).toBe('./assets/progresso-mark-light.png');
    expect(splash.imageWidth).toBe(LAUNCH_MARK_WIDTH);
    expect(splash.backgroundColor).toBe(colors.background);

    render(<LaunchScreen ready={false} />);
    const logo = screen.getByTestId('launch-logo');
    expect(logo.props.source).toBe(PROGRESSO_MARK);
    expect(StyleSheet.flatten(logo.props.style)).toMatchObject({
      width: LAUNCH_MARK_WIDTH,
      height: 166,
    });
    expect(
      StyleSheet.flatten(screen.getByTestId('launch-screen').props.style).backgroundColor,
    ).toBe(colors.background);
  });

  it('is already whole as it takes over -- nothing fades or grows in -- and shows no photo', () => {
    render(<LaunchScreen ready={false} />);

    expect(opacityOf('launch-screen')).toBe(1);
    const logo = StyleSheet.flatten(screen.getByTestId('launch-logo').props.style);
    expect(logo.opacity).toBeUndefined();
    expect(logo.transform).toBeUndefined();
    expect(screen.queryByTestId('launch-photo')).toBeNull();
  });

  it('takes every touch while it shows, so nothing reaches the app opening behind it, and lets them through once ready', () => {
    const { rerender } = render(<LaunchScreen ready={false} />);
    expect(screen.getByTestId('launch-screen')).toHaveProp('pointerEvents', 'auto');

    rerender(<LaunchScreen ready />);
    expect(screen.getByTestId('launch-screen')).toHaveProp('pointerEvents', 'none');
  });

  it('still renders once ready (stays mounted through its own exit fade)', () => {
    const { rerender } = render(<LaunchScreen ready={false} />);

    rerender(<LaunchScreen ready />);

    expect(screen.getByTestId('launch-screen')).toBeTruthy();
  });
});
