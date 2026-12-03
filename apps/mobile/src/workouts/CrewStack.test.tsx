import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { CrewStack, type CrewMember } from './CrewStack';

const me: CrewMember = { key: 'me', name: 'Harbir', avatarUrl: null };
const sam: CrewMember = { key: 'sam', name: 'Sam', avatarUrl: null };
const jo: CrewMember = { key: 'jo', name: 'Jo', avatarUrl: null };

function opacityOf(testID: string): unknown {
  // The faces are hidden from VoiceOver, which reads the line alone.
  return StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style)
    .opacity;
}

describe('CrewStack', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the faces there as the page opens without popping them', () => {
    render(<CrewStack members={[me, sam]} summary="You and 1 other" testID="crew" />);
    expect(opacityOf('crew-face-me')).toBe(1);
    expect(opacityOf('crew-face-sam')).toBe(1);
  });

  it('pops in a face added after, from nothing', () => {
    const { rerender } = render(<CrewStack members={[me]} summary="Just you" testID="crew" />);
    rerender(<CrewStack members={[me, jo]} summary="You and 1 other" testID="crew" />);
    expect(opacityOf('crew-face-jo')).toBe(0);
  });

  it('just shows it under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const { rerender } = render(<CrewStack members={[me]} summary="Just you" testID="crew" />);
    rerender(<CrewStack members={[me, jo]} summary="You and 1 other" testID="crew" />);
    expect(opacityOf('crew-face-jo')).toBe(1);
  });

  it('counts past six faces as +N', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({
      key: `p${i}`,
      name: `P${i}`,
      avatarUrl: null,
    }));
    render(<CrewStack members={many} summary="You and 7 others" testID="crew" />);
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.queryByTestId('crew-face-p6', { includeHiddenElements: true })).toBeNull();
  });
});
