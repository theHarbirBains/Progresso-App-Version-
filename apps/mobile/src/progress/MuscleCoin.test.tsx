import { render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import * as screenFocus from '../navigation/useScreenFocused';
import { muscleActivity } from './muscleActivity';
import { MuscleCoin } from './MuscleCoin';

const NOW = new Date(2026, 10, 25, 15, 0);
const activity = muscleActivity(
  [
    {
      workoutId: 'w1',
      performedAt: new Date(2026, 10, 25, 9).toISOString(),
      exerciseId: 'bench',
      exerciseName: 'Bench Press',
      muscleGroup: 'chest',
      measurementType: 'weight_reps',
      sets: [{ weightKg: 100, reps: 5, isDrop: false }],
    },
  ],
  7,
  NOW,
  () => [],
);

afterEach(() => jest.restoreAllMocks());

describe('MuscleCoin', () => {
  it('turns round and round, its front and back the two faces', () => {
    const loop = jest.spyOn(Animated, 'loop');
    render(<MuscleCoin activity={activity} selected={null} height={340} sideBySideHeight={270} />);

    expect(screen.getByTestId('muscle-activity-coin')).toBeTruthy();
    expect(screen.getByTestId('muscle-activity-figure-front')).toBeTruthy();
    expect(screen.getByTestId('muscle-activity-rear-back')).toBeTruthy();
    expect(loop).toHaveBeenCalledTimes(1);
  });

  it('rests while its page is not the one in view', () => {
    jest.spyOn(screenFocus, 'useScreenFocused').mockReturnValue(false);
    const loop = jest.spyOn(Animated, 'loop');
    render(<MuscleCoin activity={activity} selected={null} height={340} sideBySideHeight={270} />);

    expect(loop).not.toHaveBeenCalled();
  });

  it('holds still under Reduce Motion: the front and the back side by side', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const loop = jest.spyOn(Animated, 'loop');
    render(<MuscleCoin activity={activity} selected={null} height={340} sideBySideHeight={270} />);

    expect(screen.getByTestId('muscle-activity-coin-still')).toBeTruthy();
    expect(screen.queryByTestId('muscle-activity-coin')).toBeNull();
    expect(screen.getByText('Front')).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expect(loop).not.toHaveBeenCalled();
  });
});
