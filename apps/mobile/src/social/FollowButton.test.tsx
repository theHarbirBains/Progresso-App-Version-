import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { FollowButton } from './FollowButton';

function renderButton(status: 'none' | 'pending' | 'accepted', onFollow = jest.fn()) {
  return render(
    <FollowButton testID="person" status={status} onFollow={onFollow} onUnfollow={jest.fn()} />,
  );
}

describe('FollowButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('says Follow, Requested or Following by where you stand', () => {
    const { rerender } = renderButton('none');
    expect(screen.getByTestId('person-follow')).toHaveTextContent('Follow');
    rerender(
      <FollowButton testID="person" status="pending" onFollow={jest.fn()} onUnfollow={jest.fn()} />,
    );
    expect(screen.getByTestId('person-requested')).toHaveTextContent('Requested');
    rerender(
      <FollowButton
        testID="person"
        status="accepted"
        onFollow={jest.fn()}
        onUnfollow={jest.fn()}
      />,
    );
    expect(screen.getByTestId('person-following')).toHaveTextContent('Following');
  });

  it('keeps every state the same width, so it changes in place', () => {
    renderButton('none');
    expect(StyleSheet.flatten(screen.getByTestId('person-morph').props.style).minWidth).toBe(104);
  });

  it("morphs with a light tap when a tap's answer comes back", () => {
    const onFollow = jest.fn();
    const { rerender } = renderButton('none', onFollow);
    fireEvent.press(screen.getByTestId('person-follow'));
    expect(onFollow).toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();

    rerender(
      <FollowButton testID="person" status="pending" onFollow={onFollow} onUnfollow={jest.fn()} />,
    );

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
    expect(screen.getByTestId('person-requested')).toBeTruthy();
  });

  it('just changes, with nothing felt, when nobody tapped (the list read again)', () => {
    const { rerender } = renderButton('none');
    rerender(
      <FollowButton
        testID="person"
        status="accepted"
        onFollow={jest.fn()}
        onUnfollow={jest.fn()}
      />,
    );
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(screen.getByTestId('person-following')).toBeTruthy();
  });

  it('still taps under Reduce Motion, with no spring', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const { rerender } = renderButton('none');
    fireEvent.press(screen.getByTestId('person-follow'));
    rerender(
      <FollowButton testID="person" status="pending" onFollow={jest.fn()} onUnfollow={jest.fn()} />,
    );
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
    const style = StyleSheet.flatten(screen.getByTestId('person-morph').props.style);
    expect(style.opacity).toBe(1);
  });
});
