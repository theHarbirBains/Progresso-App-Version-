import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { CrossFade, useSlideFrom } from './CrossFade';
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

describe('CrossFade -- blend', () => {
  it('lets what was there ease out, hidden from VoiceOver, while what is new comes in', () => {
    const { rerender } = render(
      <CrossFade blend swapKey="week" from="right">
        <Text>This week</Text>
      </CrossFade>,
    );
    expect(screen.getByText('This week')).toBeTruthy();

    rerender(
      <CrossFade blend swapKey="allTime" from="right">
        <Text>All time</Text>
      </CrossFade>,
    );
    // The new one is there; the old one, still leaving, is out of reach of VoiceOver and touch.
    expect(screen.getByText('All time')).toBeTruthy();
    expect(screen.queryByText('This week')).toBeNull();
    expect(screen.getByText('This week', { includeHiddenElements: true })).toBeTruthy();
  });

  it('brings back the same one when switched back before it has gone', () => {
    const { rerender } = render(
      <CrossFade blend swapKey="a">
        <Text>A</Text>
      </CrossFade>,
    );
    rerender(
      <CrossFade blend swapKey="b">
        <Text>B</Text>
      </CrossFade>,
    );
    rerender(
      <CrossFade blend swapKey="a">
        <Text>A</Text>
      </CrossFade>,
    );
    expect(screen.getAllByText('A')).toHaveLength(1);
    expect(screen.queryByText('B')).toBeNull();
  });
});

describe('useSlideFrom', () => {
  function Probe({ value }: { value: string }) {
    const from = useSlideFrom(value, ['week', 'allTime', 'nutrition']);
    return <Text testID="from">{from ?? 'none'}</Text>;
  }

  it('says a choice further along comes from the right, and one back from the left', () => {
    const { rerender } = render(<Probe value="week" />);
    expect(screen.getByTestId('from')).toHaveTextContent('none');
    rerender(<Probe value="nutrition" />);
    expect(screen.getByTestId('from')).toHaveTextContent('right');
    rerender(<Probe value="allTime" />);
    expect(screen.getByTestId('from')).toHaveTextContent('left');
  });
});
