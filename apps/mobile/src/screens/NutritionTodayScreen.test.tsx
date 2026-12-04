import { Image, Keyboard, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { PrimaryButton } from '../design/Button';
import { Card } from '../design/Card';
import { colors } from '../design/theme';
import { RiseIn } from '../design/RiseIn';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { fakeTouch } from '../testUtils/fakeTouch';
import { useAuth } from '../auth/AuthProvider';
import { dayKey } from '../lib/dayKey';
import { todayKey } from '../nutrition/logDay';
import * as navigationTransitions from '../navigation/navigationTransitions';
import {
  copyFoodLogs,
  deleteFoodLog,
  fetchFoodLogsForDay,
  fetchFoodLogsForRange,
  fetchTodaysFoodLogs,
  logFood,
  updateFoodLogQuantity,
} from '../nutrition/foodLogQueries';
import {
  FoodLogProvider,
  useFoodLog,
  type FoodLogContextValue,
} from '../nutrition/FoodLogProvider';
import { fetchNutritionGoals } from '../nutrition/nutritionGoalQueries';
import { NutritionGoalsProvider } from '../nutrition/NutritionGoalsProvider';
import { ProfileProvider } from '../profile/ProfileProvider';
import { NutritionTodayScreen } from './NutritionTodayScreen';
import { fetchMyProfile } from '../profile/profileQueries';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

// The profile isn't part of these tests; leave it loading.
jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(() => new Promise(() => {})),
}));

jest.mock('../nutrition/foodLogQueries', () => ({
  fetchTodaysFoodLogs: jest.fn(),
  fetchFoodLogsForDay: jest.fn(),
  fetchFoodLogsForRange: jest.fn(),
  copyFoodLogs: jest.fn(),
  updateFoodLogQuantity: jest.fn(),
  deleteFoodLog: jest.fn(),
  logFood: jest.fn(),
}));

jest.mock('../nutrition/foodQueries', () => ({}));

