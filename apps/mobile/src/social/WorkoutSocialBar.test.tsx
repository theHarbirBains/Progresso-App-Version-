import { fireEvent, render, screen } from '@testing-library/react-native';
import { Path } from 'react-native-svg';
import { haptic } from '../design/haptics';
import { WorkoutSocialBar } from './WorkoutSocialBar';

jest.mock('../design/haptics', () => ({ haptic: jest.fn() }));

const summary = (likedByMe: boolean) => ({ likeCount: 2, commentCount: 1, likedByMe });

function renderBar(likedByMe: boolean, onToggleLike = jest.fn()) {
  render(
    <WorkoutSocialBar
      testID="s"
      summary={summary(likedByMe)}
      onToggleLike={onToggleLike}
      onComments={jest.fn()}
      accentColor="#D99A50"
    />,
  );
  return onToggleLike;
}

describe('WorkoutSocialBar', () => {
  beforeEach(() => jest.mocked(haptic).mockClear());

  it('fills the heart in the accent once liked, an outline until then', () => {
    renderBar(false);
    expect(screen.UNSAFE_getByType(Path).props.fill).toBe('none');
    screen.unmount();

    renderBar(true);
    expect(screen.UNSAFE_getByType(Path).props.fill).toBe('#D99A50');
    expect(screen.UNSAFE_getByType(Path).props.stroke).toBe('#D99A50');
  });

  it('pops a like: a light tap, the heart springing, sparks ready to burst -- and likes it', () => {
    const onToggleLike = renderBar(false);

    expect(screen.getByTestId('s-like-spark-0')).toBeTruthy();
    expect(screen.getByTestId('s-like-spark-5')).toBeTruthy();
    fireEvent.press(screen.getByTestId('s-like'));

    expect(haptic).toHaveBeenCalledWith('light');
    expect(onToggleLike).toHaveBeenCalledTimes(1);
  });

  it('settles an unlike back with a softer tick', () => {
    const onToggleLike = renderBar(true);

    fireEvent.press(screen.getByTestId('s-like'));

    expect(haptic).toHaveBeenCalledWith('selection');
    expect(onToggleLike).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('s-like')).toHaveProp('accessibilityLabel', 'Unlike');
  });
});
