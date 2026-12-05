import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Keyboard,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { Text } from '../design/Text';
import { AnimatedBar } from '../design/AnimatedBar';
import { TutorialTarget, useOfferTutorial } from '../tutorials/TutorialProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { BottomSheet } from '../design/BottomSheet';
import { Card } from '../design/Card';
import { UndoToast } from '../design/UndoToast';
import { UNDO_MS, UNDO_MS_SCREEN_READER } from '../workouts/setRemovals';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { Press } from '../design/Press';
import { RiseIn, RiseInStack } from '../design/RiseIn';
import { Screen } from '../design/Screen';
import { SkeletonCards } from '../design/Skeleton';
import { HeroFigure } from '../design/StatStrip';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { DayBar } from '../nutrition/DayBar';
import { useProfile } from '../profile/ProfileProvider';
import { buildCalorieProfileInput, computeMaintenanceCalories } from '../nutrition/calorieTargets';
import { MacroRows, type MacroFigure } from '../nutrition/MacroRows';
import { FoodCarousel, type FoodCarouselShortcut } from '../nutrition/FoodCarousel';
import { LoggedFoodSheet } from '../nutrition/LoggedFoodSheet';
import { useFoodLog } from '../nutrition/FoodLogProvider';
import { getCurrentWeekRange } from '../dashboard/weeklyProgress';
import { fetchFoodLogsForRange, type FoodLogRow } from '../nutrition/foodLogQueries';
import { isTodayKey, shiftDay, todayKey, weekOfLabel } from '../nutrition/logDay';
import { dayFromKey, dayKey } from '../lib/dayKey';
import { logMeasures, servingsFor } from '../nutrition/logQuantity';
import {
  calculateRemaining,
  calorieGoalFor,
  daysLeftInWeek,
  sumDailyTotals,
} from '../nutrition/nutritionCalculations';
import { useNutritionGoals } from '../nutrition/NutritionGoalsProvider';
import { useDaySwipe } from '../nutrition/useDaySwipe';
import { type NutritionGoals } from '../nutrition/nutritionGoalQueries';
import { CopyYesterdaySheet } from '../nutrition/TodayShortcutSheets';
import { readAheadDayLogs, readDayLogs, useDayLogs } from '../nutrition/useDayLogs';
import { WeeklyCalorieBudget } from '../nutrition/WeeklyCalorieBudget';
import { MicronutrientsWidget } from '../nutrition/MicronutrientsWidget';
import { weekLogging, weekRangeText } from '../nutrition/weekLogging';
import { useShowAllAtOnce } from '../lib/useShowAllAtOnce';
import { wholeFigureText } from '../nutrition/wholeFigures';
import { inlineFigure } from '../design/FigureLine';

type Props = RootStackScreenProps<'Nutrition'>;

const EMPTY_GOALS: NutritionGoals = { calories: null, proteinG: null, carbsG: null, fatG: null };
// Another day's foods before they've been read: one array, so what depends on the foods stays put.
const NO_LOGS: FoodLogRow[] = [];

// The Nutrition tab's own root screen (see App.tsx's bottom nav) -- a day's
// intake against the user's targets, with the day's logged foods. Today by
// default; any other day -- before today, or ahead of it to plan -- by
// swiping (right for the day before, left for the day after), or from
// Nutrition History's calendar (route.params.day). Today is the shared, live
// food log (FoodLogProvider); any other day is read for itself (useDayLogs).
// Logging from another day logs to it -- the day goes with each way to log as a route param
// -- and every day shows its week's calorie budget; only today shows Copy Yesterday.
//
// Layout (Harbir's one-page design, in Meet Day -- section 5): all of it fits one iPhone 15-sized
// screen with nothing to scroll -- a smaller phone still scrolls the page. The day on one line
// (DayBar compact: an arrow either side, the date between, tapped for the calendar), then, rising
// in like every other page's:
// - **The day's figures** (the one hero card): what's left of the calorie target as the page's
//   one big figure ("1,260", "cal left · 1,240 of 2,500" -- "cal over" past it; with no target,
//   what's been eaten), Edit Targets beside it -- the targets show beside each figure, so there's
//   no card of them -- an 8pt bar, protein / carbs / fat as three figures with thin bars
//   (MacroRows strip), then one row to the vitamins and minerals for the day shown
//   (MicronutrientsWidget). A bar lights up in chalk once its figure reaches its target, with a
//   soft tick when that happens on the page (Harbir's pick: never red, never judged).
// - **Log Food**, with the Food Library as its link: four outlined tiles -- Scan Barcode, Search
//   Food, Describe Food (AI) and Quick Entry -- every way into the same logging flow.
// - **Today's Foods**, with View All (every food of the day as a list, DayFoodsScreen), taking the
//   room that's left: the foods
//   as a row of cards scrolled sideways, either way (FoodCarousel) -- each its picture, its name,
//   its calories, amount and macros as snapshotted when it was logged; a tap opens it in a sheet
//   (LoggedFoodSheet) to change the amount or delete it -- then two quiet tiles: Copy Yesterday
//   (when yesterday has foods -- a sheet of them, all ticked, logged again now) and Log Food (the
//   Food Library, to log another). With none yet, an empty state with the page's one filled
//   button, Log Your First Meal, and Copy Yesterday under it. A food logged lands in the row once
//   the page is back in view, and the bars fill to the new totals then (Harbir's "food lands").
// - **This Week**: the week's calorie budget -- 7 times the daily target, Sunday to Saturday --
//   as one row on a hairline: a bar, what's been eaten against it and what's left
//   (WeeklyCalorieBudget summary); a tap opens the rest in a sheet.
/** A day key worth showing: a real day, not ahead of today; today otherwise. */
function shownDayFrom(key: string | undefined): string {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return todayKey();
  return key;
}