jest.mock('../nutrition/nutritionGoalQueries', () => ({
  fetchNutritionGoals: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchTodaysFoodLogs = fetchTodaysFoodLogs as jest.Mock;
const mockUpdateFoodLogQuantity = updateFoodLogQuantity as jest.Mock;
const mockDeleteFoodLog = deleteFoodLog as jest.Mock;
const mockFetchNutritionGoals = fetchNutritionGoals as jest.Mock;
const mockLogFood = logFood as jest.Mock;
const mockFetchFoodLogsForDay = fetchFoodLogsForDay as jest.Mock;
const mockFetchFoodLogsForRange = fetchFoodLogsForRange as jest.Mock;
const mockCopyFoodLogs = copyFoodLogs as jest.Mock;

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  goBack: mockGoBack,
  navigate: mockNavigate,
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};
const route = {} as never;

// A navigation whose focus and blur are the test's to send, as leaving the page and coming back.
function navigationWithEvents() {
  const listeners: Record<string, Set<() => void>> = {};
  return {
    ...navigation,
    addListener: jest.fn((event: string, cb: () => void) => {
      (listeners[event] ??= new Set()).add(cb);
      return () => listeners[event]?.delete(cb);
    }),
    emit(event: 'focus' | 'blur') {
      act(() => listeners[event]?.forEach((cb) => cb()));
    },
  };
}

function renderScreen(screenRoute: never = route, screenNavigation: unknown = navigation) {
  return render(
    <ProfileProvider>
      <NutritionGoalsProvider>
        <FoodLogProvider>
          <NutritionTodayScreen navigation={screenNavigation as never} route={screenRoute} />
        </FoodLogProvider>
      </NutritionGoalsProvider>
    </ProfileProvider>,
  );
}

const sampleLog = {
  id: 'log-1',
  foodId: 'food-1',
  foodNameSnapshot: 'Chicken Breast',
  servingSize: 100,
  servingUnit: 'g',
  quantity: 2,
  calories: 330,
  proteinG: 62,
  carbsG: 0,
  fatG: 7.2,
  loggedAt: '2026-01-01T12:00:00Z',
};

beforeEach(() => {
  mockUseAuth.mockReturnValue({ user: { id: 'user-1' } });
  mockFetchTodaysFoodLogs.mockReset().mockResolvedValue([]);
  mockFetchNutritionGoals.mockReset().mockResolvedValue({
    calories: null,
    proteinG: null,
    carbsG: null,
    fatG: null,
  });
  mockUpdateFoodLogQuantity.mockReset();
  mockDeleteFoodLog.mockReset();
  mockLogFood.mockReset();
  mockFetchFoodLogsForDay.mockReset().mockResolvedValue([]);
  mockFetchFoodLogsForRange.mockReset().mockResolvedValue([]);
  mockCopyFoodLogs.mockReset();
  mockGoBack.mockClear();
  mockNavigate.mockClear();
});

/** Deletes a food from its card, as VoiceOver's Delete action -- and its sheet's Delete -- do. */
function deleteFood(logId: string) {
  fireEvent(screen.getByTestId(`food-log-row-${logId}`), 'accessibilityAction', {
    nativeEvent: { actionName: 'delete' },
  });
}

/** Opens a food from its card, in the sheet with its amount and Delete. */
function openFood(logId: string) {
  fireEvent.press(screen.getByTestId(`food-log-row-${logId}`));
}

// The bars are hidden from the accessibility tree (each figure's own label covers them), and so
// are the hero's words, read as one line.
const includeHidden = { includeHiddenElements: true };

describe('NutritionTodayScreen', () => {
  it('shows a loading indicator while fetching', async () => {
    renderScreen();

    expect(screen.getByTestId('nutrition-today-loading')).toBeTruthy();

    // Let the in-flight load settle inside act() before the test ends, so
    // React doesn't warn about a state update after the test already returned.
    await screen.findByTestId('food-log-empty');
  });

  it('is titled Nutrition, like its tab', async () => {
    renderScreen();

    expect(
      within(screen.getByTestId('nutrition-today-header')).getByText('Nutrition'),
    ).toBeTruthy();
    await screen.findByTestId('food-log-empty');
  });

  it("counts nothing when the day's foods fail to load -- no 0 eaten, no target remaining, no empty day -- and retries", async () => {
    mockFetchTodaysFoodLogs.mockRejectedValueOnce(new Error('network error'));

    renderScreen();

    expect(await screen.findByTestId('nutrition-today-day-error')).toHaveTextContent(
      /Today's foods didn't load.*Nothing is counted until they do/,
    );
    expect(screen.queryByTestId('nutrition-today-macros')).toBeNull();
    expect(screen.queryByTestId('calories-remaining')).toBeNull();
    expect(screen.queryByTestId('food-log-empty')).toBeNull();
    expect(screen.queryByTestId('nutrition-today-foods')).toBeNull();
    // The day's own line isn't repeated above it.
    expect(screen.queryByTestId('nutrition-today-error')).toBeNull();

    fireEvent.press(screen.getByTestId('nutrition-today-day-error-message-retry'));

    expect(await screen.findByTestId('nutrition-today-macros')).toBeTruthy();
    expect(screen.queryByTestId('nutrition-today-day-error')).toBeNull();
    expect(screen.getByTestId('food-log-empty')).toBeTruthy();
  });

  it('shows an empty state when no foods are logged today', async () => {
    renderScreen();

    expect(await screen.findByTestId('food-log-empty')).toBeTruthy();
    expect(screen.getByTestId('nutrition-today-calories-eaten', includeHidden)).toHaveTextContent(
      '0',
    );
  });

  it('shows consumed totals without targets/remaining when no goals are set', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);

    renderScreen();

    expect(await screen.findByTestId('food-log-row-log-1')).toBeTruthy();
    expect(screen.getByTestId('nutrition-today-calories-eaten', includeHidden)).toHaveTextContent(
      '330',
    );
    expect(screen.queryByTestId('calories-remaining')).toBeNull();
  });

  it('shows targets and remaining values when goals are configured', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchNutritionGoals.mockResolvedValue({
      calories: 2000,
      proteinG: 180,
      carbsG: 200,
      fatG: 60,
    });

    renderScreen();

    expect(
      await screen.findByTestId('nutrition-today-calories-eaten', includeHidden),
    ).toHaveTextContent('330');
    // What's left leads, as the page's one big figure, with what's been eaten of the target.
    expect(screen.getByTestId('calories-remaining')).toHaveTextContent('1,670');
    expect(screen.getByTestId('nutrition-today-macros')).toHaveTextContent(
      /1,670cal left · 330 of 2,000/,
    );
    expect(screen.getByTestId('nutrition-today-calorie-bar-track', includeHidden)).toBeTruthy();
    // Each macro: what's been eaten against the target, and a bar of the way there.
    expect(screen.getByTestId('protein-consumed')).toHaveTextContent('62');
    expect(screen.getByTestId('protein-goal')).toHaveTextContent('/180 g');
    expect(screen.getByTestId('protein-bar', includeHidden)).toBeTruthy();
    expect(screen.queryByTestId('protein-bar-lit', includeHidden)).toBeNull();
    expect(screen.getByTestId('protein-row').props.accessibilityLabel).toBe(
      'Protein, 62 of 180 grams',
    );
    // The targets show beside each figure: there's no card of them, and Edit Targets is here.
    expect(screen.queryByTestId('nutrition-today-targets')).toBeNull();
    fireEvent.press(screen.getByTestId('nutrition-today-edit-targets'));
    expect(mockNavigate).toHaveBeenCalledWith('NutritionGoals');
  });

  it('says how far over the calorie target, never in red', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchNutritionGoals.mockResolvedValue({
      calories: 300,
      proteinG: 180,
      carbsG: 200,
      fatG: 60,
    });
    renderScreen();

    expect(await screen.findByTestId('calories-remaining')).toHaveTextContent('30');
    expect(screen.getByTestId('nutrition-today-macros')).toHaveTextContent(
      /30cal over · 330 of 300/,
    );
    expect(StyleSheet.flatten(screen.getByTestId('calories-remaining').props.style).color).not.toBe(
      colors.destructive,
    );
    // Reached: its bar lights up.
    expect(screen.getByTestId('nutrition-today-calorie-bar-lit', includeHidden)).toBeTruthy();
  });

  it('lights a macro bar in chalk once its target is reached', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchNutritionGoals.mockResolvedValue({
      calories: 2000,
      proteinG: 50,
      carbsG: 200,
      fatG: 60,
    });
    renderScreen();

    expect(await screen.findByTestId('protein-bar-lit', includeHidden)).toBeTruthy();
    // Carbs aren't there yet.
    expect(screen.queryByTestId('carbs-bar-lit', includeHidden)).toBeNull();
  });

  it('ticks once as a figure reaches its target on the page, never as the day turns', async () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchNutritionGoals.mockResolvedValue({
      calories: 2000,
      proteinG: 90,
      carbsG: 200,
      fatG: 60,
    });
    mockUpdateFoodLogQuantity.mockResolvedValue({
      ...sampleLog,
      quantity: 3,
      calories: 495,
      proteinG: 93,
    });
    renderScreen();
    await screen.findByTestId('food-log-row-log-1');
    expect(screen.queryByTestId('protein-bar-lit', includeHidden)).toBeNull();
    (Haptics.selectionAsync as jest.Mock).mockClear();

    openFood('log-1');
    fireEvent.changeText(screen.getByTestId('food-log-quantity-log-1'), '3');
    await act(async () => {
      fireEvent(screen.getByTestId('food-log-quantity-log-1'), 'endEditing');
    });

    expect(await screen.findByTestId('protein-bar-lit', includeHidden)).toBeTruthy();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('shows no target, bar or remaining for a macro with no target, and Set Targets', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    renderScreen();

    expect(await screen.findByTestId('protein-consumed')).toHaveTextContent('62');
    expect(screen.queryByTestId('protein-goal')).toBeNull();
    expect(screen.queryByTestId('protein-bar', includeHidden)).toBeNull();
    // With no calorie target, what's been eaten leads, and Set Targets is beside it.
    expect(screen.queryByTestId('nutrition-today-calorie-bar', includeHidden)).toBeNull();
    expect(screen.getByTestId('nutrition-today-edit-targets')).toHaveTextContent('Set Targets');
  });

  it('lists each logged food with its snapshot values', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);

    renderScreen();

    expect(await screen.findByTestId('food-log-row-log-1')).toHaveTextContent(/Chicken Breast/);
    expect(screen.getByTestId('food-log-row-log-1')).toHaveTextContent(/330 cal/);
  });

  it('shows a log in the amount it was typed in, and edits it there', async () => {
    const cookies = {
      ...sampleLog,
      foodNameSnapshot: 'Oreo',
      servingSize: 34,
      servingUnit: 'g',
      servingLabel: '3 cookies (34 g)',
      quantity: 0.67,
      calories: 107,
      enteredAmount: 2,
      enteredUnit: 'pieces' as const,
    };
    mockFetchTodaysFoodLogs.mockResolvedValue([cookies]);
    mockUpdateFoodLogQuantity.mockResolvedValue({
      ...cookies,
      quantity: 1,
      calories: 160,
      enteredAmount: 3,
    });

    renderScreen();
    await screen.findByTestId('food-log-row-log-1');
    openFood('log-1');
    expect(screen.getByTestId('food-log-quantity-log-1')).toHaveProp('value', '2');
    expect(screen.getByTestId('food-log-unit-log-1')).toHaveTextContent('cookies');

    fireEvent.changeText(screen.getByTestId('food-log-quantity-log-1'), '3');
    await act(async () => {
      fireEvent(screen.getByTestId('food-log-quantity-log-1'), 'endEditing');
    });

    // 3 cookies of a 3-cookie serving is 1 serving, and stays 3 cookies.
    expect(mockUpdateFoodLogQuantity).toHaveBeenCalledWith(cookies, 1, {
      amount: 3,
      unit: 'pieces',
    });
    expect(screen.getByTestId('food-log-quantity-log-1')).toHaveProp('value', '3');
  });

  it('edits grams as grams', async () => {
    const grams = { ...sampleLog, enteredAmount: 200, enteredUnit: 'g' as const };
    mockFetchTodaysFoodLogs.mockResolvedValue([grams]);
    mockUpdateFoodLogQuantity.mockResolvedValue({ ...grams, quantity: 1.5, enteredAmount: 150 });

    renderScreen();
    await screen.findByTestId('food-log-row-log-1');
    openFood('log-1');
    expect(screen.getByTestId('food-log-unit-log-1')).toHaveTextContent('g');

    fireEvent.changeText(screen.getByTestId('food-log-quantity-log-1'), '150');
    await act(async () => {
      fireEvent(screen.getByTestId('food-log-quantity-log-1'), 'endEditing');
    });

    expect(mockUpdateFoodLogQuantity).toHaveBeenCalledWith(grams, 1.5, { amount: 150, unit: 'g' });
  });

  it('updates a quantity and re-sums totals from the returned log', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockUpdateFoodLogQuantity.mockResolvedValue({
      ...sampleLog,
      quantity: 3,
      calories: 495,
      proteinG: 93,
    });

    renderScreen();
    await screen.findByTestId('food-log-row-log-1');
    openFood('log-1');

    fireEvent.changeText(screen.getByTestId('food-log-quantity-log-1'), '3');
    await act(async () => {
      fireEvent(screen.getByTestId('food-log-quantity-log-1'), 'endEditing');
    });

    expect(mockUpdateFoodLogQuantity).toHaveBeenCalledWith(sampleLog, 3, undefined);
    await waitFor(() =>
      expect(screen.getByTestId('nutrition-today-calories-eaten', includeHidden)).toHaveTextContent(
        '495',
      ),
    );
  });

  it('takes a food off the day when its amount is set to 0, and re-sums the totals', async () => {
    const banana = {
      ...sampleLog,
      id: 'log-2',
      foodId: 'food-2',
      foodNameSnapshot: 'Banana',
      quantity: 1,
      calories: 105,
      proteinG: 1.3,
      carbsG: 27,
      fatG: 0.4,
    };
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog, banana]);
    mockDeleteFoodLog.mockResolvedValue(undefined);

    const view = renderScreen();
    await screen.findByTestId('food-log-row-log-1');
    await waitFor(() =>
      expect(screen.getByTestId('nutrition-today-calories-eaten', includeHidden)).toHaveTextContent(
        '435',
      ),
    );

    openFood('log-1');
    fireEvent.changeText(screen.getByTestId('food-log-quantity-log-1'), '0');
    await act(async () => {
      fireEvent(screen.getByTestId('food-log-quantity-log-1'), 'endEditing');
    });

    // Only this entry goes -- never an update to a quantity of nothing, never the food itself.
    // It leaves the page at once, with an Undo -- deleted only once that's gone (the page left).
    expect(screen.getByTestId('nutrition-today-undo')).toHaveTextContent(/deleted/);
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
    expect(mockUpdateFoodLogQuantity).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('food-log-row-log-1')).toBeNull());
    expect(screen.getByTestId('food-log-row-log-2')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('nutrition-today-calories-eaten', includeHidden)).toHaveTextContent(
        '105',
      ),
    );
    view.unmount();
    expect(mockDeleteFoodLog).toHaveBeenCalledWith('log-1');
  });

  it('puts the amount back for a blank, negative or unreadable one, changing nothing', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);

    renderScreen();
    await screen.findByTestId('food-log-row-log-1');
    openFood('log-1');
    const field = () => screen.getByTestId('food-log-quantity-log-1');
    expect(field().props.accessibilityHint).toBe('Enter 0 to take it off the day.');

    for (const typed of ['', '-1', 'abc']) {
      fireEvent.changeText(field(), typed);
      await act(async () => {
        fireEvent(field(), 'endEditing');
      });
      expect(field()).toHaveProp('value', '2');
    }
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
    expect(mockUpdateFoodLogQuantity).not.toHaveBeenCalled();
  });

  it('deletes a food log and removes it from the list', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockDeleteFoodLog.mockResolvedValue(undefined);

    const view = renderScreen();
    await screen.findByTestId('food-log-row-log-1');

    await act(async () => {
      deleteFood('log-1');
    });

    // It leaves the page at once, with an Undo -- deleted only once that's gone (the page left).
    expect(screen.getByTestId('nutrition-today-undo')).toHaveTextContent(/deleted/);
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('food-log-row-log-1')).toBeNull());
    expect(screen.getByTestId('food-log-empty')).toBeTruthy();
    view.unmount();
    expect(mockDeleteFoodLog).toHaveBeenCalledWith('log-1');
  });

  it('brings a deleted food back with Undo -- nothing deleted, its figures back in the day', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    const nav = navigationWithEvents();
    renderScreen(route, nav);
    await screen.findByTestId('food-log-row-log-1');

    await act(async () => {
      deleteFood('log-1');
    });
    expect(screen.queryByTestId('food-log-row-log-1')).toBeNull();
    expect(screen.getByTestId('nutrition-today-undo-message')).toHaveTextContent(
      'Chicken Breast deleted',
    );

    fireEvent.press(screen.getByTestId('nutrition-today-undo-undo'));
    expect(await screen.findByTestId('food-log-row-log-1')).toBeTruthy();
    // Leaving the page afterwards deletes nothing.
    nav.emit('blur');
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
  });

  it('deletes a food waiting out its Undo as soon as the page is left', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockDeleteFoodLog.mockResolvedValue(undefined);
    const nav = navigationWithEvents();
    renderScreen(route, nav);
    await screen.findByTestId('food-log-row-log-1');

    await act(async () => {
      deleteFood('log-1');
    });
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
    nav.emit('blur');
    expect(mockDeleteFoodLog).toHaveBeenCalledWith('log-1');
  });

  it('navigates to FoodLibrary when Log Food is pressed', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    fireEvent.press(screen.getByTestId('log-food-button'));

    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary', undefined);
  });

  it("offers Micronutrients as a row under the macros, in the day's figures", async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    const widget = screen.getByTestId('nutrition-micronutrients-open');
    expect(widget).toHaveTextContent(/Micronutrients.*Vitamins & minerals/);
    // No vitamin or mineral figures on the dashboard itself.
    expect(widget).not.toHaveTextContent(/\d/);
    // Under protein, carbs and fat, in the hero, before Log Food.
    expect(
      within(screen.getByTestId('nutrition-today-macros')).getByTestId('nutrition-micronutrients'),
    ).toBeTruthy();
    expect(screen.getByTestId('nutrition-day-content')).toHaveTextContent(
      /Protein.*Carbs.*Fat.*Micronutrients.*Log Food/s,
    );

    fireEvent.press(screen.getByTestId('nutrition-micronutrients-open'));
    expect(mockNavigate).toHaveBeenCalledWith('Micronutrients', { day: dayKey(new Date()) });
  });

  it('opens AI Food Search straight from the Nutrition dashboard', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    const button = screen.getByTestId('ai-food-search-button');
    expect(button).toHaveTextContent(/Describe\s*Food \(AI\)/);
    expect(button.props.accessibilityLabel).toBe('AI Food Search');
    fireEvent.press(button);
    expect(mockNavigate).toHaveBeenCalledWith('AiFoodSearch', undefined);
  });

  it("opens the day's foods as a list from View All, and Nutrition Goals from Edit Targets", async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    fireEvent.press(screen.getByTestId('nutrition-today-view-all'));
    expect(mockNavigate).toHaveBeenCalledWith('DayFoods', { day: todayKey() });
    fireEvent.press(screen.getByTestId('nutrition-today-edit-targets'));
    expect(mockNavigate).toHaveBeenCalledWith('NutritionGoals');
  });

  it('offers to log the first meal when nothing is logged yet -- with no caption under it', async () => {
    renderScreen();

    expect(await screen.findByTestId('food-log-empty')).toHaveTextContent('No foods logged today');
    expect(screen.queryByText(/Start by logging/)).toBeNull();
    fireEvent.press(screen.getByTestId('food-log-empty-log'));
    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary', undefined);
  });

  it('navigates to the barcode scanner when Scan Barcode is pressed', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    fireEvent.press(screen.getByTestId('scan-barcode-button'));

    expect(mockNavigate).toHaveBeenCalledWith('BarcodeScanner', undefined);
  });

  it('navigates to FoodSearch when Search Food is pressed', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    fireEvent.press(screen.getByTestId('search-food-button'));

    expect(mockNavigate).toHaveBeenCalledWith('FoodSearch', undefined);
  });

  it('has no menu button: the side menu went (its pages are in the tabs)', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.queryByTestId('nutrition-today-open-menu')).toBeNull());
  });
});

