import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { CascadeIn } from './CascadeIn';
import { Text } from './Text';

function opacity(): unknown {
  return StyleSheet.flatten(screen.getByTestId('item').props.style).opacity;
}

describe('CascadeIn', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts from nothing, to pop in in its turn', () => {
    render(
      <CascadeIn index={3} testID="item">
        <Text>Pecs Appeal</Text>
      </CascadeIn>,
    );
    expect(opacity()).toBe(0);
    expect(screen.getByText('Pecs Appeal')).toBeTruthy();
  });

  it('is simply there under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    render(
      <CascadeIn index={3} testID="item">
        <Text>Pecs Appeal</Text>
      </CascadeIn>,
    );
    expect(opacity()).toBe(1);
  });
});
