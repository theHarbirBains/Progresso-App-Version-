import { render, screen } from '@testing-library/react-native';
import { ProgressEmptyState } from './ProgressEmptyState';

describe('ProgressEmptyState', () => {
  it('renders the given title', () => {
    render(
      <ProgressEmptyState
        title="No workouts yet. A week fills in as workouts are finished."
        testID="empty"
      />,
    );

    expect(screen.getByTestId('empty')).toHaveTextContent(
      'No workouts yet. A week fills in as workouts are finished.',
    );
  });
});