// Regression coverage for a reported bug: returning to this screen briefly
// blanked it with a full-screen spinner before the refreshed data arrived.
// This screen no longer fetches on its own focus at all -- today's logs
// come from the shared FoodLogProvider cache, write-through from wherever a
// food is actually logged, edited or deleted (see that provider's own
// comment) -- so the regression is now structurally impossible.
describe('NutritionTodayScreen background refresh from the shared cache', () => {
  it('does not show the loading indicator when a food is logged elsewhere and the shared cache updates', async () => {
    // Simulates LogFoodStep -- reached from FoodLibrary/FoodSearch/Barcode
    // Scanner, not rendered here -- logging a food via the same shared
    // logFoodEntry.
    let capturedLogFoodEntry: FoodLogContextValue['logFoodEntry'] | undefined;
    function CaptureLogFoodEntry() {
      capturedLogFoodEntry = useFoodLog().logFoodEntry;
      return null;
    }

    render(
      <ProfileProvider>
        <NutritionGoalsProvider>
          <FoodLogProvider>
            <CaptureLogFoodEntry />
            <NutritionTodayScreen navigation={navigation} route={route} />
          </FoodLogProvider>
        </NutritionGoalsProvider>
      </ProfileProvider>,
    );
    await screen.findByTestId('food-log-empty');

    mockLogFood.mockResolvedValue({ ...sampleLog, id: 'log-2' });
    await act(async () => {
      await capturedLogFoodEntry?.(
        {
          id: 'food-1',
          name: 'Chicken Breast',
          servingSize: 100,
          servingUnit: 'g',
          calories: 330,
          proteinG: 62,
          carbsG: 0,
          fatG: 7.2,
        },
        2,
        'lunch',
      );
    });

    expect(screen.queryByTestId('nutrition-today-loading')).toBeNull();
    expect(await screen.findByTestId('food-log-row-log-2')).toBeTruthy();
  });
});

