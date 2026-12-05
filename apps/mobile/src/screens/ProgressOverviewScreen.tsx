import { useAuth } from '../auth/AuthProvider';
import { useRangeFor } from '../workouts/topSetRanges';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Text } from '../design/Text';
import { haptic } from '../design/haptics';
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
import { TutorialTarget, useOfferTutorial } from '../tutorials/TutorialProvider';
import { useShowAllAtOnce } from '../lib/useShowAllAtOnce';
import { useWeeklySummaries } from '../progress/useWeeklySummaries';
import { WeeklySummaryBlock } from '../progress/WeeklySummaryBlock';
import { ConsistencyBlock } from '../progress/ConsistencyBlock';
import { NutritionProgressSection } from '../progress/NutritionProgressSection';
import { useProfile } from '../profile/ProfileProvider';
import { ProgressHeader } from '../progress/ProgressHeader';
import { CrossFade } from '../design/CrossFade';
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

// The tabs' height until it's measured (and in tests).
const TOP_ESTIMATE = 48;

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
    oneRepMaxes,
    exerciseRecords,
    statsLoading,
    statsError,
    prsLoading,
    prsError,
    refetch,
  } = useAllTimeStats();
  // Your rep ranges: each top set is the heaviest within yours (topSetRanges.ts).
  const rangeFor = useRangeFor(useAuth().user?.id);

  // The Muscles tab reads its own 90 days as it opens, and again -- so the heat map follows what's
  // logged -- on coming back to Progress from a page over it, and whenever the shared history
  // changes while it's open (a workout finished, edited or deleted).
  const [musclesReads, setMusclesReads] = useState(0);
  useEffect(() => {
    let away = false;
    const offBlur = navigation.addListener('blur', () => {
      away = true;
    });
    const offFocus = navigation.addListener('focus', () => {
      if (!away) return;
      away = false;
      setMusclesReads((count) => count + 1);
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [navigation]);
  const historySeen = useRef(completedWorkouts);
  useEffect(() => {
    if (historySeen.current === completedWorkouts) return;
    historySeen.current = completedWorkouts;
    setMusclesReads((count) => count + 1);
  }, [completedWorkouts]);
  const loading = statsLoading || prsLoading;
  const error = statsError ?? prsError;

  // Opened on the section asked for (Feed's Daily Steps widget asks for Health while it's open),
  // else the Muscles heat map (Harbir's call) -- only one this person has (no Health while it's
  // hidden, nor off iPhone in a release).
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

  // The page: "Progress" large at the very top, in the bar beside the menu button (Harbir's call,
  // 2026-12-03 -- it sat too low under the bar), easing smaller as the section scrolls; the tabs
  // pinned under the bar.
  const scrollY = useRef(new Animated.Value(0)).current;
  const { height: windowHeight } = useWindowDimensions();
  const [pageHeight, setPageHeight] = useState(windowHeight);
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
      minHeight: pageHeight,
    }),
    [onScroll, onScrollEnd, topHeight, startY, pageHeight],
  );
  // Pinned under the bar; down with a pull past the top.
  const fold = scrollY.interpolate({
    inputRange: [-1, 0],
    outputRange: [1, 0],
    extrapolateLeft: 'extend',
    extrapolateRight: 'clamp',
  });
  const openSection = (section: ProgressSection) => {
    // Every section opens at its top, the title at its full size.
    restY.current = 0;
    setStartY(0);
    scrollY.setValue(0);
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
  const totalPRs = oneRepMaxes.length + exerciseRecords.length;
  // Progress's first-time tutorial, once the section showing is in.
  useOfferTutorial('progress', sectionReady && !loading && !themeLoading, 1000);

  if (loading || themeLoading) {
    // The page's own bar, holding its shape while it's read -- never a bare spinner.
    return (
      <Screen
        scroll={false}
        rollout={false}
        header={<ProgressHeader testID="progress-header" scrollY={scrollY} />}
      >
        <View style={styles.loadingPage}>
          <SkeletonCards testID="progress-overview-loading" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      scroll={false}
      padded={false}
      rollout={false}
      testID="progress-screen"
      header={<ProgressHeader testID="progress-header" scrollY={scrollY} />}
    >
      <View
        style={styles.page}
        onLayout={(event) => setPageHeight(Math.round(event.nativeEvent.layout.height))}
      >
        <ProgressPageProvider value={page}>
          {/* A section switched to fades up over the last (CrossFade), never a cut. */}
          <CrossFade swapKey={activeSection} testID="progress-section" style={styles.sectionFill}>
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
                    rangeFor={rangeFor}
                    embedded
                    groups={groups}
                    history={history}
                    completedWorkouts={completedWorkouts}
                    lifetimeStats={lifetimeStats}
                    totalCompletedSets={workingSets(history).length}
                    totalPRs={totalPRs}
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
                    oneRepMaxes={oneRepMaxes}
                    exerciseRecords={exerciseRecords}
                    weightUnit={weightUnit}
                    accentColor={theme.accent}
                    navigation={navigation}
                    onViewAllMilestones={() => setOverviewView('allTime')}
                    top={
                      <WeeklySummaryBlock
                        summaries={weekSummaries}
                        error={weekError}
                        weightUnit={weightUnit}
                        weeks={(weeksAgo) => (
                          <ConsistencyBlock
                            workouts={completedWorkouts}
                            weeklyGoal={profile?.workoutFrequencyDays ?? null}
                            accentColor={theme.accent}
                            onOpenHistory={() => navigation.navigate('WorkoutHistory')}
                            selectedWeeksAgo={weeksAgo}
                          />
                        )}
                      />
                    }
                  />
                )}
              </SectionScroll>
            ) : null}

            {contentReady && activeSection === 'TopSets' ? (
              <TopSetsSection
                rangeFor={rangeFor}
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
                readAgain={musclesReads}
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

            {/* Health: steps from Apple Health -- read as the tab opens -- and, in a development
            build, Health itself (HealthSection, Phase 5), which scrolls on its own under the title
            and tabs. */}
            {contentReady && activeSection === 'Health' ? (
              <View
                style={[styles.sectionFill, HEALTH_PREVIEW_ENABLED && { paddingTop: topHeight }]}
              >
                <HealthSection
                  accent={theme.accent}
                  onOpen={(page, metric) => navigation.navigate('HealthPreview', { page, metric })}
                  connectAppleHealth={() => navigation.navigate('AppleHealthConnect')}
                />
              </View>
            ) : null}
          </CrossFade>
        </ProgressPageProvider>

        {/* The large title and the tabs, over the section: the title folds up into the bar as the
        section scrolls, and the tabs stay pinned under it. */}
        <Animated.View
          testID="progress-top"
          style={[styles.pageTop, { transform: [{ translateY: fold }] }]}
          onLayout={(event) => setTopHeight(Math.round(event.nativeEvent.layout.height))}
        >
          <TutorialTarget id="progress.tabs">
            <UnderlineTabs
              testID="progress-tabs"
              categories={ownProgressSections()}
              active={activeSection}
              onSelect={chooseSection}
              accentColor={theme.accent}
              compact
            />
          </TutorialTarget>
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
