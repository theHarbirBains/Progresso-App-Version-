import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Part } from '../design/Part';
import { Press } from '../design/Press';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProfile } from '../profile/ProfileProvider';
import { WORKOUT_PROGRAMS } from '../programs/programCatalog';
import { openingDays, programsByDays } from '../programs/programs';
import { PROGRAMS_OPEN } from '../programs/programsAvailability';
import type { ProgramVariation, WorkoutProgram } from '../programs/programTypes';
import { useProgressTheme } from '../progress/useProgressTheme';
import { fetchNextWorkoutDay } from '../workouts/nextWorkoutQueries';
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

/** "7 splits", "1 split". */
function splitsCount(count: number): string {
  return `${count} ${count === 1 ? 'split' : 'splits'}`;
}

/**
 * Browse Splits by days a week, as a row of tiles: each days a week there are complete splits for,
 * its figure over how many there are, opening Browse Splits on it. The person's own days are
 * edged in the accent.
 */
function DayTiles({
  groups,
  ownDays,
  onOpen,
}: {
  groups: readonly { daysPerWeek: number; entries: readonly unknown[] }[];
  ownDays: number | null;
  onOpen: (days: number) => void;
}) {
  const { theme } = useProgressTheme();
  return (
    <View style={local.tilesBlock}>
      <Text style={local.kicker}>BROWSE BY DAYS A WEEK</Text>
      <View testID="workout-splits-days" style={local.tiles}>
        {groups.map(({ daysPerWeek, entries }) => (
          <Press
            key={daysPerWeek}
            testID={`workout-splits-days-${daysPerWeek}`}
            accessibilityRole="button"
            accessibilityLabel={`${daysPerWeek} days a week, ${splitsCount(entries.length)}`}
            onPress={() => onOpen(daysPerWeek)}
            style={[local.tile, daysPerWeek === ownDays && { borderColor: theme.accent }]}
          >
            <Text style={local.tileFigure}>{daysPerWeek}</Text>
            <Text
              style={local.tileCount}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {splitsCount(entries.length)}
            </Text>
          </Press>
        ))}
      </View>
    </View>
  );
}

/** One complete split in the sideways row: its name and focus, its one-liner and its days. */
function FitCard({
  program,
  variation,
  onPress,
}: {
  program: WorkoutProgram;
  variation: ProgramVariation;
  onPress: () => void;
}) {
  const { theme } = useProgressTheme();
  const line = variation.tagline ?? variation.description ?? program.description;
  const days = variation.days.map((day) => day.name).join(' · ');
  return (
    <AppCard
      testID={`workout-splits-fits-${program.id}-${variation.id}`}
      style={[local.smallCard, local.fitCard]}
      onPress={onPress}
      accessibilityLabel={[program.name, variation.focus, line, `Days: ${days}`]
        .filter(Boolean)
        .join('. ')}
    >
      <View style={local.fitBody}>
        <View style={local.fitWords}>
          <Text style={local.fitName} numberOfLines={1}>
            {program.name}
          </Text>
          {variation.focus ? (
            <Text style={[local.fitFocus, { color: theme.accent }]} numberOfLines={1}>
              {variation.focus}
            </Text>
          ) : null}
        </View>
        {line ? (
          <Text style={local.fitLine} numberOfLines={1}>
            {line}
          </Text>
        ) : null}
        <Text style={local.fitDays} numberOfLines={1}>
          {days}
        </Text>
      </View>
    </AppCard>
  );
}

