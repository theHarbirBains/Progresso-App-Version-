import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { PeopleTabs } from './PeopleTabs';

const people = [
  { key: 'me', label: 'You', avatarUrl: null },
  { key: 'sam', label: 'Sam', avatarUrl: null },
];

describe('PeopleTabs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('marks the person shown, and moves to another with a selection tick', () => {
    const onSelect = jest.fn();
    render(
      <PeopleTabs
        people={people}
        active="me"
        onSelect={onSelect}
        accentColor="#E8A33D"
        testID="tabs"
      />,
    );
    expect(screen.getByTestId('tabs-me')).toHaveProp('accessibilityState', { selected: true });
    expect(screen.getByTestId('tabs-sam')).toHaveProp('accessibilityState', { selected: false });

    fireEvent.press(screen.getByTestId('tabs-sam'));
    expect(onSelect).toHaveBeenCalledWith('sam');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('feels nothing for the tab already shown', () => {
    render(
      <PeopleTabs
        people={people}
        active="me"
        onSelect={jest.fn()}
        accentColor="#E8A33D"
        testID="tabs"
      />,
    );
    fireEvent.press(screen.getByTestId('tabs-me'));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });
});