describe('NutritionTodayScreen -- widgets, one primary action', () => {
  it("is four parts: the day's figures (the one hero card), the ways to log, today's foods and the week", async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    renderScreen();
    await screen.findByTestId('food-log-row-log-1');

    // One page, top to bottom: the day's figures (Micronutrients in them) as the one card, then
    // the ways to log, the day's foods and the week as parts on hairlines (Meet Day).
    const cards = screen.UNSAFE_queryAllByType(Card);
    expect(cards.map((c) => c.props.testID)).toEqual(['nutrition-today-macros']);
    expect(cards[0].props.hero).toBe(true);
    expect(screen.getByTestId('nutrition-day-content')).toHaveTextContent(
      /Protein.*Log Food.*Today's Foods.*This Week/s,
    );
    expect(screen.queryByTestId('nutrition-today-targets')).toBeNull();
    expect(
      within(screen.getByTestId('nutrition-today-foods')).getByTestId('food-log-row-log-1'),
    ).toBeTruthy();
  });

  it('keeps one gap between each two widgets -- the hidden sheets take none', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    renderScreen();
    await screen.findByTestId('food-log-row-log-1');

    // Each widget rises in in a box of its own, one gap apart; a sheet among them would be one
    // more box, and one more gap (above Daily Targets, where they used to be).
    const content = screen.getByTestId('nutrition-day-content');
    expect(within(content).UNSAFE_queryAllByType(RiseIn)).toHaveLength(4);
  });

  it("shows the logged food's photo when it has one, and a glyph when it does not", async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([
      { ...sampleLog, imageUrl: 'https://images.example/a.jpg' },
      { ...sampleLog, id: 'log-2', imageUrl: null },
    ]);
    renderScreen();

    const withPhoto = await screen.findByTestId('food-log-row-log-1');
    expect(within(withPhoto).UNSAFE_getByType(Image).props.source).toEqual({
      uri: 'https://images.example/a.jpg',
    });
    expect(
      within(screen.getByTestId('food-log-row-log-2')).UNSAFE_queryAllByType(Image),
    ).toHaveLength(0);
  });

  it('logs from four outlined tiles, with the Food Library a link -- one filled button, to log the first meal', async () => {
    renderScreen();
    await screen.findByTestId('log-food-button');

    // The one filled button is the empty day's Log Your First Meal.
    expect(screen.UNSAFE_queryAllByType(PrimaryButton)).toHaveLength(1);
    for (const id of [
      'scan-barcode-button',
      'search-food-button',
      'ai-food-search-button',
      'quick-food-entry-button',
    ]) {
      expect(within(screen.getByTestId('nutrition-today-actions')).getByTestId(id)).toBeTruthy();
    }
    expect(screen.getByTestId('log-food-button')).toHaveTextContent(/Food Library/);
    fireEvent.press(screen.getByTestId('log-food-button'));
    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary', undefined);
  });

  it('shows the foods as cards in a row that scrolls sideways, in the order they were logged', async () => {
    const banana = { ...sampleLog, id: 'log-2', foodNameSnapshot: 'Banana', calories: 105 };
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog, banana]);
    renderScreen();

    const card = await screen.findByTestId(`food-log-row-${sampleLog.id}`);
    const row = screen.getByTestId('nutrition-today-foods-scroll');
    expect(row.props.horizontal).toBe(true);
    // Each card stops at the row's start, either way.
    expect(row.props.snapToOffsets).toEqual([0, 224]);
    expect(row).toHaveTextContent(/Chicken Breast.*Banana/);
    // Its name, its calories with the amount, and its protein, carbs and fat.
    expect(card).toHaveTextContent(/Chicken Breast.*330 cal.*2 servings.*P 62\s+C 0\s+F 7/);
    expect(card.props.accessibilityLabel).toBe(
      'Chicken Breast, 2 servings: 330 calories, 62 grams protein, 0 grams carbs, 7 grams fat',
    );
    expect(card.props.accessibilityActions).toEqual([{ name: 'delete', label: 'Delete' }]);
    // The amount and Delete are in its sheet, not on the card.
    expect(screen.queryByTestId(`food-log-quantity-${sampleLog.id}`)).toBeNull();
    expect(screen.queryByTestId(`food-log-delete-${sampleLog.id}`)).toBeNull();
  });

  it('opens a food in a sheet: its figures, its amount and a quiet destructive Delete', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockDeleteFoodLog.mockResolvedValue(undefined);
    const view = renderScreen();
    await screen.findByTestId(`food-log-row-${sampleLog.id}`);

    openFood(sampleLog.id);
    const sheet = screen.getByTestId('food-log-sheet');
    expect(sheet).toHaveTextContent(/Chicken Breast/);
    expect(sheet).toHaveTextContent(/Logged at/);
    expect(screen.getByTestId(`food-log-figures-${sampleLog.id}`)).toHaveTextContent(
      /330.*Calories.*62 g.*Protein.*0 g.*Carbs.*7 g.*Fat/,
    );
    expect(
      screen.getByTestId(`food-log-quantity-${sampleLog.id}`).props.accessibilityLabel,
    ).toMatch(/^Amount of Chicken Breast, in servings/);
    const remove = screen.getByTestId(`food-log-delete-${sampleLog.id}`);
    expect(remove).toHaveTextContent('Delete from Today');
    expect(remove.props.accessibilityLabel).toBe('Delete Chicken Breast');

    await act(async () => {
      fireEvent.press(remove);
    });

    // Only this entry goes -- opening it and Delete are the two steps.
    // It leaves the page at once, with an Undo -- deleted only once that's gone (the page left).
    expect(screen.getByTestId('nutrition-today-undo')).toHaveTextContent(/deleted/);
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId(`food-log-row-${sampleLog.id}`)).toBeNull());
    expect(screen.queryByTestId(`food-log-quantity-${sampleLog.id}`)).toBeNull();
    view.unmount();
    expect(mockDeleteFoodLog).toHaveBeenCalledWith(sampleLog.id);
  });

  it('saves an amount typed when the sheet closes, once', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    let finish: (value: unknown) => void = () => undefined;
    mockUpdateFoodLogQuantity.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderScreen();
    await screen.findByTestId(`food-log-row-${sampleLog.id}`);

    openFood(sampleLog.id);
    const field = screen.getByTestId(`food-log-quantity-${sampleLog.id}`);
    fireEvent.changeText(field, '3');
    // The keyboard going and Done both finish it: it's saved the once.
    fireEvent(field, 'endEditing');
    fireEvent.press(screen.getByTestId('food-log-sheet-done'));
    await act(async () => {
      finish({ ...sampleLog, quantity: 3, calories: 495 });
    });

    expect(mockUpdateFoodLogQuantity).toHaveBeenCalledTimes(1);
    expect(mockUpdateFoodLogQuantity).toHaveBeenCalledWith(sampleLog, 3, undefined);
    expect(screen.queryByTestId(`food-log-quantity-${sampleLog.id}`)).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('nutrition-today-calories-eaten', includeHidden)).toHaveTextContent(
        '495',
      ),
    );
  });

  it('follows the foods with Copy Yesterday and Log Food tiles', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchFoodLogsForDay.mockResolvedValue([{ ...sampleLog, id: 'y-1' }]);
    renderScreen();
    await screen.findByTestId(`food-log-row-${sampleLog.id}`);

    const row = screen.getByTestId('nutrition-today-foods-scroll');
    expect(await within(row).findByTestId('nutrition-today-copy-yesterday')).toBeTruthy();
    expect(row).toHaveTextContent(/Chicken Breast.*Copy\s*Yesterday.*Log\s*Food/s);
    // No Save as Meal any more: Log Food is in its place.
    expect(screen.queryByTestId('nutrition-today-save-meal')).toBeNull();

    const logFood = within(row).getByTestId('nutrition-today-foods-log');
    expect(logFood.props.accessibilityLabel).toBe('Log Food from your Food Library');
    fireEvent.press(logFood);
    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary', undefined);
  });

  it("offers Log Food after the foods without yesterday's to copy", async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    renderScreen();
    await screen.findByTestId(`food-log-row-${sampleLog.id}`);

    const row = screen.getByTestId('nutrition-today-foods-scroll');
    expect(within(row).getByTestId('nutrition-today-foods-log')).toBeTruthy();
    expect(within(row).queryByTestId('nutrition-today-copy-yesterday')).toBeNull();
  });

  it('renders no bare text outside <Text>', async () => {
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    renderScreen();
    await screen.findByTestId(`food-log-row-${sampleLog.id}`);

    expectNoBareText();
  });
});