// Workout Splits (Harbir's calls, 2026-12-04 -- simpler, then a better first page, then filled
// out): one page, no tabs. The active split leads, its days in order with the one up next lit,
// opening its own page; then the ways to a new split -- Find My Split (a few questions, then the
// split to use) and Browse Splits as a tile per days a week (each opening it on that many) --;
// then the complete splits for their own days a week, sideways, with See All; then their other
// splits as plain rows, each opening its own page (where it's edited, made active, duplicated or
// deleted), and Create Split.
export function WorkoutSplitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, activeWorkoutSplitId, themeLoading } = useProgressTheme();
  const { profile } = useProfile();
  // The complete splits by days a week (the catalogue, in the app -- nothing to read).
  const groups = useMemo(() => (PROGRAMS_OPEN ? programsByDays(WORKOUT_PROGRAMS) : []), []);
  const ownDays = profile?.workoutFrequencyDays ?? null;
  const fitDays = openingDays(
    groups.map((group) => group.daysPerWeek),
    ownDays,
  );
  const fits = groups.find((group) => group.daysPerWeek === fitDays);

  const [splits, setSplits] = useState<WorkoutSplitSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the very first load replaces the page with placeholders; coming back to it refreshes the
  // list in place.
  const hasLoadedOnce = useRef(false);

  // Bumped each time the page comes into view, so the day up next is read again with the list.
  const [focusCount, setFocusCount] = useState(0);
  const load = useCallback(async () => {
    if (!userId) return;
    setFocusCount((count) => count + 1);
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

  // The active split's day up next, read with the list each time the page comes into view (a
  // workout finished one hop away moves it on). One that can't be read is left out.
  const [upNext, setUpNext] = useState<{ splitId: string; name: string; position: number } | null>(
    null,
  );
  useEffect(() => {
    if (!userId || !activeWorkoutSplitId || focusCount === 0) {
      setUpNext(null);
      return;
    }
    let live = true;
    fetchNextWorkoutDay(userId, activeWorkoutSplitId)
      .then((next) => {
        if (!live) return;
        setUpNext(
          next
            ? { splitId: next.plan.splitId, name: next.plan.day.name, position: next.position }
            : null,
        );
      })
      .catch(() => {
        if (live) setUpNext(null);
      });
    return () => {
      live = false;
    };
  }, [userId, activeWorkoutSplitId, focusCount]);

  if (loading || themeLoading) {
    return <LoadingState testID="workout-splits-loading" />;
  }

  const activeSplit = splits.find((split) => split.id === activeWorkoutSplitId) ?? null;
  const activeDayNames = activeSplit?.dayNames ?? [];
  // How many days, only where their names aren't there to show it.
  const activeDayCount =
    activeSplit && activeDayNames.length === 0 ? daysLabel(activeSplit) : undefined;
  const others = splits.filter((split) => split.id !== activeSplit?.id);
  const next = activeSplit && upNext?.splitId === activeSplit.id ? upNext : null;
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
          style={local.smallCard}
          onPress={() => open(activeSplit)}
          accessibilityLabel={[
            `${activeSplit.name}, your active split`,
            activeDayNames.length > 0 ? `Days: ${activeDayNames.join(', ')}` : activeDayCount,
            next ? `Up next: ${next.name}` : undefined,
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
                  numberOfLines={1}
                >
                  {activeSplit.name}
                </Text>
                <Text style={[local.activeLine, { color: theme.accent }]} numberOfLines={1}>
                  {activeDayCount ? `Your active split · ${activeDayCount}` : 'Your active split'}
                  {next ? (
                    <Text testID="workout-splits-up-next">
                      {' · Up next: '}
                      <Text style={local.upNextDay}>{next.name}</Text>
                    </Text>
                  ) : null}
                </Text>
              </View>
              <Feather
                name="chevron-right"
                size={20}
                color={colors.textMuted}
                style={local.chevron}
              />
            </View>
            <SplitDayChips
              testID="workout-splits-active-days"
              names={activeDayNames}
              current={next?.position}
              oneLine
            />
          </View>
        </AppCard>
      ) : null}

      <Part
        title="Find a New Split"
        first={!activeSplit}
        titleTestID="workout-splits-heading-new"
        testID="workout-splits-new"
        style={local.part}
      >
        <View>
          <ListRow
            testID="workout-splits-find-start"
            icon="compass"
            title="Find My Split"
            subtitle="A few questions, then the split for you."
            onPress={() => navigation.navigate('FindSplit')}
          />
          {groups.length > 0 ? null : (
            <ListRow
              testID="workout-splits-browse-all"
              icon="grid"
              title="Browse Splits"
              subtitle="Complete programs, by days a week."
              divider
              onPress={() => navigation.navigate('BrowseSplits')}
            />
          )}
        </View>
        {groups.length > 0 ? (
          <DayTiles
            groups={groups}
            ownDays={ownDays}
            onOpen={(days) => navigation.navigate('BrowseSplits', { days })}
          />
        ) : null}
      </Part>

      {fits ? (
        <Part
          title={
            fits.daysPerWeek === ownDays
              ? `For Your ${fits.daysPerWeek} Days a Week`
              : `${fits.daysPerWeek} Days a Week`
          }
          titleTestID="workout-splits-heading-fits"
          testID="workout-splits-fits"
          style={local.part}
          action={{
            label: 'See All',
            testID: 'workout-splits-fits-all',
            accessibilityLabel: `See all ${splitsCount(fits.entries.length)} for ${fits.daysPerWeek} days a week`,
            onPress: () => navigation.navigate('BrowseSplits', { days: fits.daysPerWeek }),
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={[styles.bleedContent, local.cardRow]}
          >
            {fits.entries.map(({ program, variation }) => (
              <FitCard
                key={`${program.id}/${variation.id}`}
                program={program}
                variation={variation}
                onPress={() =>
                  navigation.navigate('ProgramDetail', {
                    programId: program.id,
                    variationId: variation.id,
                  })
                }
              />
            ))}
          </ScrollView>
        </Part>
      ) : null}

      <Part
        title={activeSplit ? 'Other Splits' : 'My Splits'}
        titleTestID="workout-splits-heading-mine"
        testID="workout-splits-mine"
        style={local.part}
      >
        {/* None yet -- never said when they couldn't be read (the error says that). */}
        {splits.length === 0 && !error ? (
          <Text testID="workout-splits-empty" style={local.empty}>
            No splits yet. Find or browse one above, or create your own.
          </Text>
        ) : null}
        {/* Sideways, however many there are, so the page always fits on one screen (Harbir's
            call, 2026-12-04: no reason to scroll up or down). */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={[styles.bleedContent, local.cardRow]}
        >
          {others.map((split) => (
            <AppCard
              key={split.id}
              testID={`workout-splits-split-${split.id}`}
              style={[local.smallCard, local.mineCard]}
              accessibilityLabel={`${split.name}${daysLine(split) ? `, ${daysLine(split)}` : ''}`}
              onPress={() => open(split)}
            >
              <View style={local.mineBody}>
                <Text
                  testID={`workout-splits-split-${split.id}-name`}
                  style={local.fitName}
                  numberOfLines={1}
                >
                  {split.name}
                </Text>
                {daysLine(split) ? (
                  <Text style={local.fitDays} numberOfLines={1}>
                    {daysLine(split)}
                  </Text>
                ) : null}
              </View>
            </AppCard>
          ))}
          <AppCard
            variant="outline"
            testID="workout-splits-create"
            style={[local.smallCard, local.createCard]}
            accessibilityLabel="Create Split"
            onPress={() => navigation.navigate('WorkoutSplitForm', {})}
          >
            <View style={local.createBody}>
              <Feather name="plus" size={20} color={theme.accent} />
              <Text style={local.fitName}>Create Split</Text>
            </View>
          </AppCard>
        </ScrollView>
      </Part>
    </Screen>
  );
}

const local = StyleSheet.create({
  // The parts of the page close together, so all of it fits on one screen (Harbir's call,
  // 2026-12-04), each still on its hairline.
  content: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  part: {
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  // The page's cards, a little tighter than a card's usual 16pt.
  smallCard: {
    padding: spacing.md,
  },
  activeBody: {
    gap: spacing.sm,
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
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  activeLine: {
    ...typeScale.footnote,
  },
  // Centred on the name's line (title3's 24pt line).
  chevron: {
    marginTop: 2,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  upNextDay: {
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  tilesBlock: {
    gap: spacing.xs,
  },
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    letterSpacing: 0.8,
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tileFigure: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  tileCount: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  cardRow: {
    gap: spacing.sm,
  },
  fitCard: {
    width: 240,
  },
  fitBody: {
    flex: 1,
    gap: spacing.xs,
  },
  fitWords: {
    gap: 2,
  },
  mineCard: {
    width: 200,
  },
  mineBody: {
    gap: 2,
  },
  createCard: {
    justifyContent: 'center',
  },
  createBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  fitName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  fitFocus: {
    ...typeScale.footnote,
  },
  fitLine: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
    flex: 1,
  },
  fitDays: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
