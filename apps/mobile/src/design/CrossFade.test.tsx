import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { CrossFade } from './CrossFade';
import { Text } from './Text';

function opacity(): unknown {
  return StyleSheet.flatten(screen.getByTestId('fade').props.style).opacity;
}

describe('CrossFade', () => {
  it('leaves the page opening alone', () => {
    render(
      <CrossFade swapKey="a" testID="fade">
        <Text>A</Text>
      </CrossFade>,
    );
    expect(opacity()).toBe(1);
  });

  it('fades what a switch brings in up from nothing', () => {
    const { rerender } = render(
      <CrossFade swapKey="a" testID="fade">
        <Text>A</Text>
      </CrossFade>,
    );
    rerender(
      <CrossFade swapKey="b" testID="fade">
        <Text>B</Text>
      </CrossFade>,
    );
    expect(screen.getByText('B')).toBeTruthy();
    expect(opacity()).toBe(0);
  });

  it('slides in from the side it is given, as it fades', () => {
    const { rerender } = render(
      <CrossFade swapKey="stats" from="right" testID="fade">
        <Text>Stats</Text>
      </CrossFade>,
    );
    rerender(
      <CrossFade swapKey="prs" from="right" testID="fade">
        <Text>PRs</Text>
      </CrossFade>,
    );
    const right = StyleSheet.flatten(screen.getByTestId('fade').props.style);
    expect((right.transform as { translateX: number }[])[0]!.translateX).toBeGreaterThan(0);

    rerender(
      <CrossFade swapKey="stats" from="left" testID="fade">
        <Text>Stats</Text>
      </CrossFade>,
    );
    const left = StyleSheet.flatten(screen.getByTestId('fade').props.style);
    expect((left.transform as { translateX: number }[])[0]!.translateX).toBeLessThan(0);
  });
});
