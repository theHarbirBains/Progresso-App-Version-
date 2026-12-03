import { fireEvent, render, screen } from '@testing-library/react-native';
import { discardSetTimer } from './setTimers';
import { UnilateralSetRow } from './UnilateralSetRow';

const baseProps = {
  setIndex: 1,
  left: { id: 'left-set', weight: '', reps: '' },
  right: { id: 'right-set', weight: '', reps: '' },
  completed: false,
  canComplete: false,
  onChangeWeight: jest.fn(),
  onChangeReps: jest.fn(),
  onToggleComplete: jest.fn(),
  accentColor: '#2F80FF',
  onAccentColor: '#06201C',
  testID: 'unilateral-set',
};

describe('UnilateralSetRow', () => {
  it("shows the set index and both sides' weight/reps", () => {
    render(
      <UnilateralSetRow
        {...baseProps}
        left={{ id: 'left-set', weight: '42.5', reps: '10' }}
        right={{ id: 'right-set', weight: '40', reps: '10' }}
      />,
    );

    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByTestId('unilateral-set-left-weight').props.value).toBe('42.5');
    expect(screen.getByTestId('unilateral-set-left-reps').props.value).toBe('10');
    expect(screen.getByTestId('unilateral-set-right-weight').props.value).toBe('40');
    expect(screen.getByTestId('unilateral-set-right-reps').props.value).toBe('10');
  });

  it("routes each input's changes with its own side", () => {
    const onChangeWeight = jest.fn();
    const onChangeReps = jest.fn();
    render(
      <UnilateralSetRow
        {...baseProps}
        onChangeWeight={onChangeWeight}
        onChangeReps={onChangeReps}
      />,
    );

    fireEvent.changeText(screen.getByTestId('unilateral-set-left-weight'), '42.5');
    fireEvent.changeText(screen.getByTestId('unilateral-set-right-weight'), '40');
    fireEvent.changeText(screen.getByTestId('unilateral-set-left-reps'), '10');
    fireEvent.changeText(screen.getByTestId('unilateral-set-right-reps'), '8');

    expect(onChangeWeight).toHaveBeenCalledWith('left-set', '42.5');
    expect(onChangeWeight).toHaveBeenCalledWith('right-set', '40');
    expect(onChangeReps).toHaveBeenCalledWith('left-set', '10');
    expect(onChangeReps).toHaveBeenCalledWith('right-set', '8');
  });

  it('disables Complete until canComplete is true', () => {
    render(<UnilateralSetRow {...baseProps} canComplete={false} />);

    expect(screen.getByTestId('unilateral-set-complete').props.accessibilityState.disabled).toBe(
      true,
    );
  });

  it('enables Complete once canComplete is true, and calls onToggleComplete when pressed', () => {
    const onToggleComplete = jest.fn();
    render(<UnilateralSetRow {...baseProps} canComplete onToggleComplete={onToggleComplete} />);

    const button = screen.getByTestId('unilateral-set-complete');
    expect(button.props.accessibilityState.disabled).toBe(false);

    fireEvent.press(button);
    expect(onToggleComplete).toHaveBeenCalled();
  });

  it("locks both sides' inputs once completed, but still allows toggling back off", () => {
    render(<UnilateralSetRow {...baseProps} completed canComplete={false} />);

    expect(screen.getByTestId('unilateral-set-left-weight').props.editable).toBe(false);
    expect(screen.getByTestId('unilateral-set-right-weight').props.editable).toBe(false);
    expect(screen.getByTestId('unilateral-set-complete').props.accessibilityState.disabled).toBe(
      false,
    );
  });

  it('offers no remove control when onRemove is omitted', () => {
    render(<UnilateralSetRow {...baseProps} />);

    expect(screen.queryByTestId('unilateral-set-remove')).toBeNull();
  });

  it("removes both sides together, by the left side's id, when onRemove is given", () => {
    const onRemove = jest.fn();
    render(<UnilateralSetRow {...baseProps} onRemove={onRemove} />);

    expect(screen.queryByTestId('unilateral-set-remove')).toBeNull();
    expect(screen.getByTestId('unilateral-set-swipe')).toBeTruthy();
    fireEvent(screen.getByTestId('unilateral-set-lights'), 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });

    expect(onRemove).toHaveBeenCalledWith('left-set');
  });
});

describe('UnilateralSetRow -- timing each side', () => {
  let now = 0;

  beforeEach(() => {
    now = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    discardSetTimer('left-set');
    discardSetTimer('right-set');
  });

  it('times each side, and finishes both with the one check', () => {
    const onToggleComplete = jest.fn();
    render(
      <UnilateralSetRow
        {...baseProps}
        measurementType="timed"
        timer
        onChangeDuration={jest.fn()}
        onToggleComplete={onToggleComplete}
      />,
    );

    fireEvent.press(screen.getByTestId('unilateral-set-left-timer'));
    now += 40_000;
    fireEvent.press(screen.getByTestId('unilateral-set-left-timer'));
    fireEvent.press(screen.getByTestId('unilateral-set-right-timer'));
    now += 35_000;
    fireEvent.press(screen.getByTestId('unilateral-set-complete'));

    expect(onToggleComplete).toHaveBeenCalledWith('left-set', {
      'left-set': '0:40',
      'right-set': '0:35',
    });
  });

  it('offers no timer where the row is not given one -- a past workout, say', () => {
    render(
      <UnilateralSetRow {...baseProps} measurementType="timed" onChangeDuration={jest.fn()} />,
    );

    expect(screen.queryByTestId('unilateral-set-left-timer')).toBeNull();
  });
});
