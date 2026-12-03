import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { SecondaryButton } from '../design/Button';
import { CalendarLegend } from '../design/CalendarLegend';
import { Card } from '../design/Card';
import { isoToLocalDateKey, toLocalDateKey } from '../design/calendarGrid';
import { useCalendarMonth } from '../design/useCalendarMonth';
import { EmptyState } from '../design/EmptyState';
import { MonthCalendar } from '../design/MonthCalendar';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { StatStrip } from '../design/StatStrip';
import { colors } from '../design/theme';
import { dayFromKey } from '../lib/dayKey';
import type { RootStackScreenProps } from '../navigation/types';
import { FoodImage } from '../nutrition/FoodImage';
import { fetchFoodLogsForMonth, type FoodLogRow } from '../nutrition/foodLogQueries';
import { computeNutritionMonthSummary } from '../nutrition/nutritionMonthSummary';
import { useProgressTheme } from '../progress/useProgressTheme';
import { nutritionHistoryStyles as styles } from './nutritionHistoryStyles';
import { SkeletonRows } from '../design/Skeleton';
import { wholeFigure } from '../nutrition/wholeFigures';

type Props = RootStackScreenProps<'NutritionHistory'>;

// The Nutrition menu's history screen: a month calendar (a dot on every day
// with at least one food log, the same MonthCalendar Workout History's own
// calendar uses -- see design/MonthCalendar.tsx) and, once a day is
// selected, that day's logged foods -- a glance; Open Full Day shows the day on
// the Nutrition screen itself, with its totals against the targets, and its
// foods to edit, delete or add to. This screen only reads.
export function NutritionHistoryScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { nutritionTheme } = useProgressTheme();

  const now = new Date();
  // Opened on a day from Progress: that day's month, with the day chosen.
  const openedOn = route.params?.date ?? null;
  const calendar = useCalendarMonth(
    {
      year: openedOn ? Number(openedOn.slice(0, 4)) : now.getFullYear(),
      month: openedOn ? Number(openedOn.slice(5, 7)) : now.getMonth() + 1,
      selectedDateKey: openedOn,
    },
    (year, month) => loadMonth(year, month),
  );
  const { year, month, selectedDateKey } = calendar;
  const todayKey = toLocalDateKey(now);

  const [monthLogs, setMonthLogs] = useState<FoodLogRow[]>([]);
  const [monthLoading, setMonthLoading] = useState(true);
  const [monthError, setMonthError] = useState<string | null>(null);

  // silent skips the setMonthLoading(true) that would otherwise blank the
  // calendar back to a spinner -- used only for the focus-listener's
  // background refresh below, once this screen has already loaded once.
  // Switching months always passes the default (loud), same as
  // WorkoutHistoryScreen's own loadMonth.
  const loadMonth = useCallback(
    async (targetYear: number, targetMonth: number, options: { silent?: boolean } = {}) => {
      if (!userId) return;
      if (!options.silent) setMonthLoading(true);
      setMonthError(null);
      try {
        setMonthLogs(await fetchFoodLogsForMonth(userId, targetYear, targetMonth));
      } catch (err) {
        setMonthError(err instanceof Error ? err.message : 'Failed to load nutrition history');
      } finally {
        setMonthLoading(false);
      }
    },
    [userId],
  );

  const hasLoadedOnce = useRef(false);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadMonth(year, month, { silent: hasLoadedOnce.current });
      hasLoadedOnce.current = true;
    });
    return unsubscribe;
  }, [navigation, loadMonth, year, month]);

  const markedDateKeys = new Set(monthLogs.map((log) => isoToLocalDateKey(log.loggedAt)));
  const monthSummary = computeNutritionMonthSummary(monthLogs);
  const selectedDayLogs = selectedDateKey
    ? monthLogs.filter((log) => isoToLocalDateKey(log.loggedAt) === selectedDateKey)
    : [];

  return (
    <Screen
      contentContainerStyle={styles.content}
      header={
        <AppHeader
          testID="nutrition-history-header"
          title="Nutrition History"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <Card testID="nutrition-history-calendar-card">
        <MonthCalendar
          testID="nutrition-history-calendar"
          year={year}
          month={month}
          markedDateKeys={markedDateKeys}
          markedDescription="food logged"
          // A day with food logged is a light in chalk, as Workout History's days trained; the
          // month follows the finger (Meet Day).
          markStyle="light"
          swipeable
          selectedDateKey={selectedDateKey}
          todayKey={todayKey}
          accentColor={nutritionTheme.accent}
          onAccentColor={nutritionTheme.onAccent}
          onSelectDate={calendar.selectDate}
          onPrevMonth={calendar.prevMonth}
          onNextMonth={calendar.nextMonth}
        />

        <CalendarLegend
          items={[
            { color: colors.chalk, label: 'Food logged' },
            { color: nutritionTheme.accent, label: 'Today' },
          ]}
        />

        {monthError ? (
          <Text testID="nutrition-history-month-error" style={styles.errorText}>
            {monthError}
          </Text>
        ) : monthLoading ? (
          <SkeletonRows testID="nutrition-history-month-loading" count={1} />
        ) : (
          <View testID="nutrition-history-month-summary" style={styles.summaryRow}>
            <StatStrip
              figures={[
                {
                  value: String(monthSummary.daysLogged),
                  label: 'Days Logged',
                  valueTestID: 'nutrition-history-days-logged',
                },
                {
                  value: String(wholeFigure(monthSummary.totalCalories)),
                  label: 'Total Calories',
                  valueTestID: 'nutrition-history-total-calories',
                },
                {
                  value: String(monthSummary.avgCaloriesPerLoggedDay),
                  label: 'Avg Cal/Day',
                  valueTestID: 'nutrition-history-avg-calories',
                },
              ]}
            />
          </View>
        )}
      </Card>

      {selectedDateKey ? (
        <Part
          testID="nutrition-history-selected-day"
          title={dayFromKey(selectedDateKey).toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        >
          {selectedDayLogs.length > 0 ? (
            selectedDayLogs.map((log, index) => (
              <View
                key={log.id}
                testID={`nutrition-history-log-row-${log.id}`}
                style={[styles.logRow, index > 0 && styles.logRowDivider]}
              >
                <FoodImage
                  testID={`nutrition-history-log-image-${log.id}`}
                  uri={log.imageUrl}
                  name={log.foodNameSnapshot}
                  size={44}
                  zoomable
                />
                <View style={styles.logInfo}>
                  <Text style={styles.logName}>{log.foodNameSnapshot}</Text>
                  <Text style={styles.logMeta}>
                    {wholeFigure(log.calories)} cal · {wholeFigure(log.proteinG)}g protein ·{' '}
                    {wholeFigure(log.carbsG)}g carbs · {wholeFigure(log.fatG)}g fat
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <EmptyState testID="nutrition-history-day-empty" title="No food logged on this day" />
          )}
          <View style={styles.openDay}>
            <SecondaryButton
              testID="nutrition-history-open-day"
              label="Open Full Day"
              icon="maximize-2"
              size="md"
              onPress={() => navigation.navigate('Nutrition', { day: selectedDateKey })}
            />
          </View>
        </Part>
      ) : null}
    </Screen>
  );
}
