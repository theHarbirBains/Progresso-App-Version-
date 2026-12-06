import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import type { StatTile } from '../design/StatTiles';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { TOP_SET_TURN_MS, TopSetsCycle } from './TopSetsCycle';

jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

const tiles: StatTile[] = ['bench', 'squat', 'row', 'curl', 'press', 'fly'].map((id) => ({
  key: id,
  testID: `top-${id}`,
  label: id,
  value: '100 kg × 5',
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(useReduceMotionPreference).mockReturnValue(false);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const shownIds = () =>
  tiles.map((tile) => tile.key).filter((id) => screen.queryByTestId(`top-${id}`));

describe('TopSetsCycle', () => {
  it('shows four of the week’s top sets, and in turn one gives way to another of the week’s', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    render(<TopSetsCycle testID="top" title="Top Sets" tiles={tiles} shown={4} />);

    expect(screen.getByTestId('top')).toHaveTextContent(/Top Sets/);
    expect(shownIds()).toEqual(['bench', 'squat', 'row', 'curl']);
    // Even tiles: one size, whatever each holds.
    const height = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`top-${id}`).props.style).height;
    expect(height('bench')).toBe(height('curl'));

    // The first place fades out and the first of the rest comes in where it was.
    await act(async () => {
      jest.advanceTimersByTime(TOP_SET_TURN_MS + 1000);
    });
    expect(shownIds()).toEqual(['squat', 'row', 'curl', 'press']);
    expect(shownIds()).toHaveLength(4);
  });

  it('holds still with every top set there under Reduce Motion, so none is only seen by waiting', async () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    render(<TopSetsCycle testID="top" title="Top Sets" tiles={tiles} shown={4} />);

    expect(shownIds()).toEqual(['bench', 'squat', 'row', 'curl', 'press', 'fly']);
    await act(async () => {
      jest.advanceTimersByTime(TOP_SET_TURN_MS * 3);
    });
    expect(shownIds()).toEqual(['bench', 'squat', 'row', 'curl', 'press', 'fly']);
  });

  it('with no more top sets than places, shows them all and never moves', async () => {
    render(<TopSetsCycle testID="top" title="Top Sets" tiles={tiles.slice(0, 2)} shown={4} />);

    expect(shownIds()).toEqual(['bench', 'squat']);
    await act(async () => {
      jest.advanceTimersByTime(TOP_SET_TURN_MS * 3);
    });
    expect(shownIds()).toEqual(['bench', 'squat']);
  });
});