describe('NutritionTodayScreen -- Copy Yesterday', () => {
  const toast = { ...sampleLog, id: 'y-1', foodId: 'food-toast', foodNameSnapshot: 'Toast' };
  const eggs = {
    ...sampleLog,
    id: 'y-2',
    foodId: 'food-eggs',
    foodNameSnapshot: 'Eggs',
    quantity: 1,
    calories: 140,
    enteredAmount: 2,
    enteredUnit: 'servings',
  };

  it("reads yesterday's foods, and offers nothing to copy when there are none", async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    const [, day] = mockFetchFoodLogsForDay.mock.calls[0]!;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect((day as Date).toDateString()).toBe(yesterday.toDateString());
    expect(screen.queryByTestId('nutrition-today-copy-yesterday')).toBeNull();
  });

  it("logs yesterday's foods again, all ticked, leaving out any unticked", async () => {
    mockFetchFoodLogsForDay.mockResolvedValue([toast, eggs]);
    mockCopyFoodLogs.mockResolvedValue([
      { ...eggs, id: 'new-1', loggedAt: new Date().toISOString() },
    ]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('nutrition-today-copy-yesterday'));
    expect(screen.getByTestId('copy-yesterday-item-y-2')).toHaveTextContent(/2 servings · 140 cal/);
    expect(screen.getByTestId('copy-yesterday-submit')).toHaveTextContent('Log 2 Foods');

    fireEvent.press(screen.getByTestId('copy-yesterday-item-y-1'));
    expect(screen.getByTestId('copy-yesterday-item-y-1').props.accessibilityLabel).toMatch(
      /not selected/,
    );
    expect(screen.getByTestId('copy-yesterday-submit')).toHaveTextContent('Log 1 Food');
    await act(async () => {
      fireEvent.press(screen.getByTestId('copy-yesterday-submit'));
    });

    expect(mockCopyFoodLogs).toHaveBeenCalledWith('user-1', ['y-2'], [expect.any(String)]);
    // The copy is in Today's Foods straight away.
    expect(await screen.findByTestId('food-log-row-new-1')).toBeTruthy();
  });

  it('can be used before anything is logged today', async () => {
    mockFetchFoodLogsForDay.mockResolvedValue([toast]);
    renderScreen();

    expect(await screen.findByTestId('food-log-empty')).toBeTruthy();
    expect(await screen.findByTestId('nutrition-today-copy-yesterday')).toBeTruthy();
  });

  it('shows why nothing was copied when it fails', async () => {
    mockFetchFoodLogsForDay.mockResolvedValue([toast]);
    mockCopyFoodLogs.mockRejectedValue(new Error('network error'));
    renderScreen();

    fireEvent.press(await screen.findByTestId('nutrition-today-copy-yesterday'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('copy-yesterday-submit'));
    });

    expect(screen.getByTestId('copy-yesterday-error')).toHaveTextContent('network error');
  });
});