export function NutritionTodayScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const userId = user?.id;
  const { nutritionTheme } = useProgressTheme();
  // Goals rarely change and are shared with ProfileScreen/NutritionGoalsScreen
  // via the same cache; today's logs are shared too (FoodLogProvider), write-
  // through from here, LogFoodStep (Food Library/Search/Barcode Scanner) and
  // Delete/quantity edits below -- none of that needs a re-fetch of its own
  // any more, from this screen or any other.
  const { goals: savedGoals, loading: goalsLoading, error: goalsError } = useNutritionGoals();
  // The daily targets. Every figure on this page is measured against these.
  const goals: NutritionGoals = savedGoals ?? EMPTY_GOALS;
  const [day, setDay] = useState(() => shownDayFrom(route.params?.day));
  // A day chosen in Nutrition History replaces the one shown -- even the same day again, after
  // swiping away from it: each navigation hands over new params.
  const routeParams = route.params;
  useEffect(() => {
    if (routeParams?.day) setDay(shownDayFrom(routeParams.day));
  }, [routeParams]);
  const isToday = isTodayKey(day);
  const todayLog = useFoodLog();
  const pastLog = useDayLogs(userId, isToday ? null : day, navigation);
  // Another day's foods are shown only once they're that day's -- never the last day's in its place.
  const pastReady = pastLog.day === day;
  const dayLogs = isToday ? todayLog.logs : pastReady ? pastLog.logs : NO_LOGS;
  // A food just deleted, waiting out its Undo: gone from the page -- its card and the day's
  // figures -- while it can still come back (Harbir's quality pass, undo toasts).
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const logs = useMemo(
    () => (removing ? dayLogs.filter((log) => log.id !== removing.id) : dayLogs),
    [dayLogs, removing],
  );
  const logsLoading = isToday ? todayLog.loading : !pastReady || pastLog.loading;
  const logsError = isToday ? todayLog.error : pastLog.error;
  const updateQuantity = isToday ? todayLog.updateQuantity : pastLog.updateQuantity;
  const removeLog = isToday ? todayLog.removeLog : pastLog.removeLog;
  const refetchLogs = isToday ? todayLog.refetch : pastLog.refetch;
  // The day's foods failed to load: nothing on the day can be counted -- not 0 eaten, and not its
  // whole target remaining -- until they do, so the day's figures give way to a retry.
  const dayFailed = !logsLoading && logsError !== null;
  const [retryingLogs, setRetryingLogs] = useState(false);
  async function retryDayLogs() {
    setRetryingLogs(true);
    try {
      await refetchLogs();
    } finally {
      setRetryingLogs(false);
    }
  }
  // Each way to log logs to the day shown: nothing for today, the day for any other.
  const logParams = isToday ? undefined : { day };

  // Leaving the page and coming back to it shows today again -- there's no button back to today.
  // A way to log is the exception: it logs to the day shown and comes back to it, so the food
  // just logged is there to see.
  const leftToLog = useRef(false);
  function logVia(
    to: 'FoodLibrary' | 'BarcodeScanner' | 'FoodSearch' | 'AiFoodSearch' | 'QuickFoodEntry',
  ) {
    leftToLog.current = true;
    navigation.navigate(to, logParams);
  }
  // Whether the page is in view: what's logged from another page shows arriving once it's back.
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    let left = false;
    const offBlur = navigation.addListener('blur', () => {
      left = true;
      setFocused(false);
    });
    const offFocus = navigation.addListener('focus', () => {
      setFocused(true);
      if (!left) return;
      left = false;
      if (leftToLog.current) {
        leftToLog.current = false;
        return;
      }
      setDay(todayKey());
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [navigation]);

  // Moving between days: a swipe turns the day (useDaySwipe), as do the day bar's arrows. Swiping
  // right goes back a day, left forward -- tomorrow and on too. A sideways drag on the foods
  // scrolls them instead.
  const reduceMotion = useReduceMotionPreference();
  const { width } = useWindowDimensions();
  // The widgets rise in as the page opens, like every page's; once the day has been moved,
  // they turn with it instead, so a new day's widgets never rise in on top of the turn.
  const [moved, setMoved] = useState(false);

  function showDay(to: string) {
    setMoved(true);
    setDay(to);
  }
  const dayTurn = useDaySwipe({ day, onDay: showDay, width, reduceMotion });

  const [quantityInputs, setQuantityInputs] = useState<Record<string, string>>({});
  // The food open in its sheet, if any -- by id, so the sheet always shows it as it is now, and
  // closes once it's gone.
  const [openLogId, setOpenLogId] = useState<string | null>(null);
  // An amount being saved, per food: the same amount isn't saved twice at once (the keyboard
  // going and the sheet closing both finish it).
  const savingAmount = useRef<Record<string, string>>({});
  // The foods being deleted, while they go.
  const deleting = useRef(new Set<string>());
  const [error, setError] = useState<string | null>(null);
  const [yesterdayLogs, setYesterdayLogs] = useState<FoodLogRow[]>([]);
  // The foods of the week the day shown is in (Sunday to Saturday), for its calorie budget.
  const [weekLogs, setWeekLogs] = useState<{ start: number; rows: FoodLogRow[] } | null>(null);
  const [weekFailed, setWeekFailed] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  // The week in full -- its unlogged days, how it sits with the goal, the estimate -- in a sheet.
  const [weekOpen, setWeekOpen] = useState(false);

  // Yesterday's foods, for Copy Yesterday. Read each time Today opens -- it's opened fresh on
  // every visit -- and only a shortcut, so a failure just leaves it out.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // The same read a swipe to yesterday shows at once (readDayLogs remembers it).
    readDayLogs(userId, shiftDay(todayKey(), -1))
      .then((rows) => {
        if (!cancelled) setYesterdayLogs(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // The days either side of the one shown are read ahead -- the next swipe's, either way. Today's
  // own foods are the shared log's, and yesterday's come with Copy Yesterday's read.
  useEffect(() => {
    if (!userId) return;
    for (const neighbour of [shiftDay(day, -1), shiftDay(day, 1)]) {
      if (!isTodayKey(neighbour)) readAheadDayLogs(userId, neighbour);
    }
  }, [userId, day]);

  // The week of the day shown, for the week's calorie budget on any day -- read as the page opens
  // and again each time the day changes; within the same week the last read counts meanwhile,
  // so a swipe never blanks the bar. Only the latest read is kept.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const { start, end } = getCurrentWeekRange(dayFromKey(day));
    setWeekFailed(false);
    fetchFoodLogsForRange(userId, start, end)
      .then((rows) => {
        if (!cancelled) setWeekLogs({ start: start.getTime(), rows });
      })
      .catch(() => {
        if (!cancelled) setWeekFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, day]);

  // Seeds a draft input for any log not already tracked (a fresh load, or a
  // food logged elsewhere while this screen is mounted) without touching an
  // entry the user is already editing.
  useEffect(() => {
    setQuantityInputs((prev) => {
      const next: Record<string, string> = { ...prev };
      let changed = false;
      for (const log of logs) {
        if (!(log.id in next)) {
          next[log.id] = String(log.enteredAmount ?? log.quantity);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [logs]);

  // The day's totals. While the page is out of view they hold at what was last seen, so a food
  // logged from another page fills the bars as the page comes back, where it can be seen.
  const liveConsumed = useMemo(() => sumDailyTotals(logs), [logs]);
  const [heldConsumed, setHeldConsumed] = useState(liveConsumed);
  if (focused && heldConsumed !== liveConsumed) setHeldConsumed(liveConsumed);
  const consumed = focused ? liveConsumed : heldConsumed;
  // A figure reaching its target lights its bar with a soft tick -- one tick, however many bars
  // light at once.
  const lastTick = useRef(0);
  function tick() {
    const now = Date.now();
    if (now - lastTick.current < 300) return;
    lastTick.current = now;
    haptic('selection');
  }
  // What the daily target is for -- a cut, maintaining or a bulk -- from it against the
  // maintenance estimate Nutrition Goals' calculator works out from the profile; none without
  // the details it needs.
  const { profile } = useProfile();
  const calorieGoal = useMemo(() => {
    const input = profile
      ? buildCalorieProfileInput({
          gender: profile.gender,
          birthday: profile.birthday,
          heightCm: profile.heightValue,
          weightKg: profile.weightValue,
          activityLevel: profile.activityLevel,
        })
      : null;
    return calorieGoalFor(goals.calories, input ? computeMaintenanceCalories(input) : null);
  }, [profile, goals.calories]);
  // The week through the day shown: its days before that day from the week's read, and the day's
  // own from its foods above, so a food logged, edited or deleted here moves the bar at once.
  const week = useMemo(() => {
    const shown = dayFromKey(day);
    const start = getCurrentWeekRange(shown).start;
    const earlier =
      weekLogs?.start === start.getTime()
        ? sumDailyTotals(weekLogs.rows.filter((row) => new Date(row.loggedAt) < shown)).calories
        : null;
    const thisWeek = start.getTime() === getCurrentWeekRange().start.getTime();
    return {
      earlier,
      title: thisWeek ? 'This Week' : weekOfLabel(dayKey(start)),
      daysLeft: daysLeftInWeek(shown),
      rangeText: weekRangeText(start),
      // Which of the week's days before this one have nothing logged -- missing, never 0 eaten.
      logging: weekLogs?.start === start.getTime() ? weekLogging(weekLogs.rows, start, day) : null,
    };
  }, [day, weekLogs]);
  const remaining = useMemo(() => calculateRemaining(consumed, goals), [consumed, goals]);
  // The page shows all at once: the first time, the week's budget comes with the day's foods (or
  // soon after, if its read is slow), never a moment later.
  const showPage = useShowAllAtOnce(weekLogs !== null || weekFailed);
  // The day's foods failing has its own retry in place of the day's figures (dayFailed).
  const displayError = error ?? goalsError;
  const accent = nutritionTheme.accent;

  // A log's amount is edited the way it was typed -- "2" cookies, "150" g -- and turned into
  // servings from the log's own serving snapshot. A log from before amounts were kept is in
  // servings. Zero takes the food off the day, the same as its Delete: a log is only ever of
  // some amount (food_logs keeps quantities above zero), and only this entry goes -- the food
  // stays in the library and every other day's log of it stays as it was. Anything that isn't
  // an amount (blank, negative, not a number) puts back the one there was.
  async function handleUpdateQuantity(log: FoodLogRow) {
    const typed = (quantityInputs[log.id] ?? '').trim().replace(',', '.');
    if (savingAmount.current[log.id] === typed || deleting.current.has(log.id)) return;
    const amount = Number(typed);
    const unit = log.enteredUnit ?? 'servings';
    const current = log.enteredAmount ?? log.quantity;
    if (typed !== '' && amount === 0) {
      savingAmount.current[log.id] = typed;
      await handleDelete(log.id);
      delete savingAmount.current[log.id];
      return;
    }
    if (typed === '' || !Number.isFinite(amount) || amount < 0) {
      setQuantityInputs((prev) => ({ ...prev, [log.id]: String(current) }));
      return;
    }
    if (amount === current) return;
    const servings = servingsFor(amount, unit, logMeasures(log));
    if (!(servings > 0)) return;
    setError(null);
    savingAmount.current[log.id] = typed;
    try {
      const updated = await updateQuantity(
        log,
        servings,
        log.enteredUnit ? { amount, unit: log.enteredUnit } : undefined,
      );
      setQuantityInputs((prev) => ({
        ...prev,
        [log.id]: String(updated.enteredAmount ?? updated.quantity),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update quantity');
    } finally {
      delete savingAmount.current[log.id];
    }
  }

  // A food is deleted from its sheet's Delete (or VoiceOver's Delete action on its card): opening
  // it and tapping Delete are the two deliberate steps, so nothing more is asked. Its sheet closes
  // as it goes, and it leaves the page at once -- but it's only deleted once its Undo has gone
  // (UNDO_MS, longer with VoiceOver), or at once as the page is left or another day shown.
  const pendingRemoval = useRef<{
    id: string;
    remove: (logId: string) => Promise<void>;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const commitRemoval = useCallback(async () => {
    const pending = pendingRemoval.current;
    if (!pending) return;
    pendingRemoval.current = null;
    if (pending.timer) clearTimeout(pending.timer);
    try {
      await pending.remove(pending.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete food log');
    } finally {
      deleting.current.delete(pending.id);
      setRemoving((now) => (now?.id === pending.id ? null : now));
    }
  }, []);

  async function handleDelete(logId: string) {
    setError(null);
    // One waiting at a time: an earlier one goes now.
    await commitRemoval();
    // Going: an amount finished as its sheet closes isn't saved to it meanwhile.
    deleting.current.add(logId);
    const entry = {
      id: logId,
      remove: removeLog,
      timer: null as ReturnType<typeof setTimeout> | null,
    };
    pendingRemoval.current = entry;
    setRemoving({
      id: logId,
      name: dayLogs.find((log) => log.id === logId)?.foodNameSnapshot ?? 'Food',
    });
    entry.timer = setTimeout(() => void commitRemoval(), UNDO_MS);
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((screenReader) => {
        if (!screenReader || pendingRemoval.current !== entry) return;
        if (entry.timer) clearTimeout(entry.timer);
        entry.timer = setTimeout(() => void commitRemoval(), UNDO_MS_SCREEN_READER);
      })
      .catch(() => undefined);
  }

  /** Undo: the food comes back where it was, nothing deleted. */
  function undoRemoval() {
    const pending = pendingRemoval.current;
    if (!pending) return;
    pendingRemoval.current = null;
    if (pending.timer) clearTimeout(pending.timer);
    deleting.current.delete(pending.id);
    setRemoving(null);
    haptic('light');
  }

  // Leaving the page or showing another day: a food waiting out its Undo is deleted now.
  useEffect(() => {
    void commitRemoval();
  }, [day, commitRemoval]);
  useEffect(() => {
    const offBlur = navigation.addListener('blur', () => void commitRemoval());
    return () => {
      offBlur();
      void commitRemoval();
    };
  }, [navigation, commitRemoval]);

  // The food open, as it is now; none once it's gone (deleted, or another day shown).
  const openLog = openLogId ? (logs.find((log) => log.id === openLogId) ?? null) : null;
  // Done, a swipe down or a tap outside: what was typed is saved first, as the keyboard going
  // would -- a sheet closing mid-typing never loses it.
  function closeFood() {
    Keyboard.dismiss();
    if (openLog) void handleUpdateQuantity(openLog);
    setOpenLogId(null);
  }

  const header = <AppHeader testID="nutrition-today-header" title="Nutrition" menu />;

  const dayBar = (
    <View {...dayTurn.panHandlers}>
      <DayBar
        day={day}
        slide={dayTurn.slide}
        width={width}
        onChooseDay={() => navigation.navigate('NutritionHistory', { date: day })}
        onAdjust={(direction) => dayTurn.turnTo(direction)}
        accentColor={nutritionTheme.accent}
        compact
      />
    </View>
  );

  // Nutrition's first-time tutorial, once the day is in.
  const pageIn = !(goalsLoading || (isToday && logsLoading) || !showPage);
  useOfferTutorial('nutrition', pageIn);

  if (!pageIn) {
    return (
      <Screen header={header} contentContainerStyle={styles.content}>
        <SkeletonCards testID="nutrition-today-loading" heights={[44, 212, 104, 116, 88]} />
      </Screen>
    );
  }

  const macros: MacroFigure[] = [
    { key: 'protein', label: 'Protein', consumed: consumed.proteinG, goal: goals.proteinG },
    { key: 'carbs', label: 'Carbs', consumed: consumed.carbsG, goal: goals.carbsG },
    { key: 'fat', label: 'Fat', consumed: consumed.fatG, goal: goals.fatG },
  ];

  // Copy Yesterday (today, when yesterday has foods) and Log Food: tiles after the foods; Copy
  // Yesterday under the empty state too.
  const canCopyYesterday = isToday && yesterdayLogs.length > 0;
  const carouselShortcuts: FoodCarouselShortcut[] = [
    ...(canCopyYesterday
      ? [
          {
            key: 'copy',
            testID: 'nutrition-today-copy-yesterday',
            label: 'Copy\nYesterday',
            spoken: 'Copy Yesterday',
            icon: 'copy' as const,
            onPress: () => setCopyOpen(true),
          },
        ]
      : []),
    {
      key: 'log-food',
      testID: 'nutrition-today-foods-log',
      label: 'Log\nFood',
      spoken: 'Log Food from your Food Library',
      icon: 'plus',
      onPress: () => logVia('FoodLibrary'),
    },
  ];

  // The ways to log, as four tiles: what each is, at a glance.
  const logWays: {
    key: 'BarcodeScanner' | 'FoodSearch' | 'AiFoodSearch' | 'QuickFoodEntry';
    testID: string;
    label: string;
    spoken?: string;
    icon: ReactNode;
  }[] = [
    {
      key: 'BarcodeScanner',
      testID: 'scan-barcode-button',
      label: 'Scan\nBarcode',
      spoken: 'Scan Barcode',
      icon: <MaterialCommunityIcons name="barcode-scan" size={22} color={accent} />,
    },
    {
      key: 'FoodSearch',
      testID: 'search-food-button',
      label: 'Search\nFood',
      spoken: 'Search Food',
      icon: <Feather name="search" size={20} color={accent} />,
    },
    {
      key: 'AiFoodSearch',
      testID: 'ai-food-search-button',
      label: 'Describe\nFood (AI)',
      spoken: 'AI Food Search',
      icon: <Feather name="zap" size={20} color={accent} />,
    },
    {
      key: 'QuickFoodEntry',
      testID: 'quick-food-entry-button',
      label: 'Quick\nEntry',
      spoken: 'Quick Macro Entry',
      icon: <Feather name="edit-2" size={19} color={accent} />,
    },
  ];

  /** A part's heading: its title, and a link on its right. */
  const partHead = (
    title: string,
    link: { label: string; onPress: () => void; testID: string; spoken?: string },
  ) => (
    <View style={styles.partHead}>
      <Text accessibilityRole="header" style={styles.partTitle} numberOfLines={1}>
        {title}
      </Text>
      <TextButton
        testID={link.testID}
        label={link.label}
        onPress={link.onPress}
        accessibilityLabel={link.spoken}
      />
    </View>
  );

  // The day's calories: what's left of the target leads, as the page's one big figure; with no
  // target, what's been eaten. A figure never goes red, and over the target only says so.
  const calorieTarget = goals.calories;
  const left = remaining.calories;
  const eaten = wholeFigureText(consumed.calories);
  const heroFigure =
    calorieTarget !== null && left !== null ? (
      <HeroFigure
        testID="calories-remaining"
        value={wholeFigureText(Math.abs(left))}
        label={
          <Text style={styles.heroLabel}>
            {left >= 0 ? 'cal left' : 'cal over'} ·{' '}
            <Text testID="nutrition-today-calories-eaten" style={styles.heroLabelFigure}>
              {eaten}
            </Text>{' '}
            of {wholeFigureText(calorieTarget)}
          </Text>
        }
        accessibilityLabel={`${wholeFigureText(Math.abs(left))} calories ${
          left >= 0 ? 'left' : 'over'
        }. ${eaten} of ${wholeFigureText(calorieTarget)} eaten.`}
        beside={
          <TextButton
            testID="nutrition-today-edit-targets"
            label="Edit Targets"
            onPress={() => navigation.navigate('NutritionGoals')}
          />
        }
      />
    ) : (
      <HeroFigure
        testID="nutrition-today-calories-eaten"
        value={eaten}
        label="cal eaten · no calorie target"
        accessibilityLabel={`${eaten} calories eaten. No calorie target set.`}
        beside={
          <TextButton
            testID="nutrition-today-edit-targets"
            label="Set Targets"
            onPress={() => navigation.navigate('NutritionGoals')}
          />
        }
      />
    );

  // One page, top to bottom, with nothing to scroll on a phone of today's size (Harbir's design,
  // November 2026): the day's figures, the ways to log, the day's foods (which take whatever room
  // is left, a row of cards scrolled sideways), and the week in one row.
  const dayWidgets = (
    <>
      {displayError ? (
        <Text testID="nutrition-today-error" style={styles.errorText}>
          {displayError}
        </Text>
      ) : null}

      {logsLoading ? (
        <Animated.View style={[dayTurn.widgetStyle(0), styles.fill]}>
          <SkeletonCards testID="nutrition-day-loading" heights={[212, 104, 116]} />
        </Animated.View>
      ) : (
        <>
          <Animated.View style={dayTurn.widgetStyle(0)}>
            {dayFailed ? (
              <Card testID="nutrition-today-day-error">
                <ErrorState
                  title={isToday ? "Today's foods didn't load" : "This day's foods didn't load"}
                  message="Nothing is counted until they do. Check your connection and try again."
                  onRetry={() => void retryDayLogs()}
                  retrying={retryingLogs}
                  testID="nutrition-today-day-error-message"
                />
              </Card>
            ) : (
              <Card hero testID="nutrition-today-macros" style={styles.hero}>
                <TutorialTarget id="nutrition.calories">{heroFigure}</TutorialTarget>
                {calorieTarget !== null ? (
                  <AnimatedBar
                    testID="nutrition-today-calorie-bar"
                    height={8}
                    fraction={calorieTarget > 0 ? consumed.calories / calorieTarget : 0}
                    color={accent}
                    lit={calorieTarget > 0 && consumed.calories >= calorieTarget}
                    onLit={tick}
                    resetKey={day}
                  />
                ) : null}
                <View style={styles.macros}>
                  <MacroRows macros={macros} accentColor={accent} onLit={tick} resetKey={day} />
                </View>
                <MicronutrientsWidget
                  onPress={() => navigation.navigate('Micronutrients', { day })}
                />
              </Card>
            )}
          </Animated.View>

          <Animated.View style={dayTurn.widgetStyle(1)}>
            <TutorialTarget id="nutrition.log">
              <View testID="nutrition-today-actions">
                {partHead('Log Food', {
                  label: 'Food Library',
                  onPress: () => logVia('FoodLibrary'),
                  testID: 'log-food-button',
                  spoken: 'Log Food from your Food Library',
                })}
                <View style={styles.tiles}>
                  {logWays.map((way) => (
                    <Press
                      key={way.key}
                      testID={way.testID}
                      onPress={() => logVia(way.key)}
                      style={styles.tile}
                      accessibilityRole="button"
                      accessibilityLabel={way.spoken ?? way.label}
                    >
                      {way.icon}
                      <Text style={styles.tileLabel} numberOfLines={2}>
                        {way.label}
                      </Text>
                    </Press>
                  ))}
                </View>
              </View>
            </TutorialTarget>
          </Animated.View>

          {dayFailed ? null : (
            <Animated.View style={[dayTurn.widgetStyle(2), styles.foodsWrap]}>
              <TutorialTarget id="nutrition.foods" style={styles.foodsTarget}>
                <View testID="nutrition-today-foods" style={[styles.part, styles.foodsPart]}>
                  {partHead(isToday ? "Today's Foods" : 'Foods', {
                    label: 'View All',
                    onPress: () => navigation.navigate('DayFoods', { day }),
                    testID: 'nutrition-today-view-all',
                  })}
                  {logs.length === 0 ? (
                    <ScrollView
                      keyboardDismissMode="on-drag"
                      testID="nutrition-today-foods-empty"
                      style={styles.foodsList}
                      contentContainerStyle={styles.foodsEmptyContent}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      <View style={styles.foodsEmpty}>
                        <Text testID="food-log-empty" style={styles.emptyTitle}>
                          {isToday ? 'No foods logged today' : 'No foods logged this day'}
                        </Text>
                        <PrimaryButton
                          testID="food-log-empty-log"
                          label={isToday ? 'Log Your First Meal' : 'Log a Food'}
                          icon="plus"
                          size="md"
                          onPress={() => logVia('FoodLibrary')}
                          accentColor={accent}
                          onAccentColor={nutritionTheme.onAccent}
                        />
                      </View>
                      {canCopyYesterday ? (
                        <View style={styles.foodShortcuts}>
                          <TextButton
                            testID="nutrition-today-copy-yesterday"
                            label="Copy Yesterday"
                            onPress={() => setCopyOpen(true)}
                          />
                        </View>
                      ) : null}
                    </ScrollView>
                  ) : (
                    <FoodCarousel
                      key={day}
                      logs={logs}
                      accentColor={accent}
                      onOpen={(log) => setOpenLogId(log.id)}
                      onDelete={(log) => void handleDelete(log.id)}
                      shortcuts={carouselShortcuts}
                      bleed={spacing.lg}
                      swipeZone={dayTurn.rowSwipeZone}
                      reduceMotion={reduceMotion}
                      focused={focused}
                    />
                  )}
                </View>
              </TutorialTarget>
            </Animated.View>
          )}

          <Animated.View style={dayTurn.widgetStyle(3)}>
            <TutorialTarget id="nutrition.week">
              <WeeklyCalorieBudget
                layout="summary"
                onOpenDetails={() => setWeekOpen(true)}
                title={week.title}
                today={isToday}
                consumed={week.earlier === null ? null : week.earlier + consumed.calories}
                dailyTarget={goals.calories}
                daysLeft={week.daysLeft}
                goal={calorieGoal}
                failed={weekFailed || dayFailed}
                rangeText={week.rangeText}
                logging={week.logging}
                accentColor={accent}
                onSetTarget={() => navigation.navigate('NutritionGoals')}
              />
            </TutorialTarget>
          </Animated.View>
        </>
      )}
    </>
  );

  return (
    <Screen
      contentContainerStyle={styles.content}
      header={header}
      rollout={false}
      scrollEnabled={!dayTurn.swiping}
      overlay={
        <UndoToast
          testID="nutrition-today-undo"
          visible={removing !== null}
          message={removing ? `${removing.name} deleted` : ''}
          onUndo={undoRemoval}
        />
      }
    >
      <RiseIn>
        <TutorialTarget id="nutrition.day">{dayBar}</TutorialTarget>
      </RiseIn>
      <Animated.View
        testID="nutrition-day-content"
        style={[styles.dayContent, dayTurn.contentStyle]}
        {...dayTurn.panHandlers}
      >
        {moved ? dayWidgets : <RiseInStack>{dayWidgets}</RiseInStack>}
      </Animated.View>
      {/* The sheets stand outside the widgets: hidden, each is nothing, but among them it would be
          a box of its own (the widgets' rise-in wraps every one) and take a gap. Out of the
          page's flow altogether, they never move it, shown or not. */}
      <View style={styles.sheets} pointerEvents="box-none">
        <BottomSheet
          visible={weekOpen}
          onClose={() => setWeekOpen(false)}
          swipeToDismiss
          testID="nutrition-week-sheet"
        >
          <WeeklyCalorieBudget
            layout="details"
            title={week.title}
            today={isToday}
            consumed={week.earlier === null ? null : week.earlier + consumed.calories}
            dailyTarget={goals.calories}
            daysLeft={week.daysLeft}
            goal={calorieGoal}
            failed={weekFailed || dayFailed}
            rangeText={week.rangeText}
            logging={week.logging}
            accentColor={accent}
            onSetTarget={() => navigation.navigate('NutritionGoals')}
          />
        </BottomSheet>

        <LoggedFoodSheet
          log={openLog}
          isToday={isToday}
          amount={openLog ? (quantityInputs[openLog.id] ?? '') : ''}
          onChangeAmount={(text) => {
            if (openLog) setQuantityInputs((prev) => ({ ...prev, [openLog.id]: text }));
          }}
          onSaveAmount={() => {
            if (openLog) void handleUpdateQuantity(openLog);
          }}
          onDelete={() => {
            if (!openLog) return;
            setOpenLogId(null);
            void handleDelete(openLog.id);
          }}
          onClose={closeFood}
          accentColor={accent}
          onAccentColor={nutritionTheme.onAccent}
        />
        <CopyYesterdaySheet
          visible={copyOpen}
          onClose={() => setCopyOpen(false)}
          logs={yesterdayLogs}
          accentColor={accent}
          onAccentColor={nutritionTheme.onAccent}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The page fills the screen: the day's widgets take it, the foods the rest of it. The shared
  // Screen has no gutter of its own, so the page keeps 16pt from each side.
  content: {
    flexGrow: 1,
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  // Each at its own size first, then filling what's left -- so on a smaller phone the page
  // scrolls rather than squeezing anything.
  dayContent: {
    flexGrow: 1,
    gap: spacing.sm,
  },
  fill: {
    flexGrow: 1,
  },
  // The page's sheets: no room of their own in it.
  sheets: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },

  // The day's figures: calories left, its bar, the three macros, and the vitamins and minerals at
  // its foot, reaching its edges.
  hero: {
    gap: spacing.md,
    paddingBottom: 0,
  },
  heroLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  heroLabelFigure: inlineFigure,
  macros: {
    marginBottom: spacing.xs,
  },

  // A part of the page under the hero: on a hairline, its title and a link on the right.
  part: {
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  partHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: minTouchTarget,
  },
  partTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flexShrink: 1,
  },

  // The four ways to log, side by side: outlined, never filled.
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  tileLabel: {
    ...typeScale.footnote,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    textAlign: 'center',
  },

  // The day's foods: whatever room is left, never less than a row of cards.
  foodsWrap: {
    flexGrow: 1,
    minHeight: 120,
  },
  // The foods' tutorial target takes the room the foods do.
  foodsTarget: {
    flexGrow: 1,
  },
  foodsPart: {
    flexGrow: 1,
    paddingBottom: spacing.xs,
  },
  foodsList: {
    flex: 1,
  },
  foodsEmptyContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  foodsEmpty: {
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyTitle: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  // Copy Yesterday, under the empty day.
  foodShortcuts: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
});
