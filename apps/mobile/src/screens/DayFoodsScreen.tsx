import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { logAmountText } from '../nutrition/FoodCarousel';
import { FoodImage } from '../nutrition/FoodImage';
import { useFoodLog } from '../nutrition/FoodLogProvider';
import { dayLabel, isTodayKey } from '../nutrition/logDay';
import { sumDailyTotals } from '../nutrition/nutritionCalculations';
import { useDayLogs } from '../nutrition/useDayLogs';
import { wholeFigure, wholeFigureText } from '../nutrition/wholeFigures';

type Props = RootStackScreenProps<'DayFoods'>;

/**
 * Every food eaten on one day, as a list (Harbir's call, 2026-12-04 -- the Nutrition screen's View
 * All): the day's totals, then each food in the order logged -- its picture, its name, the amount
 * and its calories, and its protein, carbs and fat -- each figure as it was snapshotted when
 * logged. Today's come from the shared food log, another day's are read for it (useDayLogs), as
 * the Nutrition screen reads them; it only reads -- a food is changed or deleted from its card
 * there.
 */
export function DayFoodsScreen({ navigation, route }: Props) {
  const { day } = route.params;
  const { user } = useAuth();
  const isToday = isTodayKey(day);
  const todayLog = useFoodLog();
  const pastLog = useDayLogs(user?.id, isToday ? null : day, navigation);

  const logs = isToday ? todayLog.logs : pastLog.day === day ? pastLog.logs : [];
  const loading = isToday ? todayLog.loading : pastLog.day !== day || pastLog.loading;
  const error = isToday ? todayLog.error : pastLog.error;
  const retry = () => void (isToday ? todayLog.refetch() : pastLog.refetch());
  const totals = sumDailyTotals(logs);

  const header = (
    <AppHeader
      title={isToday ? 'Today’s Foods' : dayLabel(day)}
      onBack={() => navigation.goBack()}
    />
  );

  let body;
  if (error && logs.length === 0) {
    body = (
      <View style={styles.gutter}>
        <ErrorState testID="day-foods-error" message={error} onRetry={retry} />
      </View>
    );
  } else if (loading && logs.length === 0) {
    body = (
      <View style={styles.gutter}>
        <SkeletonRows testID="day-foods-loading" count={5} />
      </View>
    );
  } else if (logs.length === 0) {
    body = (
      <View style={styles.gutter}>
        <EmptyState
          testID="day-foods-empty"
          title={isToday ? 'No foods logged today' : 'No foods logged this day'}
        />
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.gutter}>
          <Text testID="day-foods-count" style={styles.count}>
            <Text style={styles.countFigure}>{logs.length}</Text>{' '}
            {logs.length === 1 ? 'food' : 'foods'}
          </Text>
          <StatStrip
            testID="day-foods-totals"
            figures={[
              { value: wholeFigureText(totals.calories), label: 'Calories' },
              { value: `${wholeFigure(totals.proteinG)}g`, label: 'Protein' },
              { value: `${wholeFigure(totals.carbsG)}g`, label: 'Carbs' },
              { value: `${wholeFigure(totals.fatG)}g`, label: 'Fat' },
            ]}
          />
        </View>
        <View testID="day-foods-list" style={styles.list}>
          {logs.map((log) => {
            const amount = logAmountText(log);
            const calories = wholeFigureText(log.calories);
            return (
              <View
                key={log.id}
                testID={`day-foods-row-${log.id}`}
                style={styles.row}
                accessible
                accessibilityLabel={`${log.foodNameSnapshot}, ${amount}: ${calories} calories, ${wholeFigure(
                  log.proteinG,
                )} grams protein, ${wholeFigure(log.carbsG)} grams carbs, ${wholeFigure(log.fatG)} grams fat`}
              >
                <FoodImage uri={log.imageUrl} name={log.foodNameSnapshot} size={44} />
                <View style={styles.info}>
                  <Text style={styles.name} numberOfLines={2}>
                    {log.foodNameSnapshot}
                  </Text>
                  <Text style={styles.amount} numberOfLines={1}>
                    {amount}
                  </Text>
                  <Text style={styles.macros} numberOfLines={1}>
                    <Text style={styles.macroLetter}>P</Text> {wholeFigure(log.proteinG)}
                    {'  '}
                    <Text style={styles.macroLetter}>C</Text> {wholeFigure(log.carbsG)}
                    {'  '}
                    <Text style={styles.macroLetter}>F</Text> {wholeFigure(log.fatG)}
                  </Text>
                </View>
                <Text style={styles.calories}>
                  {calories}
                  <Text style={styles.calorieUnit}> cal</Text>
                </Text>
              </View>
            );
          })}
        </View>
      </>
    );
  }

  return (
    <Screen testID="day-foods" header={header} contentContainerStyle={styles.content}>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  // The app's 16pt gutter, for all but the rows, which reach the screen's edges.
  gutter: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  count: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  countFigure: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  list: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineStrong,
  },
  // A food: a row on a hairline reaching the screen's edges, its content in the gutter.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  amount: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  macros: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  macroLetter: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  calories: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  calorieUnit: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
});