describe("NutritionTodayScreen -- the week's calorie budget", () => {
  // Only the clock is faked, so the screen's own reads still resolve normally.
  function setToday(date: Date) {
    jest.useFakeTimers({
      now: date,
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'hrtime',
        'performance',
      ],
    });
  }

  afterEach(() => {
    jest.useRealTimers();
  });

  const goals = { calories: 2000, proteinG: null, carbsG: null, fatG: null };

  it("adds this week's earlier days to today's foods, against 7 times the daily target", async () => {
    // A Wednesday.
    setToday(new Date(2026, 9, 21, 12, 0));
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchFoodLogsForRange.mockResolvedValue([
      { ...sampleLog, id: 'mon', calories: 1800, loggedAt: new Date(2026, 9, 19, 9).toISOString() },
      { ...sampleLog, id: 'tue', calories: 1200, loggedAt: new Date(2026, 9, 20, 9).toISOString() },
      // Today's own are counted from the shared cache, never twice.
      { ...sampleLog, id: 'log-1', loggedAt: new Date(2026, 9, 21, 9).toISOString() },
    ]);
    renderScreen();

    expect(await screen.findByTestId('weekly-budget-remaining')).toHaveTextContent(
      '10,670 cal left · 4 days to go',
    );
    expect(screen.getByTestId('weekly-budget-consumed')).toHaveTextContent('3,330');
    expect(screen.getByTestId('weekly-budget-target')).toHaveTextContent('/ 14,000 cal');
    expect(screen.getByText('This Week')).toBeTruthy();
    // The whole week, Sunday 00:00 to the next Sunday.
    expect(mockFetchFoodLogsForRange).toHaveBeenCalledWith(
      'user-1',
      new Date(2026, 9, 18),
      new Date(2026, 9, 25),
    );
  });

  it('counts the whole week through Saturday, its last day', async () => {
    setToday(new Date(2026, 9, 24, 20, 0));
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchFoodLogsForRange.mockResolvedValue([
      { ...sampleLog, id: 'sun-to-fri', calories: 11000 },
    ]);
    renderScreen();

    expect(await screen.findByTestId('weekly-budget-remaining')).toHaveTextContent(
      '2,670 cal left · 1 day to go',
    );
    expect(mockFetchFoodLogsForRange).toHaveBeenCalledWith(
      'user-1',
      new Date(2026, 9, 18),
      new Date(2026, 9, 25),
    );
  });

  it('moves at once when a food is deleted today', async () => {
    setToday(new Date(2026, 9, 21, 12, 0));
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchFoodLogsForRange.mockResolvedValue([{ ...sampleLog, id: 'mon', calories: 1000 }]);
    mockDeleteFoodLog.mockResolvedValue(undefined);
    renderScreen();
    expect(await screen.findByTestId('weekly-budget-consumed')).toHaveTextContent('1,330');

    await act(async () => {
      deleteFood('log-1');
    });

    expect(screen.getByTestId('weekly-budget-consumed')).toHaveTextContent('1,000');
  });

  it('starts again from 0 on a Sunday: nothing before today counts', async () => {
    setToday(new Date(2026, 9, 25, 12, 0));
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchFoodLogsForRange.mockResolvedValue([
      { ...sampleLog, id: 'log-1', loggedAt: new Date(2026, 9, 25, 9).toISOString() },
    ]);
    renderScreen();

    expect(await screen.findByTestId('weekly-budget-remaining')).toHaveTextContent(
      '13,670 cal left · 7 days to go',
    );
    expect(mockFetchFoodLogsForRange).toHaveBeenCalledWith(
      'user-1',
      new Date(2026, 9, 25),
      new Date(2026, 9, 32),
    );
  });

  it('reads the week for what the target is for -- a cut, from the target against maintenance', async () => {
    setToday(new Date(2026, 9, 21, 12, 0));
    // About 2,750 a day to maintain for this profile; a 2,000 target is a cut.
    (fetchMyProfile as jest.Mock).mockResolvedValueOnce({
      id: 'user-1',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      gender: 'male',
      birthday: '1995-01-01',
      heightValue: 180,
      heightUnit: 'cm',
      weightValue: 80,
      activityLevel: 'moderately_active',
    });
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    // Sunday to Tuesday each logged, under the target.
    mockFetchFoodLogsForRange.mockResolvedValue(
      [18, 19, 20].map((date) => ({
        ...sampleLog,
        id: `oct-${date}`,
        calories: 1500,
        loggedAt: new Date(2026, 9, date, 12).toISOString(),
      })),
    );
    renderScreen();

    // The week in full, a tap away.
    fireEvent.press(await screen.findByTestId('nutrition-today-week'));
    expect(await screen.findByTestId('weekly-budget-goal-label')).toHaveTextContent(
      /^Cutting · [\d,]+ below maintenance$/,
    );
    expect(screen.getByTestId('weekly-budget-logging')).toHaveTextContent(
      'Food logged on every day so far.',
    );
    expect(screen.getByTestId('weekly-budget-goal-note')).toHaveTextContent(
      'Under your target so far: on track for your cut.',
    );
  });

  it('says which dates the week covers and when it starts over', async () => {
    setToday(new Date(2026, 9, 21, 12, 0));
    mockFetchNutritionGoals.mockResolvedValue(goals);
    renderScreen();

    expect(await screen.findByTestId('weekly-budget-range')).toHaveTextContent('Oct 18 – 24');
    fireEvent.press(screen.getByTestId('nutrition-today-week'));
    expect(await screen.findByTestId('weekly-budget-starts-over')).toHaveTextContent(
      'Oct 18 – 24 · starts over Sunday at 12:00 AM',
    );
  });

  it('never counts a day with nothing logged as 0 eaten, and offers a labelled estimate for it', async () => {
    // A Wednesday: Sunday and Tuesday logged, Monday not.
    setToday(new Date(2026, 9, 21, 12, 0));
    (fetchMyProfile as jest.Mock).mockResolvedValueOnce({
      id: 'user-1',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      gender: 'male',
      birthday: '1995-01-01',
      heightValue: 180,
      heightUnit: 'cm',
      weightValue: 80,
      activityLevel: 'moderately_active',
    });
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockFetchFoodLogsForRange.mockResolvedValue([
      {
        ...sampleLog,
        id: 'sun',
        calories: 1800,
        loggedAt: new Date(2026, 9, 18, 12).toISOString(),
      },
      {
        ...sampleLog,
        id: 'tue',
        calories: 2000,
        loggedAt: new Date(2026, 9, 20, 12).toISOString(),
      },
    ]);
    renderScreen();

    // What was logged stays what was logged: 1,800 + 2,000 + today's 330.
    expect(await screen.findByTestId('weekly-budget-consumed')).toHaveTextContent('4,130');
    // The days with nothing logged are never named (Harbir's call), on the page or in the week.
    expect(screen.queryByTestId('weekly-budget-unlogged')).toBeNull();
    expect(screen.queryByText(/Nothing logged on/)).toBeNull();
    fireEvent.press(screen.getByTestId('nutrition-today-week'));
    await screen.findByTestId('weekly-budget-goal-note');
    expect(screen.queryByTestId('weekly-budget-logging')).toBeNull();
    // Under the target only because Monday is missing: the week isn't read as a cut.
    expect(screen.getByTestId('weekly-budget-goal-note')).toHaveTextContent(
      'Log the missing days to see how the week sits with your goal.',
    );

    // The estimate shows only when asked for, labelled, with how it's worked out.
    expect(screen.queryByTestId('weekly-budget-estimate')).toBeNull();
    fireEvent.press(screen.getByTestId('weekly-budget-estimate-toggle'));
    expect(screen.getByTestId('weekly-budget-estimate-value')).toHaveTextContent(
      'About 6,030 of 14,000 cal, had the unlogged day been like the rest.',
    );
    expect(screen.getByTestId('weekly-budget-estimate-how')).toHaveTextContent(
      "Each day with nothing logged is counted as your logged days' average, 1,900 cal. What you've logged is still 4,130 cal.",
    );
    expect(screen.getByTestId('weekly-budget-consumed')).toHaveTextContent('4,130');
    fireEvent.press(screen.getByTestId('weekly-budget-estimate-toggle'));
    expect(screen.queryByTestId('weekly-budget-estimate')).toBeNull();
  });

  it('offers to set a target when there is none', async () => {
    renderScreen();

    fireEvent.press(await screen.findByTestId('weekly-budget-set-target'));

    expect(mockNavigate).toHaveBeenCalledWith('NutritionGoals');
  });

  it("says when the week's earlier days couldn't be read", async () => {
    setToday(new Date(2026, 9, 21, 12, 0));
    mockFetchNutritionGoals.mockResolvedValue(goals);
    mockFetchFoodLogsForRange.mockRejectedValue(new Error('network error'));
    renderScreen();

    expect(await screen.findByTestId('weekly-budget-error')).toBeTruthy();
  });
});

