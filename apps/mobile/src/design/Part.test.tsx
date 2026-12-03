import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from './Text';
import { Part } from './Part';
import { colors } from './theme';

describe('Part', () => {
  it('is a titled part of a page on a hairline, its title a header -- no card', () => {
    render(
      <Part testID="part" title="Its figures">
        <Text>Inside</Text>
      </Part>,
    );
    const part = screen.getByTestId('part');
    expect(StyleSheet.flatten(part.props.style).borderTopColor).toBe(colors.hairlineStrong);
    expect(screen.getByRole('header')).toHaveTextContent('Its figures');
    expect(part).toHaveTextContent(/Its figures.*Inside/);
  });

  it('has no hairline as the first part of a page', () => {
    render(
      <Part testID="part" title="First" first>
        <Text>Inside</Text>
      </Part>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('part').props.style).borderTopWidth).toBe(0);
  });

  it('offers one quiet action beside its title', () => {
    const onPress = jest.fn();
    render(
      <Part title="Your Details" action={{ label: 'Edit', onPress, testID: 'edit' }}>
        <Text>Inside</Text>
      </Part>,
    );
    fireEvent.press(screen.getByTestId('edit'));
    expect(onPress).toHaveBeenCalled();
  });
});
