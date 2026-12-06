import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { RankEmblem } from '../achievements/RankEmblem';
import { rankForPoints } from '../achievements/ranks';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { Avatar, nameInitial } from '../design/Avatar';
import { RankFramed } from '../social/RankFrame';
import { BottomSheet } from '../design/BottomSheet';
import { SecondaryButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { FilterChips } from '../design/FilterChips';
import { Screen } from '../design/Screen';
import { SegmentedControl } from '../design/SegmentedControl';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { haptic } from '../design/haptics';
import {
  getLeaderboard,
  type Leaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardPeriod,
} from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import {
  LEADERBOARD_BOARDS,
  LEADERBOARD_MUSCLES,
  leaderboardValue,
  muscleLabel,
} from '../social/leaderboardBoards';
import { personLabel } from '../social/PeopleList';
import { withAlpha } from '../theme/accentColor';
import { Press } from '../design/Press';

type Props = RootStackScreenProps<'Leaderboard'>;

/**
 * The friends leaderboard (Harbir's call, 2026-12-03): you and the people you follow, ranked. One
 * row of chips picks the board -- Rank (lifetime AP, with each rank's emblem), Weight, Sets,
 * Workouts, or a Muscle, chosen from a short list -- and, for the workout boards, a two-way switch
 * picks This Month or All Time. Kept simple on purpose (his ask): a place, a face, a name, a
 * figure. You're lit in the accent; a row opens that person's profile. Read each time it opens and
 * each time the board changes -- other people's training changes it, so nothing is kept.
 */
export function LeaderboardScreen({ navigation }: Props) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { theme, weightUnit } = useProgressTheme();
  const [metric, setMetric] = useState<LeaderboardMetric>('ap');
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [musclesOpen, setMusclesOpen] = useState(false);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the latest read lands: switching boards quickly never shows one board under another.
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!accessToken) return;
    if (metric === 'muscle' && !muscle) return;
    const read = ++latest.current;
    setError(null);
    try {
      const next = await getLeaderboard(accessToken, { metric, period, muscle });
      if (read === latest.current) setBoard(next);
    } catch (err) {
      if (read === latest.current) {
        setError(err instanceof Error ? err.message : 'Could not load the leaderboard');
      }
    }
  }, [accessToken, metric, period, muscle]);

  // A board changed: read it, with its placeholders meanwhile.
  useEffect(() => {
    setBoard(null);
    void load();
  }, [load]);
  // Back from a profile: read again (the first focus is the opening read above).
  const focusedBefore = useRef(false);
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (focusedBefore.current) void load();
        focusedBefore.current = true;
      }),
    [navigation, load],
  );

  function chooseBoard(next: LeaderboardMetric) {
    if (next === 'muscle') {
      setMusclesOpen(true);
      return;
    }
    if (next !== metric) haptic('selection');
    setMetric(next);
  }

  function chooseMuscle(next: string) {
    setMusclesOpen(false);
    if (next !== muscle || metric !== 'muscle') haptic('selection');
    setMuscle(next);
    setMetric('muscle');
  }

  const shown = board && board.metric === metric ? board : null;

  return (
    <Screen
      testID="leaderboard-screen"
      scrollTestID="leaderboard-scroll"
      contentContainerStyle={styles.content}
      header={
        <AppHeader
          testID="leaderboard-header"
          title="Leaderboard"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <View style={styles.controls}>
        <FilterChips<LeaderboardMetric>
          testID="leaderboard-boards"
          options={LEADERBOARD_BOARDS.map((option) => ({
            value: option.metric,
            label: option.metric === 'muscle' && muscle ? `${muscleLabel(muscle)} ▾` : option.label,
          }))}
          value={metric}
          onChange={chooseBoard}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
        />
        {/* Rank is lifetime: only the workout boards have a window. */}
        {metric === 'ap' ? null : (
          <SegmentedControl<LeaderboardPeriod>
            testID="leaderboard-period"
            options={[
              { value: 'month', label: 'This Month' },
              { value: 'all', label: 'All Time' },
            ]}
            value={period}
            onChange={setPeriod}
            stretch
            sliding
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        )}
      </View>

      {error && !shown ? (
        <ErrorState testID="leaderboard-error" message={error} onRetry={() => void load()} />
      ) : !shown ? (
        <SkeletonRows testID="leaderboard-loading" count={5} />
      ) : (
        <View testID="leaderboard-list">
          {shown.entries.map((entry, index) => (
            <LeaderboardRow
              key={entry.user.id}
              entry={entry}
              metric={shown.metric}
              weightUnit={weightUnit}
              accent={theme.accent}
              first={index === 0}
              onOpen={() => navigation.navigate('PersonProfile', { userId: entry.user.id })}
            />
          ))}
          {/* Just you: who to compare with is a follow away. */}
          {shown.entries.length <= 1 ? (
            <View testID="leaderboard-alone" style={styles.alone}>
              <Text style={styles.aloneText}>
                Follow people to see how you compare. Everyone you follow is on your board.
              </Text>
              <SecondaryButton
                testID="leaderboard-find-people"
                label="Find People"
                icon="user-plus"
                onPress={() => navigation.navigate('FindPeople')}
              />
            </View>
          ) : null}
        </View>
      )}

      <BottomSheet
        visible={musclesOpen}
        onClose={() => setMusclesOpen(false)}
        testID="leaderboard-muscles"
      >
        <Text style={styles.sheetTitle}>Rank by Muscle</Text>
        <ScrollView keyboardDismissMode="on-drag">
          {LEADERBOARD_MUSCLES.map((group, index) => (
            <Press
              lit
              key={group}
              testID={`leaderboard-muscle-${group}`}
              style={[styles.muscleRow, index > 0 && styles.divider]}
              onPress={() => chooseMuscle(group)}
              accessibilityRole="button"
              accessibilityState={{ selected: metric === 'muscle' && muscle === group }}
            >
              <Text style={styles.muscleName}>{muscleLabel(group)}</Text>
              {metric === 'muscle' && muscle === group ? (
                <Feather name="check" size={18} color={theme.accent} />
              ) : null}
            </Press>
          ))}
        </ScrollView>
      </BottomSheet>
    </Screen>
  );
}

