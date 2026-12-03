import { render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { UnreadLight } from './UnreadLight';

describe('UnreadLight', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows a light while unread', () => {
    render(<UnreadLight lit color="#E8A33D" testID="light" />);
    expect(screen.getByTestId('light')).toBeTruthy();
  });

  it('is nothing at all for something already read', () => {
    const { toJSON } = render(<UnreadLight lit={false} color="#E8A33D" testID="light" />);
    expect(toJSON()).toBeNull();
  });

  it('is no longer unread the moment it is read, while it goes out', () => {
    const { rerender, toJSON } = render(<UnreadLight lit color="#E8A33D" testID="light" />);
    rerender(<UnreadLight lit={false} delay={90} color="#E8A33D" testID="light" />);
    expect(screen.queryByTestId('light')).toBeNull();
    // Still drawn, fading.
    expect(toJSON()).not.toBeNull();
  });

  it('just goes under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const { rerender, toJSON } = render(<UnreadLight lit color="#E8A33D" testID="light" />);
    rerender(<UnreadLight lit={false} color="#E8A33D" testID="light" />);
    expect(toJSON()).toBeNull();
  });
});
