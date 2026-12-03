import { render, renderHook, screen } from '@testing-library/react-native';
import { haptic } from '../design/haptics';
import { RecordMark } from '../design/RecordMark';
import { RecordSweep } from '../design/RecordSweep';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import type { RecordMark as RecordKind } from './progression';
import { useSetMoments } from './useSetMoments';

jest.mock('../design/haptics', () => ({ haptic: jest.fn() }));
jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

describe('useSetMoments', () => {
  beforeEach(() => jest.mocked(haptic).mockClear());

  it('ticks once as a set is done, and stays quiet for one shown already done', () => {
    const { rerender } = renderHook(({ done }: { done: boolean }) => useSetMoments(done, null), {
      initialProps: { done: false },
    });
    expect(haptic).not.toHaveBeenCalled();
    rerender({ done: true });
    expect(haptic).toHaveBeenCalledWith('selection');
    expect(haptic).toHaveBeenCalledTimes(1);

    jest.mocked(haptic).mockClear();
    renderHook(() => useSetMoments(true, null));
    expect(haptic).not.toHaveBeenCalled();
  });

  it('celebrates a record set while it shows -- success, a fresh mark, a flash -- never one already set', () => {
    const { result, rerender } = renderHook(
      ({ record }: { record: RecordKind | null }) => useSetMoments(true, record),
      { initialProps: { record: null as RecordKind | null } },
    );
    rerender({ record: 'PR' });
    expect(haptic).toHaveBeenCalledWith('success');
    expect(haptic).not.toHaveBeenCalledWith('selection');
    expect(result.current).toEqual({ fresh: true, flash: 1 });

    jest.mocked(haptic).mockClear();
    const reopened = renderHook(() => useSetMoments(true, 'PR'));
    expect(haptic).not.toHaveBeenCalled();
    expect(reopened.result.current).toEqual({ fresh: false, flash: 0 });
  });
});

describe('RecordMark', () => {
  it('says its record in words, for VoiceOver too', () => {
    const { rerender } = render(<RecordMark testID="m" kind="PR" color="#D99A50" />);
    expect(screen.getByTestId('m')).toHaveTextContent('PR');
    expect(screen.getByLabelText('Personal record')).toBeTruthy();
    rerender(<RecordMark testID="m" kind="1RM" color="#D99A50" />);
    expect(screen.getByLabelText('One rep max')).toBeTruthy();
  });
});

describe('RecordSweep', () => {
  it('sweeps once over the row, under its touches -- and not at all under Reduce Motion', () => {
    const { unmount } = render(<RecordSweep testID="s" color="#D99A50" />);
    expect(screen.getByTestId('s')).toHaveProp('pointerEvents', 'none');
    unmount();

    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    render(<RecordSweep testID="s" color="#D99A50" />);
    expect(screen.queryByTestId('s')).toBeNull();
    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
  });
});