describe('NutritionTodayScreen -- any day', () => {
  // A Wednesday. Only the clock is faked, so the screen's own reads still resolve normally.
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2026, 9, 21, 12, 0),
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'hrtime',
        'performance',
      ],
    });
    // Moves between days are instant, as under Reduce Motion.
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    mockFetchFoodLogsForDay.mockImplementation(async (_userId: string, date: Date) =>
      dayKey(date) === '2026-10-20' ? [{ ...sampleLog, id: 'log-tuesday' }] : [],
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const dayLabelText = () => screen.getByTestId('nutrition-day-text');
  // A swipe turns the day; assistive tech adjusts the date instead -- the same turn.
  function turn(direction: 'previous' | 'next') {
    fireEvent(screen.getByTestId('nutrition-day-label'), 'accessibilityAction', {
      nativeEvent: { actionName: direction === 'previous' ? 'decrement' : 'increment' },
    });
  }

  it('starts on today', async () => {
    renderScreen();

    await screen.findByTestId('food-log-empty');
    expect(dayLabelText()).toHaveTextContent('Today, Oct 21');
  });

  it('turns from today to tomorrow, logs to tomorrow there, and comes back', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    turn('next');

    expect(dayLabelText()).toHaveTextContent('Thursday, Oct 22');
    expect(await screen.findByText('No foods logged this day')).toBeTruthy();
    fireEvent.press(screen.getByTestId('quick-food-entry-button'));
    expect(mockNavigate).toHaveBeenCalledWith('QuickFoodEntry', { day: '2026-10-22' });

    turn('previous');
    expect(dayLabelText()).toHaveTextContent('Today, Oct 21');
  });

  it('turns to tomorrow on a swipe from right to left across the page', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');
    const content = screen.getByTestId('nutrition-day-content');

    act(() => {
      content.props.onResponderGrant(fakeTouch(0, 0, 1));
      content.props.onResponderMove(fakeTouch(-140, 6, 140, { x: 0, y: 0, time: 1 }));
      content.props.onResponderRelease(fakeTouch(-140, 6, 150, { x: -140, y: 6, time: 140 }));
    });

    expect(dayLabelText()).toHaveTextContent('Thursday, Oct 22');
  });

  it('holds the page still while a day is swiped, so its scroll cannot take the swipe', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');
    const content = screen.getByTestId('nutrition-day-content');
    const page = () => screen.UNSAFE_getByType(ScrollView);
    expect(page().props.scrollEnabled).toBe(true);

    // Claimed on the way down, at a few points sideways.
    expect(content.props.onMoveShouldSetResponderCapture(fakeTouch(8, 1, 16))).toBe(true);
    act(() => {
      content.props.onResponderGrant(fakeTouch(8, 1, 16));
    });
    expect(page().props.scrollEnabled).toBe(false);
    expect(content.props.onResponderTerminationRequest(fakeTouch(8, 1, 20))).toBe(false);

    act(() => {
      content.props.onResponderRelease(fakeTouch(8, 1, 40));
    });
    expect(page().props.scrollEnabled).toBe(true);
  });

  it('turns to the day before on a swipe from left to right across the page', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');
    const content = screen.getByTestId('nutrition-day-content');

    act(() => {
      content.props.onResponderGrant(fakeTouch(0, 0, 1));
      content.props.onResponderMove(fakeTouch(140, 6, 140, { x: 0, y: 0, time: 1 }));
      content.props.onResponderRelease(fakeTouch(140, 6, 150, { x: 140, y: 6, time: 140 }));
    });

    expect(await screen.findByTestId('food-log-row-log-tuesday')).toBeTruthy();
    expect(dayLabelText()).toHaveTextContent('Tuesday, Oct 20');
  });

  it('turns the day by its arrows as well as a swipe, and the date is adjustable for VoiceOver', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    const label = screen.getByTestId('nutrition-day-label');
    expect(label.props.accessibilityRole).toBe('adjustable');
    expect(label.props.accessibilityValue).toEqual({
      text: 'Today, Wednesday, October 21',
    });
    fireEvent.press(screen.getByTestId('nutrition-day-previous'));
    expect(await screen.findByTestId('food-log-row-log-tuesday')).toBeTruthy();
    expect(dayLabelText()).toHaveTextContent('Tuesday, Oct 20');
    fireEvent.press(screen.getByTestId('nutrition-day-next'));
    await waitFor(() => expect(dayLabelText()).toHaveTextContent('Today, Oct 21'));
    // The day's widgets take the swipe (as does the bar above them).
    expect(screen.getByTestId('nutrition-day-content').props.onResponderMove).toEqual(
      expect.any(Function),
    );
  });

  it("moves to the day before and shows that day's foods, with its own wording", async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    turn('previous');

    expect(await screen.findByTestId('food-log-row-log-tuesday')).toBeTruthy();
    expect(dayLabelText()).toHaveTextContent('Tuesday, Oct 20');
    // Named by its date at the top; the list is just its foods.
    expect(screen.getByText('Foods')).toBeTruthy();
    expect(screen.queryByText(/Yesterday/)).toBeNull();
    // The week's budget shows on every day; Copy Yesterday is today's only.
    expect(screen.getByTestId('nutrition-today-week')).toBeTruthy();
    expect(screen.queryByTestId('nutrition-today-copy-yesterday')).toBeNull();
  });

  it('says when nothing was logged that day', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');
    turn('previous');

    expect(await screen.findByText('No foods logged this day')).toBeTruthy();
  });

  it('logs to the day shown, every way there is to log', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');
    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');

    fireEvent.press(screen.getByTestId('log-food-button'));
    fireEvent.press(screen.getByTestId('search-food-button'));
    fireEvent.press(screen.getByTestId('scan-barcode-button'));
    fireEvent.press(screen.getByTestId('ai-food-search-button'));
    fireEvent.press(screen.getByTestId('quick-food-entry-button'));

    const day = { day: '2026-10-20' };
    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary', day);
    expect(mockNavigate).toHaveBeenCalledWith('FoodSearch', day);
    expect(mockNavigate).toHaveBeenCalledWith('BarcodeScanner', day);
    expect(mockNavigate).toHaveBeenCalledWith('AiFoodSearch', day);
    expect(mockNavigate).toHaveBeenCalledWith('QuickFoodEntry', day);
  });

  it('logs to today, with no day handed on, from today', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    fireEvent.press(screen.getByTestId('quick-food-entry-button'));

    expect(mockNavigate).toHaveBeenCalledWith('QuickFoodEntry', undefined);
  });

  it('comes back to today by the next day, with no button back to today on any day', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');

    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');
    expect(screen.queryByText('Back to Today')).toBeNull();
    turn('previous');
    turn('previous');
    expect(dayLabelText()).toHaveTextContent('Sunday, Oct 18');
    expect(screen.queryByText('Back to Today')).toBeNull();
    turn('next');
    turn('next');
    turn('next');
    turn('next');
    expect(dayLabelText()).toHaveTextContent('Thursday, Oct 22');
    expect(screen.queryByText('Back to Today')).toBeNull();

    turn('previous');
    expect(dayLabelText()).toHaveTextContent('Today, Oct 21');
    expect(screen.getByTestId('nutrition-today-week')).toBeTruthy();
  });

  it('shows today again once the page is left and come back to', async () => {
    const nav = navigationWithEvents();
    renderScreen(route, nav);
    nav.emit('focus');
    await screen.findByTestId('food-log-empty');
    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');

    // Off to the day's foods, say, and back.
    fireEvent.press(screen.getByTestId('nutrition-today-view-all'));
    nav.emit('blur');
    nav.emit('focus');

    expect(dayLabelText()).toHaveTextContent('Today, Oct 21');
  });

  it('comes back to the day it logged to, then shows today again the next time', async () => {
    const nav = navigationWithEvents();
    renderScreen(route, nav);
    nav.emit('focus');
    await screen.findByTestId('food-log-empty');
    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');

    fireEvent.press(screen.getByTestId('search-food-button'));
    expect(mockNavigate).toHaveBeenCalledWith('FoodSearch', { day: '2026-10-20' });
    nav.emit('blur');
    nav.emit('focus');
    expect(dayLabelText()).toHaveTextContent('Tuesday, Oct 20');

    fireEvent.press(screen.getByTestId('nutrition-today-edit-targets'));
    nav.emit('blur');
    nav.emit('focus');
    expect(dayLabelText()).toHaveTextContent('Today, Oct 21');
  });

  it('keeps a day handed to it as the page opens', async () => {
    const nav = navigationWithEvents();
    renderScreen({ params: { day: '2026-10-20' } } as never, nav);
    nav.emit('focus');

    expect(await screen.findByTestId('food-log-row-log-tuesday')).toBeTruthy();
    expect(dayLabelText()).toHaveTextContent('Tuesday, Oct 20');
  });

  it("shows the week's budget on any day, through that day, and another week by its Sunday", async () => {
    mockFetchNutritionGoals.mockResolvedValue({
      calories: 2000,
      proteinG: null,
      carbsG: null,
      fatG: null,
    });
    mockFetchFoodLogsForRange.mockImplementation(async (_userId: string, start: Date) =>
      dayKey(start) === '2026-10-18'
        ? [
            {
              ...sampleLog,
              id: 'sun',
              calories: 1000,
              loggedAt: new Date(2026, 9, 18, 9).toISOString(),
            },
            {
              ...sampleLog,
              id: 'mon',
              calories: 1500,
              loggedAt: new Date(2026, 9, 19, 9).toISOString(),
            },
            { ...sampleLog, id: 'log-tuesday', loggedAt: new Date(2026, 9, 20, 9).toISOString() },
          ]
        : [
            {
              ...sampleLog,
              id: 'prev',
              calories: 2000,
              loggedAt: new Date(2026, 9, 12, 9).toISOString(),
            },
          ],
    );
    renderScreen();
    await screen.findByTestId('food-log-empty');

    // Tuesday: Sunday and Monday, and Tuesday's own 330.
    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');
    expect(screen.getByText('This Week')).toBeTruthy();
    expect(await screen.findByTestId('weekly-budget-consumed')).toHaveTextContent('2,830');
    expect(screen.getByTestId('weekly-budget-remaining')).toHaveTextContent(
      '11,170 cal left · 5 days to go',
    );

    // Saturday the 17th is in the week before.
    turn('previous');
    turn('previous');
    turn('previous');
    expect(dayLabelText()).toHaveTextContent('Saturday, Oct 17');
    expect(await screen.findByText('Week of October 11')).toBeTruthy();
    expect(mockFetchFoodLogsForRange).toHaveBeenCalledWith(
      'user-1',
      new Date(2026, 9, 11),
      new Date(2026, 9, 18),
    );
    expect(await screen.findByTestId('weekly-budget-remaining')).toHaveTextContent(
      '12,000 cal left · 1 day to go',
    );
  });

  it("deletes a past day's food there", async () => {
    mockDeleteFoodLog.mockResolvedValue(undefined);
    const view = renderScreen();
    await screen.findByTestId('food-log-empty');
    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');

    await act(async () => {
      deleteFood('log-tuesday');
    });

    // It leaves the page at once, with an Undo -- deleted only once that's gone (the page left).
    expect(screen.getByTestId('nutrition-today-undo')).toHaveTextContent(/deleted/);
    expect(mockDeleteFoodLog).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('food-log-row-log-tuesday')).toBeNull());
    view.unmount();
    expect(mockDeleteFoodLog).toHaveBeenCalledWith('log-tuesday');
  });

  it('opens on any day handed to it, tomorrow included', async () => {
    const { unmount } = renderScreen({ params: { day: '2026-10-20' } } as never);
    expect(await screen.findByTestId('food-log-row-log-tuesday')).toBeTruthy();
    expect(dayLabelText()).toHaveTextContent('Tuesday, Oct 20');
    unmount();

    renderScreen({ params: { day: '2026-10-22' } } as never);
    await screen.findByTestId('food-log-empty');
    expect(dayLabelText()).toHaveTextContent('Thursday, Oct 22');
  });

  it('opens the calendar from the date, on the day shown', async () => {
    renderScreen();
    await screen.findByTestId('food-log-empty');
    turn('previous');
    await screen.findByTestId('food-log-row-log-tuesday');

    fireEvent.press(screen.getByTestId('nutrition-day-label'));

    expect(mockNavigate).toHaveBeenCalledWith('NutritionHistory', { date: '2026-10-20' });
  });
});

describe('NutritionTodayScreen -- saving an amount from the keyboard', () => {
  it('puts a check above the number pad that finishes the amount, which saves it', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    mockFetchTodaysFoodLogs.mockResolvedValue([sampleLog]);
    mockUpdateFoodLogQuantity.mockResolvedValue({ ...sampleLog, quantity: 3 });
    renderScreen();
    await screen.findByTestId(`food-log-row-${sampleLog.id}`);
    openFood(sampleLog.id);
    const field = screen.getByTestId(`food-log-quantity-${sampleLog.id}`);

    expect(field.props.inputAccessoryViewID).toBe('food-log-amount-done');
    expect(field.props.returnKeyType).toBe('done');
    fireEvent.changeText(field, '3');
    fireEvent.press(screen.getByTestId('food-log-amount-save'));
    expect(dismiss).toHaveBeenCalled();
    // The keyboard going away ends the editing, which saves the amount.
    await act(async () => {
      fireEvent(field, 'endEditing');
    });
    expect(mockUpdateFoodLogQuantity).toHaveBeenCalledWith(sampleLog, 3, undefined);
    dismiss.mockRestore();
  });
});
