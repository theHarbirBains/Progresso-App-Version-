import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { colors } from '../../design/theme';
import { withAlpha } from '../../theme/accentColor';
import { WeekBars } from './WeekBars';

const day = (key: string, fraction: number, selected = false) => ({
  key,
  letter: key.slice(-1),
  fraction,
  selected,
  accessibilityLabel: key,
});

describe('WeekBars', () => {
  it("fills each day in chalk and the day looked at in the accent -- Meet Day's charts", () => {
    render(
      <WeekBars
        testID="bars"
        accentColor="#D99A50"
        days={[day('d-1', 0.5), day('d-2', 0.8, true)]}
      />,
    );

    const fill = (key: string) =>
      StyleSheet.flatten(screen.getByTestId(`bars-${key}-fill`).props.style).backgroundColor;
    expect(fill('d-1')).toBe(withAlpha(colors.chalk, 0.45));
    expect(fill('d-2')).toBe('#D99A50');
  });
});
