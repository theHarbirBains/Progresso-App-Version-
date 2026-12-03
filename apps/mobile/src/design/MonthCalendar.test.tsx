import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { haptic } from './haptics';
import { MonthCalendar } from './MonthCalendar';

jest.mock('./haptics', () => ({ haptic: jest.fn() }));

const baseProps = {
  testID: 'calendar',
  year: 2026,
  month: 9,
  markedDateKeys: new Set<string>(),
  markedDescription: 'workout completed',
  selectedDateKey: null,
  todayKey: '2026-09-07',
  accentColor: '#2F80FF',
  onAccentColor: '#FFFFFF',
  onSelectDate: jest.fn(),
  onPrevMonth: jest.fn(),
  onNextMonth: jest.fn(),
};

describe('MonthCalendar', () => {
  it('renders the month/year label and every day of the month', () => {
    render(<MonthCalendar {...baseProps} />);

    expect(screen.getByText('September 2026')).toBeTruthy();
    expect(screen.getByTestId('calendar-day-2026-09-01')).toBeTruthy();
    expect(screen.getByTestId('calendar-day-2026-09-30')).toBeTruthy();
  });

  it('includes leading days from the previous month', () => {
    render(<MonthCalendar {...baseProps} />);

    expect(screen.getByTestId('calendar-day-2026-08-31')).toBeTruthy();
  });

  it('calls onPrevMonth/onNextMonth when the nav arrows are pressed', () => {
    const onPrevMonth = jest.fn();
    const onNextMonth = jest.fn();
    render(<MonthCalendar {...baseProps} onPrevMonth={onPrevMonth} onNextMonth={onNextMonth} />);

    fireEvent.press(screen.getByTestId('calendar-prev-month'));
    fireEvent.press(screen.getByTestId('calendar-next-month'));

    expect(onPrevMonth).toHaveBeenCalled();
    expect(onNextMonth).toHaveBeenCalled();
  });

  it("calls onSelectDate with the pressed day's date key", () => {
    const onSelectDate = jest.fn();
    render(<MonthCalendar {...baseProps} onSelectDate={onSelectDate} />);

    fireEvent.press(screen.getByTestId('calendar-day-2026-09-15'));

    expect(onSelectDate).toHaveBeenCalledWith('2026-09-15');
  });

  it('marks the selected day via accessibilityState', () => {
    render(<MonthCalendar {...baseProps} selectedDateKey="2026-09-15" />);

    expect(screen.getByTestId('calendar-day-2026-09-15').props.accessibilityState.selected).toBe(
      true,
    );
    expect(screen.getByTestId('calendar-day-2026-09-16').props.accessibilityState.selected).toBe(
      false,
    );
  });

  it("marks today's cell distinctly from a day with no mark", () => {
    render(<MonthCalendar {...baseProps} />);

    // Today's day number renders in onAccentColor (white here) against the accent-filled circle.
    const todayText = screen.getByText('7');
    expect(todayText.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: '#FFFFFF' })]),
    );
  });

  it('uses the dynamic accent color for a marked date, not a hardcoded color', () => {
    render(
      <MonthCalendar
        {...baseProps}
        markedDateKeys={new Set(['2026-09-05'])}
        accentColor="#8B5CF6"
      />,
    );

    const dot = screen.getByTestId('calendar-dot-2026-09-05');
    expect(dot.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: '#8B5CF6' })]),
    );
  });
});

describe('MonthCalendar -- named days, 44pt month arrows', () => {
  it('makes each month arrow a 44pt target, named for assistive tech', () => {
    render(<MonthCalendar {...baseProps} />);

    for (const [id, label] of [
      ['calendar-prev-month', 'Previous month'],
      ['calendar-next-month', 'Next month'],
    ] as const) {
      const arrow = screen.getByTestId(id);
      expect(arrow.props.accessibilityLabel).toBe(label);
      const style = StyleSheet.flatten(arrow.props.style);
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
    }
  });

  it('names each day by its date, and appends markedDescription for a marked day', () => {
    render(<MonthCalendar {...baseProps} markedDateKeys={new Set(['2026-09-05'])} />);

    expect(screen.getByTestId('calendar-day-2026-09-05').props.accessibilityLabel).toMatch(
      /5, workout completed$/,
    );
    const plain = screen.getByTestId('calendar-day-2026-09-06').props.accessibilityLabel;
    expect(plain).toMatch(/6$/);
    expect(plain).not.toMatch(/completed/);
  });
});

describe('MonthCalendar -- the month follows the finger (swipeable)', () => {
  const WIDTH = 350;

  function renderSwipeable() {
    const onPrevMonth = jest.fn();
    const onNextMonth = jest.fn();
    render(
      <MonthCalendar
        {...baseProps}
        swipeable
        markStyle="light"
        markedDateKeys={new Set(['2026-09-05'])}
        onPrevMonth={onPrevMonth}
        onNextMonth={onNextMonth}
      />,
    );
    fireEvent(screen.getByTestId('calendar-track'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 300 } },
    });
    return { onPrevMonth, onNextMonth };
  }

  async function swipe(to: number, velocityX = 0) {
    fireGestureHandler(getByGestureTestId('calendar-month-swipe'), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: Math.sign(to) * 20 },
      { state: State.ACTIVE, translationX: to },
      { state: State.END, translationX: to, velocityX },
    ]);
    await act(async () => {});
  }

  it('turns to the next month when swiped left past a third, the last when swiped right -- with a tick', async () => {
    const { onPrevMonth, onNextMonth } = renderSwipeable();

    await swipe(-WIDTH * 0.2);
    expect(onNextMonth).not.toHaveBeenCalled();

    await swipe(-WIDTH * 0.5);
    expect(onNextMonth).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith('selection');

    await swipe(WIDTH * 0.1, 1200);
    expect(onPrevMonth).toHaveBeenCalledTimes(1);
  });

  it('shows only the month shown to VoiceOver and to taps by id, its neighbours ready beside it', () => {
    renderSwipeable();
    expect(screen.getAllByTestId('calendar-day-2026-09-05')).toHaveLength(1);
    // Days trained are chalk lights.
    expect(
      StyleSheet.flatten(screen.getByTestId('calendar-dot-2026-09-05').props.style).backgroundColor,
    ).toBe('#ECE7DD');
  });
});
