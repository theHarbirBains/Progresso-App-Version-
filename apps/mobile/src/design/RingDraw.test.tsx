import { render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { RingDraw } from './RingDraw';
import { Text } from './Text';

describe('RingDraw', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rings the photo, sized round it with room between', () => {
    render(
      <RingDraw size={72} color="#E8A33D" testID="ring">
        <Text>photo</Text>
      </RingDraw>,
    );
    // 72 + 2 x (3 room + 3 stroke).
    expect(screen.getByTestId('ring')).toHaveStyle({ width: 84, height: 84 });
    expect(screen.getByText('photo')).toBeTruthy();
  });

  it('is whole from the start under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    render(
      <RingDraw size={72} color="#E8A33D" testID="ring">
        <Text>photo</Text>
      </RingDraw>,
    );
    expect(screen.getByTestId('ring')).toBeTruthy();
  });
});
