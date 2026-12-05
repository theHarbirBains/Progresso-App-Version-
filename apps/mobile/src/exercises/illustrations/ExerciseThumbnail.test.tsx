import { render, screen } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { ExerciseThumbnail } from './ExerciseIllustration';

// An exercise without renders keeps its drawings: here no exercise has been rendered.
jest.mock('./renders.generated', () => ({
  EXERCISE_RENDERS: {},
  RENDER_ANCHORS: ['hands', 'feet', 'hip', 'knee', 'ankle', 'hips', 'torso', 'shoulders', 'head'],
}));

describe('without renders', () => {
  it('draws the list thumbnail', () => {
    render(<ExerciseThumbnail slug="db-bench-press" size={44} testID="thumb" />);
    expect(screen.getByTestId('thumb')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });
});
