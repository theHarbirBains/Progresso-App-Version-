import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { haptic } from '../design/haptics';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { FINISH_HOLD_MS, FINISH_LIGHT_MS, FinishMoment } from './FinishMoment';

jest.mock('../design/haptics', () => ({ haptic: jest.fn() }));
jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

const totals = { durationMinutes: 62, totalSets: 18, totalVolumeKg: 5000, recordCount: 2 };

describe('FinishMoment', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(haptic).mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('lights the three big lights one by one -- a tick each, success on the third', () => {
    render(<FinishMoment testID="f" totals={null} weightUnit="kg" onDone={jest.fn()} />);
    expect(screen.getByText('Workout complete')).toBeTruthy();
    expect(haptic).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(FINISH_LIGHT_MS * 2);
    });
    expect(jest.mocked(haptic).mock.calls).toEqual([['selection'], ['selection']]);
    act(() => {
      jest.advanceTimersByTime(FINISH_LIGHT_MS);
    });
    expect(haptic).toHaveBeenLastCalledWith('success');
  });

  it("rolls in the saved workout's totals -- time, sets, volume in the person's unit, records -- and reads them as one sentence", () => {
    render(<FinishMoment testID="f" totals={totals} weightUnit="lb" onDone={jest.fn()} />);

    expect(screen.getByTestId('f-time')).toHaveTextContent('1h 2m');
    expect(screen.getByTestId('f-sets')).toHaveTextContent('18');
    expect(screen.getByTestId('f-volume')).toHaveTextContent('11,023 lb');
    expect(screen.getByTestId('f-records')).toHaveTextContent('2');
    expect(
      screen.getByLabelText('Workout complete. Time 1h 2m, Sets 18, Volume 11,023 lb, Records 2.'),
    ).toBeTruthy();
  });

  it('says a dash, never 0, for a time or volume it has none of', () => {
    render(
      <FinishMoment
        testID="f"
        totals={{ durationMinutes: null, totalSets: 0, totalVolumeKg: 0, recordCount: 0 }}
        weightUnit="kg"
        onDone={jest.fn()}
      />,
    );
    expect(screen.getByTestId('f-time')).toHaveTextContent('—');
    expect(screen.getByTestId('f-volume')).toHaveTextContent('—');
  });

  it('gives way to Share after a beat once the totals are in, or at once on a tap', () => {
    const onDone = jest.fn();
    const { rerender } = render(
      <FinishMoment testID="f" totals={null} weightUnit="kg" onDone={onDone} />,
    );
    act(() => {
      jest.advanceTimersByTime(FINISH_LIGHT_MS * 3 + FINISH_HOLD_MS + 500);
    });
    // Waiting on the totals.
    expect(onDone).not.toHaveBeenCalled();

    rerender(<FinishMoment testID="f" totals={totals} weightUnit="kg" onDone={onDone} />);
    act(() => {
      jest.advanceTimersByTime(FINISH_HOLD_MS + 500);
    });
    expect(onDone).toHaveBeenCalledTimes(1);

    const tapped = jest.fn();
    render(<FinishMoment testID="g" totals={totals} weightUnit="kg" onDone={tapped} />);
    fireEvent.press(screen.getByLabelText(/^Workout complete\. Time/, { exact: false }));
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(tapped).toHaveBeenCalledTimes(1);
  });

  it('under Reduce Motion: lit at once, success at once', () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    render(<FinishMoment testID="f" totals={totals} weightUnit="kg" onDone={jest.fn()} />);
    expect(haptic).toHaveBeenCalledWith('success');
    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
  });
});
