import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { OnboardingProgress } from './OnboardingProgress';

describe('OnboardingProgress', () => {
  it('renders a bar per part, each filled as far as its steps have gone', () => {
    render(
      <OnboardingProgress
        testID="progress"
        sections={[
          { steps: 6, done: 6 },
          { steps: 4, done: 1 },
          { steps: 3, done: 0 },
        ]}
      />,
    );

    // Each fill spans its bar, scaled from its left end to how far the part has gone.
    const share = (i: number) => {
      const style = StyleSheet.flatten(
        screen.getByTestId(`progress-section-${i}-fill`, { includeHiddenElements: true }).props
          .style,
      );
      expect(style.transformOrigin).toBe('left');
      return (style.transform as { scaleX: number }[])[0]!.scaleX;
    };
    expect(share(0)).toBe(1);
    expect(share(1)).toBe(0.25);
    expect(share(2)).toBe(0);
    expect(screen.queryByTestId('progress-section-3', { includeHiddenElements: true })).toBeNull();
  });
});
