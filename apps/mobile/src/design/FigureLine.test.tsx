import { render, screen } from '@testing-library/react-native';
import { FigureLine } from './FigureLine';

describe('FigureLine', () => {
  it('reads as one line: each figure with its words, apart by a dot', () => {
    render(
      <FigureLine
        testID="line"
        figures={[
          { value: '1,204', words: 'sets', testID: 'sets' },
          { value: '48.2 km', testID: 'distance' },
          { value: '3 of 7', words: 'days logged' },
        ]}
      />,
    );

    expect(screen.getByTestId('line')).toHaveTextContent(
      '1,204 sets · 48.2 km · 3 of 7 days logged',
    );
    expect(screen.getByTestId('sets')).toHaveTextContent('1,204 sets');
  });

  it('draws nothing with no figures', () => {
    render(<FigureLine testID="line" figures={[]} />);
    expect(screen.queryByTestId('line')).toBeNull();
  });
});