/** One person's place: the place in mono, their face and name, and the board's figure. */
function LeaderboardRow({
  entry,
  metric,
  weightUnit,
  accent,
  first,
  onOpen,
}: {
  entry: LeaderboardEntry;
  metric: LeaderboardMetric;
  weightUnit: 'kg' | 'lb';
  accent: string;
  first: boolean;
  onOpen: () => void;
}) {
  const name = personLabel(entry.user).title;
  const figure = leaderboardValue(metric, entry.value, weightUnit);
  const rank = metric === 'ap' ? rankForPoints(entry.value) : null;
  return (
    <Press
      testID={`leaderboard-row-${entry.user.id}`}
      style={[
        styles.row,
        !first && styles.divider,
        entry.isYou && { backgroundColor: withAlpha(accent, 0.1) },
      ]}
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${entry.place}. ${entry.isYou ? 'You' : name}, ${figure}${
        rank ? `, ${rank.label}` : ''
      }`}
    >
      <Text style={[styles.place, entry.place <= 3 && { color: accent }]}>{entry.place}</Text>
      <RankFramed peak={entry.user.rankPeak} size={36}>
        <Avatar
          uri={entry.user.avatarUrl}
          initial={nameInitial(name)}
          size={36}
          iconSize={16}
          iconColor={colors.textSecondary}
          circle
        />
      </RankFramed>
      <View style={styles.who}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
          {entry.isYou ? <Text style={[styles.you, { color: accent }]}> · You</Text> : null}
        </Text>
        {rank ? (
          <Text style={[styles.rankLabel, { color: rank.tier.palette.primary }]} numberOfLines={1}>
            {rank.label}
          </Text>
        ) : null}
      </View>
      {rank ? (
        <RankEmblem tierIndex={rank.tierIndex} divisionIndex={rank.divisionIndex} size={28} />
      ) : null}
      <Text style={styles.figure} numberOfLines={1}>
        {figure}
      </Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  controls: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  place: {
    ...typeScale.figureS,
    color: colors.textSecondary,
    minWidth: 24,
    textAlign: 'center',
  },
  who: {
    flex: 1,
  },
  name: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  you: {
    ...typeScale.footnote,
  },
  rankLabel: {
    ...typeScale.footnote,
  },
  figure: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  alone: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  aloneText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  muscleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    borderRadius: radii.sm,
  },
  muscleName: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
});
