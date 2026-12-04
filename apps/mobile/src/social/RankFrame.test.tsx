import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { TIERS } from '../achievements/ranks';
import { PICTURE_SHARE, RankFramed } from './RankFrame';

const picture = <Text testID="picture">S</Text>;

describe('RankFramed', () => {
  it('is just the picture with no peak to show -- a rank hidden, or an API from before frames', () => {
    render(
      <RankFramed peak={undefined} size={44} testID="frame">
        {picture}
      </RankFramed>,
    );
    expect(screen.getByTestId('picture')).toBeTruthy();
    expect(screen.queryByTestId('frame')).toBeNull();
  });

  it('wears the frame of the rank its peak reached -- Bronze from nothing', () => {
    const view = render(
      <RankFramed peak={0} size={44} testID="frame">
        {picture}
      </RankFramed>,
    );
    expect(screen.getByTestId('frame-bronze')).toBeTruthy();
    view.rerender(
      <RankFramed peak={30_000} size={44} testID="frame">
        {picture}
      </RankFramed>,
    );
    expect(screen.getByTestId('frame-legacy')).toBeTruthy();
  });

  it('draws every rank', () => {
    for (const tier of TIERS) {
      const view = render(
        <RankFramed peak={tier.floor} size={44} testID="frame">
          {picture}
        </RankFramed>,
      );
      expect(screen.getByTestId(`frame-${tier.id}`)).toBeTruthy();
      view.unmount();
    }
  });

  it('keeps a list row as it was, the picture smaller within its frame', () => {
    render(
      <RankFramed peak={2_000} size={44} testID="frame">
        {picture}
      </RankFramed>,
    );
    expect(screen.getByTestId('frame').props.style).toEqual({ width: 44, height: 44 });
    expect(screen.getByTestId('frame-gold').props.style).toEqual({
      transform: [{ scale: PICTURE_SHARE }],
    });
  });

  it("gives a profile's picture a bigger box instead, the picture as big as it was", () => {
    render(
      <RankFramed peak={2_000} size={72 / PICTURE_SHARE} pictureSize={72} entrance testID="frame">
        {picture}
      </RankFramed>,
    );
    expect(screen.getByTestId('frame-gold').props.style).toBeUndefined();
  });
});
