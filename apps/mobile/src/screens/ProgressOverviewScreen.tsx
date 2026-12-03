import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Text } from '../design/Text';
import { LargeTitle } from '../design/AppHeader';
import { haptic } from '../design/haptics';
import { LoadingState } from '../design/LoadingState';
import { SkeletonCards } from '../design/Skeleton';
import { Screen } from '../design/Screen';
import { SegmentedControl } from '../design/SegmentedControl';
import { UnderlineTabs } from '../design/UnderlineTabs';
import type { RootStackScreenProps } from '../navigation/types';
import { HEALTH_PREVIEW_ENABLED } from '../health/preview/healthPreview';
import { ProgressPageProvider, SectionScroll, type ProgressPage } from '../progress/progressPage';
import { AllTimeSection } from '../progress/AllTimeSection';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { computeLifetimeStats } from '../progress/lifetimeStats';
import { OverviewSection } from '../progress/OverviewSection';
import { useShowAllAtOnce } from '../lib/useShowAllAtOnce';
import { useWeeklySummaries } from '../progress/useWeeklySummaries';
import { WeeklySummaryBlock } from '../progress/WeeklySummaryBlock';
import { ConsistencyBlock } from '../progress/ConsistencyBlock';
import { NutritionProgressSection } from '../progress/NutritionProgressSection';
import { useProfile } from '../profile/ProfileProvider';
import { ProgressHeader } from '../progress/ProgressHeader';
import { ownProgressSections, type ProgressSection } from '../progress/progressSections';
import { progressStyles as styles } from '../progress/progressStyles';
import { useMembership } from '../membership/useMembership';
import { HealthSection } from '../progress/HealthSection';
import { CardioProgressSection } from '../progress/CardioProgressSection';
import { MuscleActivitySection } from '../progress/MuscleActivitySection';
import { TopSetsSection } from '../progress/TopSetsSection';
import { EditTopSetSheet, type TopSetToEdit } from '../progress/EditTopSetSheet';
import { useProgressTheme } from '../progress/useProgressTheme';
import { groupByExercise } from '../workouts/allExerciseHistoryQueries';
import { workingSets } from '../workouts/exerciseHistoryGrouping';

type Props = RootStackScreenProps<'ProgressOverview'>;

/** The section Progress opens on unless asked for another: the Muscles heat map (Harbir's call). */
const DEFAULT_SECTION: ProgressSection = 'Muscles';

/** Overview's three views: this week, all time (what was the All Time tab), nutrition. */
type OverviewView = 'week' | 'allTime' | 'nutrition';

// The large title's and the title-and-tabs' heights until they're measured (and in tests).
const TITLE_ESTIMATE = 46;
const TOP_ESTIMATE = 94;

// What the shared history works out to, kept for as long as the history itself is the same
// object. Progress opens fresh on every visit (a section page), but the history only changes
// when a workout is completed -- so a visit reuses these instead of working them out again in
// the frame the tab is tapped.
const groupsByHistory = new WeakMap<object, ReturnType<typeof groupByExercise>>();
const statsByWorkouts = new WeakMap<object, ReturnType<typeof computeLifetimeStats>>();

function remembered<K extends object, V>(cache: WeakMap<K, V>, key: K, make: () => V): V {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const value = make();
  cache.set(key, value);
  return value;
}

