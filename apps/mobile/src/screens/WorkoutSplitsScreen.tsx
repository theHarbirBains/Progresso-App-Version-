import { useCallback, useEffect, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SplitDayChips } from '../workouts/SplitDayChips';
import { fetchWorkoutSplits, type WorkoutSplitSummary } from '../workouts/workoutSplitQueries';
import { workoutSplitStyles as styles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'WorkoutSplits'>;

/** "3 days", or nothing where its days weren't read. */
function daysLabel(split: WorkoutSplitSummary): string | undefined {
  if (split.dayCount === undefined) return undefined;
  return `${split.dayCount} ${split.dayCount === 1 ? 'day' : 'days'}`;
}

/** A split's row line: its days by name ("Push · Pull · Legs"), else how many, else nothing. */
function daysLine(split: WorkoutSplitSummary): string | undefined {
  if (split.dayNames && split.dayNames.length > 0) return split.dayNames.join(' · ');
  if (split.dayCount === 0) return 'No days yet';
  return daysLabel(split);
}

// Workout Splits (Harbir's calls, 2026-12-04 -- simpler, then a better first page): one page, no
// tabs. The active split leads, its days in order, opening its own page; then the two ways to a
// new split -- Find My Split (a few questions, then the split to use) and Browse Splits (every
// complete program, by days a week); then their other splits as plain rows, each opening its own
// page (where it's edited, made active, duplicated or deleted), and Create Split.
export function WorkoutSplitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, activeWorkoutSplitId, themeLoading } = useProgressTheme();

  const [splits, setSplits] = useState<WorkoutSplitSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the very first load replaces the page with placeholders; coming back to it refreshes the
  // list in place.
  const hasLoadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (!userId) return;
    if (!hasLoadedOnce.current) setLoading(true);
    setError(null);
    try {
      setSplits(await fetchWorkoutSplits(userId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workout splits');
    } finally {
      setLoading(false);
      hasLoadedOnce.current = true;
    }
  }, [userId]);

  // Loads each time the page comes into view -- including the first, so no separate mount load:
  // a split made, changed or deleted one page away is in the list on the way back.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  if (loading || themeLoading) {
    return <LoadingState testID="workout-splits-loading" />;
  }

  const activeSplit = splits.find((split) => split.id === activeWorkoutSplitId) ?? null;
  const activeDayNames = activeSplit?.dayNames ?? [];
  // How many days, only where their names aren't there to show it.
  const activeDayCount =
    activeSplit && activeDayNames.length === 0 ? daysLabel(activeSplit) : undefined;
  const others = splits.filter((split) => split.id !== activeSplit?.id);
  const open = (split: WorkoutSplitSummary) =>
    navigation.navigate('WorkoutSplitView', { splitId: split.id });

  return (
    <Screen
      scrollTestID="workout-splits-scroll"
      contentContainerStyle={[styles.listContent, local.content]}
      header={
        <AppHeader
          testID="workout-splits-header"
          title="Workout Splits"
          onBack={() => navigation.goBack()}
        />
      }
    >
      {error ? (
        <Text testID="workout-splits-error" style={styles.errorText}>
          {error}
        </Text>
      ) : null}

      {activeSplit ? (
        <AppCard
          hero
          testID="workout-splits-active"
          onPress={() => open(activeSplit)}
          accessibilityLabel={[
            `${activeSplit.name}, your active split`,
            activeDayNames.length > 0 ? `Days: ${activeDayNames.join(', ')}` : activeDayCount,
          ]
            .filter(Boolean)
            .join('. ')}
        >
          <View style={local.activeBody}>
            <View style={local.activeHead}>
              <View style={local.activeWords}>
                <Text
                  testID="workout-splits-active-name"
                  style={local.activeName}
                  numberOfLines={2}
                >
                  {activeSplit.name}
                </Text>
                <Text style={[local.activeLine, { color: theme.accent }]}>
                  {activeDayCount ? `Your active split · ${activeDayCount}` : 'Your active split'}
                </Text>
              </View>
              <Feather
                name="chevron-right"
                size={20}
                color={colors.textMuted}
                style={local.chevron}
              />
            </View>
            <SplitDayChips testID="workout-splits-active-days" names={activeDayNames} />
          </View>
        </AppCard>
      ) : null}

      <Part
        title="Find a New Split"
        first={!activeSplit}
        titleTestID="workout-splits-heading-new"
        testID="workout-splits-new"
      >
        <View>
          <ListRow
            testID="workout-splits-find-start"
            icon="compass"
            title="Find My Split"
            subtitle="Answer 4 quick questions for the split that suits you."
            onPress={() => navigation.navigate('FindSplit')}
          />
          <ListRow
            testID="workout-splits-browse-all"
            icon="grid"
            title="Browse Splits"
            subtitle="Complete programs, by days a week."
            divider
            onPress={() => navigation.navigate('BrowseSplits')}
          />
        </View>
      </Part>

      <Part
        title={activeSplit ? 'Other Splits' : 'My Splits'}
        titleTestID="workout-splits-heading-mine"
        testID="workout-splits-mine"
      >
        <View>
          {/* None yet -- never said when they couldn't be read (the error says that). */}
          {splits.length === 0 && !error ? (
            <Text testID="workout-splits-empty" style={local.empty}>
              No splits yet. Find or browse one above, or create your own.
            </Text>
          ) : null}
          {others.map((split, index) => (
            <ListRow
              key={split.id}
              testID={`workout-splits-split-${split.id}`}
              titleTestID={`workout-splits-split-${split.id}-name`}
              divider={index > 0}
              title={split.name}
              subtitle={daysLine(split)}
              chevron
              accessibilityLabel={`${split.name}${daysLine(split) ? `, ${daysLine(split)}` : ''}`}
              onPress={() => open(split)}
            />
          ))}
          <ListRow
            testID="workout-splits-create"
            leading={<Feather name="plus" size={20} color={theme.accent} />}
            title="Create Split"
            chevron={false}
            divider={others.length > 0}
            onPress={() => navigation.navigate('WorkoutSplitForm', {})}
          />
        </View>
      </Part>
    </Screen>
  );
}

const local = StyleSheet.create({
  // The parts of the page apart from each other, as Meet Day's pages are.
  content: {
    gap: spacing.xl,
  },
  activeBody: {
    gap: spacing.md,
  },
  activeHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  activeWords: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  activeName: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  activeLine: {
    ...typeScale.footnote,
  },
  // Centred on the name's first line (title2's 26pt line).
  chevron: {
    marginTop: 3,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    paddingBottom: spacing.sm,
  },
});
