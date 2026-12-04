import { useCallback, useEffect, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { withAlpha } from '../theme/accentColor';
import { fetchWorkoutSplits, type WorkoutSplitSummary } from '../workouts/workoutSplitQueries';
import { workoutSplitStyles as styles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'WorkoutSplits'>;

/** "3 days", or nothing where its days weren't read. */
function daysLabel(split: WorkoutSplitSummary): string | undefined {
  if (split.dayCount === undefined) return undefined;
  return `${split.dayCount} ${split.dayCount === 1 ? 'day' : 'days'}`;
}

// Workout Splits, simplified (Harbir's call, 2026-12-04 -- the page was too complicated): one
// page, no tabs. Find Your Split first -- a few questions, then the split to use (FindSplitScreen)
// -- then their splits as plain rows, the active one first and marked, each opening its own page
// (where it's edited, made active, duplicated or deleted), Create Split, and Browse All Splits:
// the programs and every ready-made split on a page of their own (BrowseSplitsScreen).
export function WorkoutSplitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, activeWorkoutSplitId, themeLoading } = useProgressTheme();

  const [splits, setSplits] = useState<WorkoutSplitSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the very first load replaces the page with a spinner; coming back to it refreshes the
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

  // The active split first, the rest in the order they came.
  const activeSplit = splits.find((split) => split.id === activeWorkoutSplitId) ?? null;
  const ordered = activeSplit
    ? [activeSplit, ...splits.filter((split) => split.id !== activeSplit.id)]
    : splits;

  return (
    <Screen
      scrollTestID="workout-splits-scroll"
      contentContainerStyle={styles.listContent}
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

      <AppCard hero testID="workout-splits-find">
        <View style={local.find}>
          <Text accessibilityRole="header" style={local.findTitle}>
            Find Your Split
          </Text>
          <Text style={local.findLine}>
            Answer 4 quick questions and Progresso recommends a split for you.
          </Text>
          <PrimaryButton
            testID="workout-splits-find-start"
            label="Find My Split"
            icon="compass"
            onPress={() => navigation.navigate('FindSplit')}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        </View>
      </AppCard>

      <Part
        title="My Splits"
        titleTestID="workout-splits-heading-mine"
        testID="workout-splits-mine"
      >
        {ordered.length === 0 ? (
          <Text testID="workout-splits-empty" style={local.empty}>
            No splits yet. Find one above, or create your own.
          </Text>
        ) : (
          ordered.map((split, index) => {
            const active = split.id === activeSplit?.id;
            return (
              <ListRow
                key={split.id}
                testID={`workout-splits-split-${split.id}`}
                titleTestID={`workout-splits-split-${split.id}-name`}
                divider={index > 0}
                title={split.name}
                subtitle={daysLabel(split)}
                chevron
                trailing={
                  active ? (
                    <View style={local.trailing}>
                      <View
                        testID={`workout-splits-split-${split.id}-active`}
                        style={[
                          local.activePill,
                          { backgroundColor: withAlpha(theme.accent, 0.16) },
                        ]}
                      >
                        <Text style={[local.activeText, { color: theme.accent }]}>Active</Text>
                      </View>
                      <Feather name="chevron-right" size={18} color={colors.textMuted} />
                    </View>
                  ) : undefined
                }
                accessibilityLabel={`${split.name}${daysLabel(split) ? `, ${daysLabel(split)}` : ''}${active ? ', your active split' : ''}`}
                onPress={() => navigation.navigate('WorkoutSplitView', { splitId: split.id })}
              />
            );
          })
        )}
        <ListRow
          testID="workout-splits-create"
          leading={<Feather name="plus" size={20} color={theme.accent} />}
          title="Create Split"
          chevron={false}
          divider={ordered.length > 0}
          onPress={() => navigation.navigate('WorkoutSplitForm', {})}
        />
      </Part>

      <Part testID="workout-splits-browse">
        <ListRow
          testID="workout-splits-browse-all"
          title="Browse All Splits"
          subtitle="Programs and ready-made splits"
          chevron
          onPress={() => navigation.navigate('BrowseSplits')}
        />
      </Part>
    </Screen>
  );
}

const local = StyleSheet.create({
  find: {
    gap: spacing.sm,
  },
  findTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  findLine: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    paddingVertical: spacing.sm,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  activeText: {
    ...typeScale.caption,
  },
});