// Progress's page (Meet Day, section 4 -- Harbir's pick, a large title that folds away): its bar
// (the award, and the small title once the large one has gone), the large "Progress", the
// section tabs pinned under it, and the active section on the page itself -- no card round it.
// The title and tabs sit over the section, which scrolls in its own view under them
// (`SectionScroll`) and folds the title as it goes; a section chosen opens as far folded as the
// title was, so the tabs never move under the finger. All Progress data is fetched once here and
// passed down as props -- switching sections never re-fetches, and no section duplicates
// another's data-loading logic. An exercise opens its own page (ProgressExerciseDetail).
export function ProgressOverviewScreen({ navigation, route }: Props) {
  const { theme, weightUnit, themeLoading } = useProgressTheme();
  // Progress always shows the same real content (Overview/Top Sets/
  // Nutrition/All-Time) regardless of which
  // tab the user was on before -- there is no more Workout/Nutrition
  // toggle for it to follow, so it must not vary with navigation history
  // (see DESIGN.md §11; a dedicated Nutrition-side analytics screen, if
  // ever built, would be its own destination reachable from the app menu,
  // not a conditional variant of this one).
  // The user's whole workout/set/PR history, shared with ProfileScreen via
  // AllTimeStatsProvider -- fetched once (refreshed only after a workout is
  // completed, not on every visit to this tab), same pattern as
  // profile/nutrition goals.
  const {
    allSetHistory: history,
    allWorkouts: completedWorkouts,
    repPRs,
    oneRepMaxes,
    exerciseRecords,
    statsLoading,
    statsError,
    prsLoading,
    prsError,
    refetch,
  } = useAllTimeStats();
  const loading = statsLoading || prsLoading;
  const error = statsError ?? prsError;

  // Opened on the section asked for (Feed's Daily Steps widget asks for Health), else the Muscles
  // heat map (Harbir's call) -- only one this person has (no Health off iPhone in a release).
  // All Time is part of Overview now, and steps are Health's: asked for, they open there.
  const askedFor = route?.params?.section;
  const asked: ProgressSection | undefined =
    askedFor === 'AllTime' ? 'Overview' : askedFor === 'Steps' ? 'Health' : askedFor;
  const offered = (section: ProgressSection | undefined) =>
    section !== undefined && ownProgressSections().some((s) => s.key === section);
  const [activeSection, setActiveSection] = useState<ProgressSection>(
    offered(asked) ? asked! : offered(DEFAULT_SECTION) ? DEFAULT_SECTION : 'Overview',
  );
  // Overview's view -- this week, all time, or nutrition -- kept while other sections are visited.
  const [overviewView, setOverviewView] = useState<OverviewView>(
    askedFor === 'AllTime' ? 'allTime' : 'week',
  );

  // The page: the section's scroll folds the large title into the bar, the tabs pinned under it.
  const scrollY = useRef(new Animated.Value(0)).current;
  const { height: windowHeight } = useWindowDimensions();
  const [pageHeight, setPageHeight] = useState(windowHeight);
  const [titleHeight, setTitleHeight] = useState(TITLE_ESTIMATE);
  const [topHeight, setTopHeight] = useState(TOP_ESTIMATE);
  // Where the section's scroll last came to rest, and where the next section's starts.
  const restY = useRef(0);
  const [startY, setStartY] = useState(0);
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY],
  );
  const onScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    restY.current = event.nativeEvent.contentOffset.y;
  }, []);
  const page = useMemo<ProgressPage>(
    () => ({
      onScroll,
      onScrollEnd,
      topInset: topHeight,
      startY,
      minHeight: pageHeight + titleHeight,
    }),
    [onScroll, onScrollEnd, topHeight, startY, pageHeight, titleHeight],
  );
  // Up as far as the section scrolls, never past the title; down with a pull past the top.
  const fold = scrollY.interpolate({
    inputRange: [-1, 0, titleHeight],
    outputRange: [1, 0, -titleHeight],
    extrapolateLeft: 'extend',
    extrapolateRight: 'clamp',
  });
  // The Health prototype (development builds only) scrolls on its own, so it opens with the
  // title out; every other section opens as far folded as the title was.
  const unfolds = (section: ProgressSection) => section === 'Health' && HEALTH_PREVIEW_ENABLED;
  const openSection = (section: ProgressSection) => {
    const y = unfolds(section) ? 0 : Math.min(Math.max(restY.current, 0), titleHeight);
    restY.current = y;
    setStartY(y);
    if (unfolds(section)) scrollY.setValue(0);
    setActiveSection(section);
  };
  const chooseSection = (section: ProgressSection) => {
    if (section === activeSection) return;
    haptic('selection');
    openSection(section);
  };

  useEffect(() => {
    if (asked && offered(asked)) setActiveSection(asked);
    if (askedFor === 'AllTime') setOverviewView('allTime');
  }, [asked, askedFor]);
  const membership = useMembership();
  const { profile } = useProfile();
  // A top set opened to fix it (Top Sets' pencil); saving reads the history and PRs again.
  const [editing, setEditing] = useState<TopSetToEdit | null>(null);
  // This week's and last week's summaries, read once as Progress opens.
  const { summaries: weekSummaries, error: weekError } = useWeeklySummaries();

  const groups = remembered(groupsByHistory, history, () => groupByExercise(history));
  const lifetimeStats = remembered(statsByWorkouts, completedWorkouts, () =>
    computeLifetimeStats(completedWorkouts),
  );
  // The page -- header, tabs and the section's widget -- draws first, in the frame the tab is
  // tapped; the section's own content follows in the next one, so opening Progress never waits
  // on it.
  const [contentReady, setContentReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setContentReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  // Overview shows all at once: its section waits for the Weekly Summary too (or a few seconds,
  // if its read is slow), so the summary never drops in above what's already showing.
  const weekShown = useShowAllAtOnce(weekSummaries !== null || weekError !== null);
  const sectionReady = contentReady && (activeSection !== 'Overview' || weekShown);
  const totalPRs = repPRs.length + oneRepMaxes.length + exerciseRecords.length;

  if (loading || themeLoading) {
    return <LoadingState testID="progress-overview-loading" />;
  }

  return (
    <Screen
      scroll={false}
      padded={false}
      rollout={false}
      testID="progress-screen"
      header={
        <ProgressHeader
          testID="progress-header"
          onOpenAchievements={() => navigation.navigate('Achievements')}
          scrollY={scrollY}
        />
      }
    >
      <View
        style={styles.page}
        onLayout={(event) => setPageHeight(Math.round(event.nativeEvent.layout.height))}
      >
        <ProgressPageProvider value={page}>
          <View testID="progress-section" style={styles.sectionFill}>
            {!sectionReady ? (
              <SectionScroll>
                <SkeletonCards testID="progress-section-loading" heights={[132, 168, 112]} />
              </SectionScroll>
            ) : null}

            {/* Overview: this week, all time, or nutrition -- one switch, one page. */}
            {sectionReady && activeSection === 'Overview' ? (
              <SectionScroll
                testID="progress-overview-page"
                contentContainerStyle={styles.overviewPage}
              >
                <SegmentedControl<OverviewView>
                  testID="progress-overview-view"
                  options={[
                    { label: 'This Week', value: 'week' },
                    { label: 'All Time', value: 'allTime' },
                    // Nutrition only with a membership that includes it.
                    ...(membership.nutrition
                      ? [{ label: 'Nutrition', value: 'nutrition' as const }]
                      : []),
                  ]}
                  value={
                    overviewView === 'nutrition' && !membership.nutrition ? 'week' : overviewView
                  }
                  onChange={setOverviewView}
                  accentColor={theme.accent}
                  onAccentColor={theme.onAccent}
                  stretch
                  sliding
                />
                {overviewView === 'allTime' ? (
                  <AllTimeSection
                    embedded
                    groups={groups}
                    history={history}
                    completedWorkouts={completedWorkouts}
                    lifetimeStats={lifetimeStats}
                    totalCompletedSets={workingSets(history).length}
                    totalPRs={totalPRs}
                    repPRs={repPRs}
                    oneRepMaxes={oneRepMaxes}
                    weightUnit={weightUnit}
                    accentColor={theme.accent}
                    navigation={navigation}
                  />
                ) : overviewView === 'nutrition' && membership.nutrition ? (
                  <NutritionProgressSection
                    embedded
                    accentColor={theme.accent}
                    onAccentColor={theme.onAccent}
                    onOpenDay={(date) => navigation.navigate('NutritionHistory', { date })}
                    onOpenHistory={() => navigation.navigate('NutritionHistory')}
                  />
                ) : (
                  <OverviewSection
                    embedded
                    groups={groups}
                    repPRs={repPRs}
                    oneRepMaxes={oneRepMaxes}
                    exerciseRecords={exerciseRecords}
                    weightUnit={weightUnit}
                    accentColor={theme.accent}
                    navigation={navigation}
                    onViewAllMilestones={() => setOverviewView('allTime')}
                    top={
                      <>
                        <WeeklySummaryBlock
                          summaries={weekSummaries}
                          error={weekError}
                          weightUnit={weightUnit}
                          accentColor={theme.accent}
                          onAccentColor={theme.onAccent}
                        />
                        <ConsistencyBlock
                          workouts={completedWorkouts}
                          weeklyGoal={profile?.workoutFrequencyDays ?? null}
                          accentColor={theme.accent}
                          onOpenHistory={() => navigation.navigate('WorkoutHistory')}
                        />
                      </>
                    }
                  />
                )}
              </SectionScroll>
            ) : null}

            {contentReady && activeSection === 'TopSets' ? (
              <TopSetsSection
                history={history}
                weightUnit={weightUnit}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
                navigation={navigation}
                onEdit={setEditing}
              />
            ) : null}

            {/* Muscles: Muscle Activity, from the person's own sets -- read as the tab opens. */}
            {contentReady && activeSection === 'Muscles' ? (
              <MuscleActivitySection
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
                weightUnit={weightUnit}
                onOpenExercise={(exerciseId, exerciseName) =>
                  navigation.navigate('ProgressExerciseDetail', { exerciseId, exerciseName })
                }
              />
            ) : null}

            {/* Cardio: the cardio in the person's finished workouts -- read as the tab opens. */}
            {contentReady && activeSection === 'Cardio' ? (
              <CardioProgressSection
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
                onOpenWorkout={(workoutId) => navigation.navigate('WorkoutDetail', { workoutId })}
              />
            ) : null}

            {/* Health: steps, its real part, from Apple Health -- read as the tab opens -- and, in
            a development build, the Health prototype around them (HealthSection), which scrolls
            on its own under the title and tabs. */}
            {contentReady && activeSection === 'Health' ? (
              <View
                style={[styles.sectionFill, HEALTH_PREVIEW_ENABLED && { paddingTop: topHeight }]}
              >
                <HealthSection
                  accent={theme.accent}
                  onOpen={(page, metric, onboarding) =>
                    navigation.navigate('HealthPreview', { page, metric, onboarding })
                  }
                />
              </View>
            ) : null}
          </View>
        </ProgressPageProvider>

        {/* The large title and the tabs, over the section: the title folds up into the bar as the
        section scrolls, and the tabs stay pinned under it. */}
        <Animated.View
          testID="progress-top"
          style={[styles.pageTop, { transform: [{ translateY: fold }] }]}
          onLayout={(event) => setTopHeight(Math.round(event.nativeEvent.layout.height))}
        >
          <View
            style={styles.pageTitle}
            onLayout={(event) => setTitleHeight(Math.round(event.nativeEvent.layout.height))}
          >
            <LargeTitle testID="progress-title" title="Progress" scrollY={scrollY} />
          </View>
          <UnderlineTabs
            testID="progress-tabs"
            categories={ownProgressSections()}
            active={activeSection}
            onSelect={chooseSection}
            accentColor={theme.accent}
            compact
          />
          {error ? (
            <Text testID="progress-overview-error" style={styles.pageError}>
              {error}
            </Text>
          ) : null}
        </Animated.View>
      </View>
      <EditTopSetSheet
        target={editing}
        weightUnit={weightUnit}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onClose={() => setEditing(null)}
        onSaved={() => void refetch()}
      />
    </Screen>
  );
}
