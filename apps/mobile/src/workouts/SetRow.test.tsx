import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetRow } from './SetRow';

const baseProps = {
  setId: 'set-1',
  setIndex: 1,
  weight: '',
  reps: '',
  completed: false,
  canComplete: false,
  onChangeWeight: jest.fn(),
  onChangeReps: jest.fn(),
  onToggleComplete: jest.fn(),
  accentColor: '#2F80FF',
  onAccentColor: '#06201C',
  testID: 'set-row',
};

describe('SetRow', () => {
  it('shows the set index', () => {
    render(<SetRow {...baseProps} setIndex={3} />);
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('calls onChangeWeight/onChangeReps as the user types', () => {
    const onChangeWeight = jest.fn();
    const onChangeReps = jest.fn();
    render(<SetRow {...baseProps} onChangeWeight={onChangeWeight} onChangeReps={onChangeReps} />);

    fireEvent.changeText(screen.getByTestId('set-row-weight'), '100');
    fireEvent.changeText(screen.getByTestId('set-row-reps'), '8');

    expect(onChangeWeight).toHaveBeenCalledWith('set-1', '100');
    expect(onChangeReps).toHaveBeenCalledWith('set-1', '8');
  });

  it('disables the complete control until weight and reps are valid', () => {
    render(<SetRow {...baseProps} canComplete={false} />);

    expect(screen.getByTestId('set-row-complete').props.accessibilityState.disabled).toBe(true);
  });

  it('enables the complete control once weight and reps are valid', () => {
    const onToggleComplete = jest.fn();
    render(<SetRow {...baseProps} canComplete={true} onToggleComplete={onToggleComplete} />);

    const button = screen.getByTestId('set-row-complete');
    expect(button.props.accessibilityState.disabled).toBe(false);

    fireEvent.press(button);
    expect(onToggleComplete).toHaveBeenCalled();
  });

  it('visually indicates completion using the accent color', () => {
    render(<SetRow {...baseProps} completed={true} weight="100" reps="8" />);

    const button = screen.getByTestId('set-row-complete');
    const merged = Object.assign({}, ...[button.props.style].flat());
    expect(merged.backgroundColor).toBe('#2F80FF');
  });

  it('locks weight/reps inputs once the set is completed', () => {
    render(<SetRow {...baseProps} completed={true} weight="100" reps="8" />);

    expect(screen.getByTestId('set-row-weight').props.editable).toBe(false);
    expect(screen.getByTestId('set-row-reps').props.editable).toBe(false);
  });

  it('always allows un-completing a completed set', () => {
    render(<SetRow {...baseProps} completed={true} canComplete={false} />);

    expect(screen.getByTestId('set-row-complete').props.accessibilityState.disabled).toBe(false);
  });

  it('offers no remove control when onRemove is omitted', () => {
    render(<SetRow {...baseProps} />);

    expect(screen.queryByTestId('set-row-remove')).toBeNull();
  });

  it('swipes away to be removed, by id -- and VoiceOver removes it from its lights', () => {
    const onRemove = jest.fn();
    render(<SetRow {...baseProps} setId="set-9" onRemove={onRemove} />);

    // No button: the row swipes (SwipeToRemove.test.tsx).
    expect(screen.queryByTestId('set-row-remove')).toBeNull();
    expect(screen.getByTestId('set-row-swipe')).toBeTruthy();
    const lights = screen.getByTestId('set-row-lights');
    expect(lights.props.accessibilityActions).toEqual([{ name: 'remove', label: 'Remove set 1' }]);
    fireEvent(lights, 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });

    expect(onRemove).toHaveBeenCalledWith('set-9');
  });

  it("doesn't swipe where removing isn't offered", () => {
    render(<SetRow {...baseProps} />);
    expect(screen.queryByTestId('set-row-swipe')).toBeNull();
    expect(screen.getByTestId('set-row-lights').props.accessibilityActions).toBeUndefined();
  });
});

describe('SetRow render behaviour', () => {
  it('is memoised, so unchanged rows can skip re-rendering while the user types into another row', () => {
    expect((SetRow as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'));
  });

  it('reports the set it belongs to, so a stable handler can serve every row', () => {
    const onChangeWeight = jest.fn();
    render(<SetRow {...baseProps} setId="set-9" onChangeWeight={onChangeWeight} />);
    fireEvent.changeText(screen.getByTestId('set-row-weight'), '42');
    expect(onChangeWeight).toHaveBeenCalledWith('set-9', '42');
  });
});

describe('SetRow by what the exercise measures', () => {
  it('shows BW in place of a weight field for a bodyweight exercise', () => {
    render(<SetRow {...baseProps} measurementType="bodyweight" />);

    expect(screen.getByTestId('set-row-bodyweight')).toHaveTextContent('BW');
    expect(screen.queryByTestId('set-row-weight')).toBeNull();
    expect(screen.getByTestId('set-row-reps')).toBeTruthy();
  });

  it('shows one time field for a timed exercise, and reports what is typed', () => {
    const onChangeDuration = jest.fn();
    render(
      <SetRow
        {...baseProps}
        measurementType="timed"
        duration=""
        onChangeDuration={onChangeDuration}
      />,
    );

    expect(screen.queryByTestId('set-row-weight')).toBeNull();
    expect(screen.queryByTestId('set-row-reps')).toBeNull();
    fireEvent.changeText(screen.getByTestId('set-row-time'), '1:30');

    expect(onChangeDuration).toHaveBeenCalledWith('set-1', '1:30');
    expect(screen.getByLabelText('Set 1 time, in seconds or minutes and seconds')).toBeTruthy();
  });

  it("locks a completed timed set's field", () => {
    render(<SetRow {...baseProps} measurementType="timed" duration="1:30" completed />);

    expect(screen.getByTestId('set-row-time').props.editable).toBe(false);
  });
});
