import { render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { MembershipCards } from './MembershipCards';

afterEach(() => jest.restoreAllMocks());

describe('MembershipCards', () => {
  it('shows the membership it opens on as chosen at once, with nothing springing', () => {
    const spring = jest.spyOn(Animated, 'spring');
    render(<MembershipCards testID="cards" value="workouts" onChoose={jest.fn()} />);

    expect(screen.getByTestId('cards-chosen-workouts')).toBeTruthy();
    expect(screen.queryByTestId('cards-chosen-everything')).toBeNull();
    expect(spring).not.toHaveBeenCalled();
  });

  it('springs the check in on a membership chosen while the cards are showing', () => {
    const spring = jest.spyOn(Animated, 'spring');
    const { rerender } = render(
      <MembershipCards testID="cards" value="workouts" onChoose={jest.fn()} />,
    );

    rerender(<MembershipCards testID="cards" value="everything" onChoose={jest.fn()} />);

    expect(screen.getByTestId('cards-chosen-everything')).toBeTruthy();
    expect(screen.queryByTestId('cards-chosen-workouts')).toBeNull();
    expect(spring).toHaveBeenCalledTimes(1);
  });

  it('just shows the new check under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const spring = jest.spyOn(Animated, 'spring');
    const { rerender } = render(
      <MembershipCards testID="cards" value="workouts" onChoose={jest.fn()} />,
    );

    rerender(<MembershipCards testID="cards" value="everything" onChoose={jest.fn()} />);

    expect(screen.getByTestId('cards-chosen-everything')).toBeTruthy();
    expect(spring).not.toHaveBeenCalled();
  });
});
