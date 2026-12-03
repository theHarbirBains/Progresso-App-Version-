import { render, screen } from '@testing-library/react-native';
import { Text } from '../design/Text';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { EmblemGlint } from './EmblemGlint';

describe('EmblemGlint', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lays one glint over the emblem as it appears, never taking a touch', () => {
    render(
      <EmblemGlint size={44} color="#D4AF37" testID="glint">
        <Text>emblem</Text>
      </EmblemGlint>,
    );
    expect(screen.getByText('emblem')).toBeTruthy();
    expect(screen.getByTestId('glint')).toHaveProp('pointerEvents', 'none');
  });

  it('has none under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    render(
      <EmblemGlint size={44} color="#D4AF37" testID="glint">
        <Text>emblem</Text>
      </EmblemGlint>,
    );
    expect(screen.queryByTestId('glint')).toBeNull();
    expect(screen.getByText('emblem')).toBeTruthy();
  });
});
