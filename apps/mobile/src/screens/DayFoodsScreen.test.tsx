import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { useFoodLog } from '../nutrition/FoodLogProvider';
import type { FoodLogRow } from '../nutrition/foodLogQueries';
import { todayKey } from '../nutrition/logDay';
import { useDayLogs } from '../nutrition/useDayLogs';
import { DayFoodsScreen } from './DayFoodsScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../nutrition/FoodLogProvider', () => ({ useFoodLog: jest.fn() }));
jest.mock('../nutrition/useDayLogs', () => ({ useDayLogs: jest.fn() }));

function log(id: string, name: string, figures: Partial<FoodLogRow> = {}): FoodLogRow {
  return {
    id,
    foodId: `food-${id}`,
    foodNameSnapshot: name,
    servingSize: 1,
    servingUnit: 'serving',
    quantity: 1,
    calories: 100,
    proteinG: 10,
    carbsG: 5,
    fatG: 2,
    mealType: 'lunch',
    loggedAt: '2026-12-04T12:00:00Z',
    ...figures,
  } as FoodLogRow;
}

const todayLog = {
  logs: [] as FoodLogRow[],
  loading: false,
  error: null as string | null,
  refetch: jest.fn(),
};
const pastLog = {
  day: null as string | null,
  logs: [] as FoodLogRow[],
  loading: false,
  error: null as string | null,
  refetch: jest.fn(),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) };

function renderDay(day: string) {
  return render(<DayFoodsScreen navigation={navigation} route={{ params: { day } } as never} />);
}

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-1' } });
  (useFoodLog as jest.Mock).mockReturnValue(todayLog);
  (useDayLogs as jest.Mock).mockReturnValue(pastLog);
  todayLog.logs = [];
  todayLog.loading = false;
  todayLog.error = null;
  todayLog.refetch.mockClear();
  pastLog.day = null;
  pastLog.logs = [];
  pastLog.loading = false;
  pastLog.error = null;
});

// The Nutrition screen's View All (Harbir's call, 2026-12-04): every food of the day, as a list.
describe("a day's foods", () => {
  it("lists every food eaten today, in the order logged, with the day's totals", () => {
    todayLog.logs = [
      log('a', 'Overnight Oats', { calories: 412.7, proteinG: 22.4, carbsG: 61, fatG: 9.9 }),
      log('b', 'Chicken Breast', {
        calories: 1650,
        proteinG: 310,
        carbsG: 0,
        fatG: 36,
        enteredAmount: 150,
        enteredUnit: 'g',
      } as Partial<FoodLogRow>),
      log('c', 'Banana'),
    ];
    renderDay(todayKey());

    expect(screen.getByText('Today’s Foods')).toBeTruthy();
    expect(screen.getByTestId('day-foods-count')).toHaveTextContent('3 foods');
    expect(screen.getByTestId('day-foods-totals')).toHaveTextContent(
      /2,162.*Calories.*342g.*Protein.*66g.*Carbs.*47g.*Fat/,
    );
    const rows = within(screen.getByTestId('day-foods-list')).getAllByTestId(/^day-foods-row-/);
    expect(rows.map((row) => row.props.testID)).toEqual([
      'day-foods-row-a',
      'day-foods-row-b',
      'day-foods-row-c',
    ]);
    expect(screen.getByTestId('day-foods-row-a')).toHaveTextContent(
      /Overnight Oats.*1 serving.*P 22.*C 61.*F 9.*412 cal/,
    );
    expect(screen.getByTestId('day-foods-row-b')).toHaveTextContent(
      /Chicken Breast.*150 g.*1,650 cal/,
    );
    expect(screen.getByTestId('day-foods-row-a').props.accessibilityLabel).toBe(
      'Overnight Oats, 1 serving: 412 calories, 22 grams protein, 61 grams carbs, 9 grams fat',
    );
    // Today's are the shared food log's: nothing is read for another day.
    expect(useDayLogs).toHaveBeenCalledWith('user-1', null, navigation);
  });

  it('reads another day for itself, named by its date', () => {
    pastLog.day = '2026-11-30';
    pastLog.logs = [log('x', 'Rice')];
    renderDay('2026-11-30');

    expect(useDayLogs).toHaveBeenCalledWith('user-1', '2026-11-30', navigation);
    expect(screen.getByText(/November 30/)).toBeTruthy();
    expect(screen.getByTestId('day-foods-count')).toHaveTextContent('1 food');
    expect(screen.getByTestId('day-foods-row-x')).toHaveTextContent(/Rice/);
  });

  it("never shows the last day read's foods under another day's date", () => {
    pastLog.day = '2026-11-29';
    pastLog.logs = [log('old', 'Pasta')];
    renderDay('2026-11-30');

    expect(screen.queryByTestId('day-foods-row-old')).toBeNull();
    expect(screen.getByTestId('day-foods-loading')).toBeTruthy();
  });

  it('says when nothing was logged', () => {
    renderDay(todayKey());
    expect(screen.getByTestId('day-foods-empty')).toHaveTextContent('No foods logged today');
  });

  it("says when the day couldn't be read, with Retry", () => {
    todayLog.error = 'Offline';
    renderDay(todayKey());
    expect(screen.getByTestId('day-foods-error')).toHaveTextContent(/Offline/);
    fireEvent.press(screen.getByTestId('day-foods-error-retry'));
    expect(todayLog.refetch).toHaveBeenCalled();
  });

  it('goes back the way it came', () => {
    renderDay(todayKey());
    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
