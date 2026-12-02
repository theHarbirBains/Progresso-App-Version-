import { usePreventRemove } from '@react-navigation/native';
import { renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { useDiscardDraftGuard } from './useDiscardDraftGuard';

jest.mock('@react-navigation/native', () => ({
  usePreventRemove: jest.fn(),
}));

const copy = { title: 'Discard this workout?', message: "What you've entered isn't saved." };
const action = { type: 'GO_BACK' } as const;

function leave() {
  const [, onLeave] = jest.mocked(usePreventRemove).mock.calls.at(-1)!;
  onLeave({ data: { action } });
}

describe('useDiscardDraftGuard', () => {
  beforeEach(() => jest.mocked(usePreventRemove).mockClear());

  it('holds the page only while there is something unsaved', () => {
    const navigation = { dispatch: jest.fn() };
    const { rerender } = renderHook(
      ({ unsaved }: { unsaved: boolean }) => useDiscardDraftGuard(navigation, unsaved, copy),
      { initialProps: { unsaved: false } },
    );
    expect(jest.mocked(usePreventRemove).mock.calls.at(-1)![0]).toBe(false);

    rerender({ unsaved: true });
    expect(jest.mocked(usePreventRemove).mock.calls.at(-1)![0]).toBe(true);
  });

  it('asks before leaving, and leaves exactly as asked only on Discard', () => {
    const navigation = { dispatch: jest.fn() };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderHook(() => useDiscardDraftGuard(navigation, true, copy));

    leave();

    expect(alert).toHaveBeenCalledWith(copy.title, copy.message, expect.any(Array));
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((button) => button.text)).toEqual(['Keep Editing', 'Discard']);

    buttons.find((button) => button.text === 'Keep Editing')?.onPress?.();
    expect(navigation.dispatch).not.toHaveBeenCalled();

    buttons.find((button) => button.text === 'Discard')?.onPress?.();
    expect(navigation.dispatch).toHaveBeenCalledWith(action);
    alert.mockRestore();
  });
});
