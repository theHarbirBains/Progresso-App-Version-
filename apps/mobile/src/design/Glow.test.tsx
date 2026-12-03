import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { Glow } from './Glow';

jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

describe('Glow', () => {
  it('breathes a halo of its colour behind the action, in its shape', () => {
    render(
      <Glow testID="g" color="#D99A50">
        <Text>Start Workout</Text>
      </Glow>,
    );

    const halo = StyleSheet.flatten(screen.getByTestId('g').props.style);
    expect(halo).toMatchObject({ position: 'absolute', shadowColor: '#D99A50', borderRadius: 12 });
    expect(screen.getByText('Start Workout')).toBeTruthy();
  });

  it('is not there at all under Reduce Motion', () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    render(
      <Glow testID="g" color="#D99A50">
        <Text>Start Workout</Text>
      </Glow>,
    );

    expect(screen.queryByTestId('g')).toBeNull();
    expect(screen.getByText('Start Workout')).toBeTruthy();
  });
});
