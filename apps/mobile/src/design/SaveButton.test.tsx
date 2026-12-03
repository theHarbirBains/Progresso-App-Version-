import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { SAVED_MS, SaveButton, useSavedFlash } from './SaveButton';

function Form() {
  const { saved, flash } = useSavedFlash();
  return <SaveButton testID="save" label="Save Changes" saved={saved} onPress={flash} />;
}

describe('SaveButton', () => {
  it('says Saved with a tick and a success tap as a save lands, then goes back', () => {
    jest.useFakeTimers();
    (Haptics.notificationAsync as jest.Mock).mockClear();
    render(<Form />);
    expect(screen.getByTestId('save')).toHaveTextContent(/Save Changes/);

    fireEvent.press(screen.getByTestId('save'));
    expect(screen.getByTestId('save')).toHaveTextContent(/Saved/);
    expect(screen.getByTestId('save')).toHaveProp('accessibilityLabel', 'Saved');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');

    act(() => {
      jest.advanceTimersByTime(SAVED_MS);
    });
    expect(screen.getByTestId('save')).toHaveTextContent(/Save Changes/);
    jest.useRealTimers();
  });
});
