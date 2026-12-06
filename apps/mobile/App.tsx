import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LayoutAnimation, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { UpdateGate } from './src/appUpdate/UpdateGate';
import { AuthProvider, useAuth } from './src/auth/AuthProvider';
import { AppBackgroundLayer, ScreenBackdrop } from './src/design/AppBackgroundLayer';
import {
  LAUNCH_HOLD_MS,
  LaunchHoldProvider,
  useLaunchRelease,
  useReleaseLaunch,
} from './src/lib/launchHold';
import { colors } from './src/design/theme';
import { BottomNavBar } from './src/design/BottomNavBar';
import { SideMenu, SideMenuContext, type MenuAnchor } from './src/design/SideMenu';
import {
  APP_MENU_SECTIONS,
  TRAINER_MENU_SECTIONS,
  type AppMenuRoute,
} from './src/navigation/appMenuSections';
import { wrapApp } from './src/lib/sentry';
import { routeToBottomNavTab, showsTabBar } from './src/navigation/bottomNavRouting';
import { useAppLinking } from './src/navigation/linking';
import {
  getScreenTransitionOptions,
  screenTransitionFor,
  useReduceMotionPreference,
} from './src/navigation/navigationTransitions';
import { goToSection } from './src/navigation/sectionNavigation';
import { PageArrival } from './src/navigation/useAfterTransition';
import { forgetRefreshes } from './src/lib/apiAuth';
import { forgetShown } from './src/lib/lastShown';
import {
  clientsPageReady,
  forgetClientsPageAhead,
  readClientsPageAhead,
} from './src/trainer/clientsPage';
import { forgetSearches } from './src/nutrition/foodSearchMemory';
import { WorkspaceContext, type Workspace } from './src/workspace/WorkspaceContext';
import {
  WorkspaceTransition,
  type WorkspaceSwitchRequest,
} from './src/workspace/WorkspaceTransition';
import { isNutritionRoute } from './src/navigation/nutritionMenuSections';
import type { RootStackParamList } from './src/navigation/types';
import { FoodLogProvider } from './src/nutrition/FoodLogProvider';
import { NutritionGoalsProvider } from './src/nutrition/NutritionGoalsProvider';
import { submitOnboardingDraft } from './src/onboarding/onboardingDraft';
import { OnboardingNavigator } from './src/onboarding/OnboardingNavigator';
import { clearOnboardingDraft, loadOnboardingDraft } from './src/onboarding/onboardingDraftStorage';
import { ProfileProvider, useProfile } from './src/profile/ProfileProvider';
import { AppThemeProvider } from './src/theme/AppThemeProvider';
import { useAppTheme } from './src/theme/appThemeContext';
import { AllTimeStatsProvider } from './src/progress/AllTimeStatsProvider';
import { useProgressTheme } from './src/progress/useProgressTheme';
import { AccountSettingsScreen } from './src/screens/AccountSettingsScreen';
import { ActiveWorkoutScreen } from './src/screens/ActiveWorkoutScreen';
import { AiFoodSearchScreen } from './src/screens/AiFoodSearchScreen';
import { QuickFoodEntryScreen } from './src/screens/QuickFoodEntryScreen';
import { CalorieEstimationScreen } from './src/screens/CalorieEstimationScreen';
import { ChooseWorkoutSplitScreen } from './src/screens/ChooseWorkoutSplitScreen';
import { BarcodeScannerScreen } from './src/screens/BarcodeScannerScreen';
import { ExerciseLibraryScreen } from './src/screens/ExerciseLibraryScreen';
import { FeedScreen } from './src/screens/FeedScreen';
import { FindPeopleScreen } from './src/screens/FindPeopleScreen';
import { FollowListScreen } from './src/screens/FollowListScreen';
import { PersonProfileScreen } from './src/screens/PersonProfileScreen';
import { PersonExerciseScreen } from './src/screens/PersonExerciseScreen';
import { AchievementsScreen } from './src/screens/AchievementsScreen';
import { RankProgressionScreen } from './src/screens/RankProgressionScreen';
import { AchievementsProvider } from './src/achievements/AchievementsProvider';
import { AchievementUnlockHost } from './src/achievements/AchievementUnlockHost';
import { TrainerAccessScreen } from './src/screens/TrainerAccessScreen';
import { TrainerClaimScreen } from './src/screens/TrainerClaimScreen';
import { GroupsScreen } from './src/screens/GroupsScreen';
import { GroupSessionScreen } from './src/screens/GroupSessionScreen';
import { GroupStartScreen } from './src/screens/GroupStartScreen';
import { TrainerLiveWorkoutScreen } from './src/screens/TrainerLiveWorkoutScreen';
import { TrainerClaimCodeScreen } from './src/screens/TrainerClaimCodeScreen';
import { TrainerClientDetailScreen } from './src/screens/TrainerClientDetailScreen';
import { TrainerClientFormScreen } from './src/screens/TrainerClientFormScreen';
import { TrainerActivityScreen } from './src/screens/TrainerActivityScreen';
import { TrainerClientsScreen } from './src/screens/TrainerClientsScreen';
import { TrainerSessionsScreen } from './src/screens/TrainerSessionsScreen';
import { TrainerGroupStartScreen } from './src/screens/TrainerGroupStartScreen';
import { useTrainerStatus } from './src/trainer/useTrainerStatus';
import { FoodLibraryScreen } from './src/screens/FoodLibraryScreen';
import { FoodSearchScreen } from './src/screens/FoodSearchScreen';
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen';
import { LaunchScreen } from './src/screens/LaunchScreen';
import { EditWorkoutScreen } from './src/screens/EditWorkoutScreen';
import { LogPastWorkoutScreen } from './src/screens/LogPastWorkoutScreen';
import { NewWorkoutScreen } from './src/screens/NewWorkoutScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { NutritionGoalsScreen } from './src/screens/NutritionGoalsScreen';
import { NutritionHistoryScreen } from './src/screens/NutritionHistoryScreen';
import { DayFoodsScreen } from './src/screens/DayFoodsScreen';
import { MicronutrientsScreen } from './src/screens/MicronutrientsScreen';
import { NutrientDetailScreen } from './src/screens/NutrientDetailScreen';
import { NutritionTodayScreen } from './src/screens/NutritionTodayScreen';
import { AddPhoneNumberScreen } from './src/screens/AddPhoneNumberScreen';
import { CatchUpQuestionsScreen } from './src/screens/CatchUpQuestionsScreen';
import { useCatchUpQuestions } from './src/onboarding/useCatchUpQuestions';
import { TutorialProvider } from './src/tutorials/TutorialProvider';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { GoodLift } from './src/onboarding/GoodLift';
import { takeCustomSplitBuilder } from './src/onboarding/customSplitAfterSignUp';
import { getWelcomeStage, setWelcomeStage, useWelcomeStage } from './src/onboarding/welcomeStage';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ProgressExerciseDetailScreen } from './src/screens/ProgressExerciseDetailScreen';
import { HealthPreviewScreen } from './src/screens/HealthPreviewScreen';
import { AppleHealthConnectScreen } from './src/screens/AppleHealthConnectScreen';
import { AppleHealthSync } from './src/health/sync/AppleHealthSync';
import { OuraSync } from './src/health/oura/OuraSync';
import { ProgressOverviewScreen } from './src/screens/ProgressOverviewScreen';
import { ResetPasswordScreen } from './src/screens/ResetPasswordScreen';
import { SettingsAccountSecurityScreen } from './src/screens/SettingsAccountSecurityScreen';
import { SettingsChangePasswordScreen } from './src/screens/SettingsChangePasswordScreen';
import { SettingsBlockedPeopleScreen } from './src/screens/SettingsBlockedPeopleScreen';
import { SettingsNotificationsScreen } from './src/screens/SettingsNotificationsScreen';
import { SettingsAppearanceScreen } from './src/screens/SettingsAppearanceScreen';
import { SettingsMembershipScreen } from './src/screens/SettingsMembershipScreen';
import { MembershipProvider } from './src/membership/MembershipProvider';
import { useMembership } from './src/membership/useMembership';
import { withNutrition } from './src/membership/withNutrition';
import { SettingsNutritionScreen } from './src/screens/SettingsNutritionScreen';
import { SettingsPersonalInfoScreen } from './src/screens/SettingsPersonalInfoScreen';
import { ProfileMontageFrameScreen } from './src/screens/ProfileMontageFrameScreen';
import { ProfileMontageScreen } from './src/screens/ProfileMontageScreen';
import { ProfileTrophyCaseScreen } from './src/screens/ProfileTrophyCaseScreen';
import { ProfileTitleScreen } from './src/screens/ProfileTitleScreen';
import { LeaderboardScreen } from './src/screens/LeaderboardScreen';
import { SettingsSupportScreen } from './src/screens/SettingsSupportScreen';
import { FeedbackScreen } from './src/screens/FeedbackScreen';
import { FeedbackFormScreen } from './src/screens/FeedbackFormScreen';
import { FeedbackDetailScreen } from './src/screens/FeedbackDetailScreen';
import { AdminFeedbackInboxScreen } from './src/screens/AdminFeedbackInboxScreen';
import { AdminFeedbackReviewScreen } from './src/screens/AdminFeedbackReviewScreen';
import { SettingsWorkoutPreferencesScreen } from './src/screens/SettingsWorkoutPreferencesScreen';
import { RepRangeExceptionsScreen } from './src/screens/RepRangeExceptionsScreen';
import { TrainerClientRepRangesScreen } from './src/screens/TrainerClientRepRangesScreen';
import { ShareWorkoutScreen } from './src/screens/ShareWorkoutScreen';
import { SignInScreen } from './src/screens/SignInScreen';
import { WorkoutDetailScreen } from './src/screens/WorkoutDetailScreen';
import { WorkoutHistoryScreen } from './src/screens/WorkoutHistoryScreen';
import { WorkoutSplitFormScreen } from './src/screens/WorkoutSplitFormScreen';
import { WorkoutSplitsScreen } from './src/screens/WorkoutSplitsScreen';
import { FindSplitScreen } from './src/screens/FindSplitScreen';
import { BrowseSplitsScreen } from './src/screens/BrowseSplitsScreen';
import { PROGRAM_SCREENS } from './src/programs/programScreens';
import { WorkoutSplitViewScreen } from './src/screens/WorkoutSplitViewScreen';
import { SplitDayPlanScreen } from './src/screens/SplitDayPlanScreen';
import { WidgetSync } from './src/widgets/WidgetSync';
import { RemindersProvider } from './src/notifications/RemindersProvider';
import { PushSync } from './src/notifications/PushSync';

type AuthMode = 'signIn' | 'signUp' | 'forgotPassword';

const Stack = createNativeStackNavigator<RootStackParamList>();

// The app's mode-agnostic root screens -- Feed, Progress and You (Profile)
// show both Train and Nutrition content (or neither), so their accent/glow
// can't be read off the current route the way every other screen's can (see
// isNutritionRoute). See Root's own `sharedMode` for how this is used.
const MODE_AGNOSTIC_ROUTES = new Set(['Feed', 'ProgressOverview', 'Profile']);

// Sign-in/up/forgot-password/reset-password stay on the pre-existing local
// screen-state pattern -- only the signed-in app graduates to a real
// navigator, since that's the part that actually needs back-stack
// semantics. Root only ever mounts once AppShell's `ready` is true, so
// status is guaranteed resolved -- there is no 'loading' branch to handle
// here.
//
// Account creation is now the LAST step of onboarding (see
// onboarding/onboardingDraft.ts), not the first -- 'signUp' mode renders
// OnboardingScreen itself, pre-auth, and a signed-in session is by
// construction already fully onboarded (there is no other way to get one).
// So unlike before, a signed-in session never needs to be routed to a
// separate Onboarding screen or shown a one-time Welcome screen here.
// Nutrition's screens, each shown only with a membership that includes Nutrition (withNutrition).
const NUTRITION_SCREENS = {
  Nutrition: withNutrition(NutritionTodayScreen),
  FoodLibrary: withNutrition(FoodLibraryScreen),
  FoodSearch: withNutrition(FoodSearchScreen),
  AiFoodSearch: withNutrition(AiFoodSearchScreen),
  QuickFoodEntry: withNutrition(QuickFoodEntryScreen),
  BarcodeScanner: withNutrition(BarcodeScannerScreen),
  NutritionGoals: withNutrition(NutritionGoalsScreen),
  NutritionHistory: withNutrition(NutritionHistoryScreen),
  DayFoods: withNutrition(DayFoodsScreen),
  CalorieEstimation: withNutrition(CalorieEstimationScreen),
  Micronutrients: withNutrition(MicronutrientsScreen),
  NutrientDetail: withNutrition(NutrientDetailScreen),
};

function Root() {
  const { status, session, user } = useAuth();
  const { profile, loading: profileLoading } = useProfile();
  // A new account between onboarding and the app: saving, then its welcome.
  const welcomeStage = useWelcomeStage();
  // Who chose Later on the catch-up questions this time (CatchUpQuestionsScreen).
  const [catchUpLaterFor, setCatchUpLaterFor] = useState<string | null>(null);
  // Onboarding's questions their account has no answer to (onboarding/catchUpQuestions.ts).
  const catchUp = useCatchUpQuestions();
  // Trainer Mode: a trainer, with a membership that includes it.
  const membership = useMembership();
  const isTrainer = useTrainerStatus() && membership.trainerMode;
  const [mode, setMode] = useState<AuthMode>('signIn');
  // Feed, Progress, and You (Profile) are the app's mode-agnostic root
  // screens -- reachable directly from the bottom nav, not by switching a
  // toggle, so their accent/glow can't be read off the current route the way
  // every other screen's can (see isNutritionRoute). `sharedMode` is the one
  // flag all three fall back to: it updates automatically to whichever of
  // Train/Nutrition the user most recently visited (see the effect below),
  // so the fallback always reflects "wherever you were a moment ago" rather
  // than a fixed default.
  const [sharedMode, setSharedMode] = useState<'workout' | 'nutrition'>('workout');
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  // Every page's transition comes from its route (see navigationTransitions.ts);
  // with Reduce Motion on, every page switches instantly instead.
  const reduceMotion = useReduceMotionPreference();
  // The bottom nav and the side menu's section pages go to a section rather
  // than stacking another copy of it (see sectionNavigation.ts).
  const openSection = useCallback(
    (route: keyof RootStackParamList) =>
      goToSection(
        {
          getState: () => navigationRef.current?.getRootState(),
          dispatch: (action) => navigationRef.current?.dispatch(action),
        },
        route,
      ),
    [navigationRef],
  );
  // Links to screens (progresso://workouts/<id> and the rest, see navigation/linking.ts) open
  // only once signed in; one that arrives before then is held until the navigator exists.
  const linking = useAppLinking(status === 'signedIn');
  // The launch mark waits for the first page (lib/launchHold.ts): Feed lets it go once it's in.
  const releaseLaunch = useLaunchRelease();
  const { theme: menuTheme, nutritionTheme: nutritionMenuTheme } = useProgressTheme();
  const insets = useSafeAreaInsets();
  // AppSideMenu itself is one universal list now (APP_MENU_SECTIONS) --
  // there's no more per-mode section list to pick, so nothing here needs to
  // track "which mode was the menu opened from" any more. menuTheme drives
  // the global BottomNavBar's Train accent (and, below, a screen's own
  // background glow when its mode is Workout); nutritionMenuTheme is its
  // Nutrition counterpart, for the same per-screen glow purpose. Both are
  // the one fixed amber accent (useProgressTheme).
  // Every screen gets an opaque backdrop -- the plain background fill -- that
  // is part of the screen itself, so a push/pop never depends on JS to paint
  // what's behind the incoming page in time (see ScreenBackdrop). Memoized (rather than a plain inline function) since it's passed
  // as Stack.Navigator's `screenLayout` prop, which re-wraps every currently
  // mounted screen's children whenever its identity changes -- and this
  // component re-renders on every navigation event (see onStateChange
  // below), so a fresh function each time would do that needlessly.
  const renderScreenLayout = useCallback(
    ({
      navigation,
      children,
    }: {
      navigation: Parameters<typeof PageArrival>[0]['navigation'];
      children: ReactNode;
    }) => (
      <ScreenBackdrop>
        <PageArrival navigation={navigation}>{children}</PageArrival>
      </ScreenBackdrop>
    ),
    [],
  );
  // The persistent bottom nav (BottomNavBar) is mounted here for the same
  // reason AppSideMenu is: as a sibling of the navigator so it survives
  // every push/pop instead of being owned by (and disappearing with) an
  // individual screen. currentRouteName is tracked via onReady/onStateChange
  // below since navigationRef's own current route doesn't trigger a
  // re-render on its own -- without this the bar would render but never
  // update its active tab as the user navigates.
  const [currentRouteName, setCurrentRouteName] = useState<string | undefined>(undefined);
  // Every screen's glow/accent follows this -- the shared flag when the
  // current route is mode-agnostic, otherwise whichever mode the route
  // belongs to (see isNutritionRoute).
  const backgroundMode: 'workout' | 'nutrition' = MODE_AGNOSTIC_ROUTES.has(currentRouteName ?? '')
    ? sharedMode
    : isNutritionRoute(currentRouteName)
      ? 'nutrition'
      : 'workout';
  // Which side of the app a trainer is using (workspace/WorkspaceContext.tsx).
  // Everyone else is always in their personal workspace.
  const [workspaceChoice, setWorkspaceChoice] = useState<Workspace>('personal');
  const workspace: Workspace = isTrainer ? workspaceChoice : 'personal';
  // A switch plays its animation (workspace/WorkspaceTransition.tsx), which swaps the workspace
  // under its cover; one asked for while another plays is ignored.
  const [workspaceSwitch, setWorkspaceSwitch] = useState<WorkspaceSwitchRequest | null>(null);
  const switchToken = session?.access_token;
  const switchUserId = user?.id;
  // The Trainer Workspace's first page, read ahead of the switch -- from the moment the switcher
  // opens -- so the switch lifts off it whole (trainer/clientsPage.ts). My Workspace's Feed starts
  // from what it last showed, so it needs nothing ahead.
  const prepareWorkspace = useCallback(
    (next: Workspace): Promise<void> | undefined => {
      if (next !== 'trainer' || !switchToken || !switchUserId) return undefined;
      return clientsPageReady(switchUserId, readClientsPageAhead(switchToken, switchUserId));
    },
    [switchToken, switchUserId],
  );
  const switchWorkspace = useCallback(
    (next: Workspace, origin?: { x: number; y: number }) => {
      const ready = prepareWorkspace(next);
      setWorkspaceSwitch((current) => current ?? { to: next, origin, key: Date.now(), ready });
    },
    [prepareWorkspace],
  );
  const landWorkspace = useCallback(
    (next: Workspace) => {
      setWorkspaceChoice(next);
      openSection(next === 'trainer' ? 'TrainerClients' : 'Feed');
    },
    [openSection],
  );
  const endWorkspaceSwitch = useCallback(() => setWorkspaceSwitch(null), []);
  const workspaceValue = useMemo(
    () => ({
      workspace,
      isTrainer,
      switchTo: switchWorkspace,
      prepare: (next: Workspace) => void prepareWorkspace(next),
    }),
    [workspace, isTrainer, switchWorkspace, prepareWorkspace],
  );
  // A personal bottom tab is always your own app, so it brings you back to My Workspace.
  // (In the Trainer Workspace the bar shows that workspace's own tabs instead -- below.)
  const openTab = useCallback(
    (route: keyof RootStackParamList) => {
      setWorkspaceChoice('personal');
      openSection(route);
    },
    [openSection],
  );
  // The side menu (design/SideMenu.tsx), mounted once over the whole app -- header, page and tab
  // bar -- and opened from the button on each tab's header (AppHeader's `menu`), from where it is.
  const [menu, setMenu] = useState<{ open: boolean; anchor?: MenuAnchor }>({ open: false });
  const sideMenu = useMemo(
    () => ({ open: (anchor?: MenuAnchor) => setMenu({ open: true, anchor }) }),
    [],
  );
  const closeMenu = useCallback(() => setMenu((prev) => ({ ...prev, open: false })), []);
  const openFromMenu = useCallback(
    (route: AppMenuRoute) => {
      setMenu((prev) => ({ ...prev, open: false }));
      if (screenTransitionFor(route) === 'section') {
        // A tab's own page: the trainer's tabs in their workspace, your own otherwise.
        if (route.startsWith('Trainer')) openSection(route);
        else openTab(route);
        return;
      }
      // Menu routes take no params, which the navigator's typed overloads can't take as one union.
      const navigateByName = navigationRef.current?.navigate as
        ((name: AppMenuRoute) => void) | undefined;
      navigateByName?.call(navigationRef.current, route);
    },
    [openSection, openTab, navigationRef],
  );
  // Somewhere new (a link, a notification opened): the menu is out of the way.
  useEffect(() => {
    setMenu((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, [currentRouteName]);
  const trainerTabs = useMemo(
    () => ({
      onNavigateClients: () => openSection('TrainerClients'),
      onNavigateActivity: () => openSection('TrainerActivity'),
      onNavigateSessions: () => openSection('TrainerSessions'),
    }),
    [openSection],
  );
  // What pages last showed (lib/lastShown.ts) and the searches answered (foodSearchMemory.ts)
  // never outlive the session.
  useEffect(() => {
    if (status !== 'signedIn') {
      forgetShown();
      forgetSearches();
      forgetClientsPageAhead();
      forgetRefreshes();
    }
  }, [status]);
  const screenOptions = useCallback(
    ({ route }: { route: { name: string } }) => ({
      headerShown: false,
      // Transparent so each screen's own (transparent) root
      // container reveals its backdrop -- every screen is wrapped
      // in an opaque ScreenBackdrop by `screenLayout` -- see the
      // warm background in AppBackgroundLayer.tsx.
      contentStyle: { backgroundColor: 'transparent' },
      // A page that isn't in view stops re-rendering until it is
      // again, so the pages underneath never cost anything.
      freezeOnBlur: true,
      ...getScreenTransitionOptions(route.name, reduceMotion),
    }),
    [reduceMotion],
  );
  // Keeps `sharedMode` current automatically as the user navigates, now that
  // there is no Workout/Nutrition toggle to report it explicitly: landing on
  // a route with an unambiguous mode (anything not in MODE_AGNOSTIC_ROUTES)
  // updates the shared fallback, so the next time Feed/Progress/You is
  // visited its accent reflects wherever the user was a moment ago.
  useEffect(() => {
    if (currentRouteName === undefined || MODE_AGNOSTIC_ROUTES.has(currentRouteName)) return;
    setSharedMode(isNutritionRoute(currentRouteName) ? 'nutrition' : 'workout');
  }, [currentRouteName]);
  // Handles exactly one edge case: a project that requires email
  // confirmation returns no session from signUpWithPassword, so
  // OnboardingScreen's own account-creation step can't submit the local
  // draft it collected right there -- there's no access token yet. The
  // draft stays on disk in that case (see onboardingDraftStorage) until a
  // real signed-in session eventually appears (the user confirmed and
  // signed in), which is what this reconciles: submit the pending draft
  // once, then clear it. Guarded by a ref (once per app session) and by
  // the profile's own onboardingCompletedAt, so this never re-applies a
  // stale leftover draft to an already-onboarded account.
  const pendingDraftCheckedRef = useRef(false);
  useEffect(() => {
    if (status !== 'signedIn' || profileLoading) return;
    if (!session?.access_token || !user?.id) return;
    if (pendingDraftCheckedRef.current) return;
    pendingDraftCheckedRef.current = true;
    // An account made in onboarding just now is saving its own answers.
    if (getWelcomeStage() !== 'none') return;

    if (profile?.onboardingCompletedAt) {
      void clearOnboardingDraft();
      return;
    }
    const accessToken = session.access_token;
    const userId = user.id;
    loadOnboardingDraft().then((stored) => {
      if (!stored) return;
      setWelcomeStage('saving');
      submitOnboardingDraft(accessToken, userId, stored.draft)
        .then(() => clearOnboardingDraft())
        .then(() => setWelcomeStage('welcome'))
        .catch(() => {
          // Leave the draft in place -- retried on the next sign-in.
          setWelcomeStage('none');
        });
    });
  }, [status, session, user, profile, profileLoading]);

  if (status === 'passwordRecovery') {
    return <ResetPasswordScreen />;
  }

  if (status === 'signedIn') {
    // A new account: onboarding's answers saving, then its welcome -- before the app.
    // The judges' three lights sit dark while the answers save, then come on as the welcome opens
    // (onboarding/GoodLift.tsx -- the good lift).
    if (welcomeStage === 'saving') {
      return (
        <>
          <ReleaseLaunch />
          <GoodLift testID="welcome-saving" lit={false} />
        </>
      );
    }
    if (welcomeStage === 'welcome') {
      return (
        <>
          <ReleaseLaunch />
          <WelcomeScreen goodLift onDone={() => setWelcomeStage('none')} />
        </>
      );
    }
    // Asked once of everyone who signed up before a phone number was: their number, before the
    // app (screens/AddPhoneNumberScreen.tsx). A new account's comes with its onboarding.
    if (!profileLoading && profile?.onboardingCompletedAt && !profile.phoneNumber) {
      return (
        <>
          <ReleaseLaunch />
          <AddPhoneNumberScreen />
        </>
      );
    }
    // Then, once, onboarding's questions their account has no answer to -- never had, or skipped
    // in onboarding (asked once more, from the next launch) -- unless they chose Later this time,
    // after their answers couldn't be saved.
    if (catchUp.length > 0 && catchUpLaterFor !== user?.id) {
      return (
        <>
          <ReleaseLaunch />
          <CatchUpQuestionsScreen
            questions={catchUp}
            onLater={() => setCatchUpLaterFor(user?.id ?? null)}
          />
        </>
      );
    }
    // Never during a live workout (navigation/bottomNavRouting.ts).
    const showGlobalBottomNav = showsTabBar(currentRouteName);

    const shownTheme = backgroundMode === 'nutrition' ? nutritionMenuTheme : menuTheme;
    return (
      <SideMenuContext.Provider value={sideMenu}>
        <WorkspaceContext.Provider value={workspaceValue}>
          <View style={styles.navigatorShell}>
            {/* The first-time tutorials: over everything, the tab bar and the side menu too. */}
            <TutorialProvider userId={user?.id ?? null} nutrition={membership.nutrition}>
              <View style={styles.navigatorContent}>
                <NavigationContainer
                  ref={navigationRef}
                  linking={linking}
                  onReady={() => {
                    const first = navigationRef.current?.getCurrentRoute()?.name;
                    setCurrentRouteName(first);
                    // Opened onto another page (a link): nothing to wait for.
                    if (first !== 'Feed') releaseLaunch();
                    // A new account that chose Build My Own Split in onboarding builds it now.
                    if (takeCustomSplitBuilder()) {
                      navigationRef.current?.navigate('WorkoutSplitForm', {
                        activateOnCreate: true,
                      });
                    }
                  }}
                  onStateChange={() => {
                    const next = navigationRef.current?.getCurrentRoute()?.name;
                    // The tab bar steps aside for a live workout and comes back after: it eases
                    // out and in (and the page with it) rather than vanishing in one frame --
                    // never a cut (Harbir's call, 2026-12-03). Under Reduce Motion it just goes.
                    if (!reduceMotion && showsTabBar(next) !== showsTabBar(currentRouteName)) {
                      LayoutAnimation.configureNext(TAB_BAR_EASE);
                    }
                    setCurrentRouteName(next);
                  }}
                >
                  <Stack.Navigator
                    initialRouteName="Feed"
                    screenOptions={screenOptions}
                    screenLayout={renderScreenLayout}
                  >
                    <Stack.Screen name="Feed" component={FeedScreen} />
                    <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
                    <Stack.Screen
                      name="SettingsPersonalInfo"
                      component={SettingsPersonalInfoScreen}
                    />
                    <Stack.Screen name="ProfileMontage" component={ProfileMontageScreen} />
                    <Stack.Screen name="ProfileTrophyCase" component={ProfileTrophyCaseScreen} />
                    <Stack.Screen name="ProfileTitle" component={ProfileTitleScreen} />
                    <Stack.Screen name="Leaderboard" component={LeaderboardScreen} />
                    <Stack.Screen
                      name="ProfileMontageFrame"
                      component={ProfileMontageFrameScreen}
                    />
                    <Stack.Screen
                      name="SettingsWorkoutPreferences"
                      component={SettingsWorkoutPreferencesScreen}
                    />
                    <Stack.Screen name="RepRangeExceptions" component={RepRangeExceptionsScreen} />
                    <Stack.Screen name="SettingsNutrition" component={SettingsNutritionScreen} />
                    <Stack.Screen
                      name="SettingsNotifications"
                      component={SettingsNotificationsScreen}
                    />
                    <Stack.Screen name="SettingsAppearance" component={SettingsAppearanceScreen} />
                    <Stack.Screen name="SettingsMembership" component={SettingsMembershipScreen} />
                    <Stack.Screen
                      name="SettingsAccountSecurity"
                      component={SettingsAccountSecurityScreen}
                    />
                    <Stack.Screen
                      name="SettingsChangePassword"
                      component={SettingsChangePasswordScreen}
                    />
                    <Stack.Screen
                      name="SettingsBlockedPeople"
                      component={SettingsBlockedPeopleScreen}
                    />
                    <Stack.Screen name="SettingsSupport" component={SettingsSupportScreen} />
                    <Stack.Screen name="Feedback" component={FeedbackScreen} />
                    <Stack.Screen name="FeedbackForm" component={FeedbackFormScreen} />
                    <Stack.Screen name="FeedbackDetail" component={FeedbackDetailScreen} />
                    <Stack.Screen name="AdminFeedbackInbox" component={AdminFeedbackInboxScreen} />
                    <Stack.Screen
                      name="AdminFeedbackReview"
                      component={AdminFeedbackReviewScreen}
                    />
                    <Stack.Screen name="ExerciseLibrary" component={ExerciseLibraryScreen} />
                    <Stack.Screen name="WorkoutHistory" component={WorkoutHistoryScreen} />
                    <Stack.Screen name="WorkoutDetail" component={WorkoutDetailScreen} />
                    <Stack.Screen name="EditWorkout" component={EditWorkoutScreen} />
                    <Stack.Screen name="ShareWorkout" component={ShareWorkoutScreen} />
                    <Stack.Screen name="NewWorkout" component={NewWorkoutScreen} />
                    <Stack.Screen name="ActiveWorkout" component={ActiveWorkoutScreen} />
                    <Stack.Screen name="LogPastWorkout" component={LogPastWorkoutScreen} />
                    <Stack.Screen name="TrainerLogWorkout" component={LogPastWorkoutScreen} />
                    <Stack.Screen name="Nutrition" component={NUTRITION_SCREENS.Nutrition} />
                    <Stack.Screen name="FoodLibrary" component={NUTRITION_SCREENS.FoodLibrary} />
                    <Stack.Screen name="FoodSearch" component={NUTRITION_SCREENS.FoodSearch} />
                    <Stack.Screen name="AiFoodSearch" component={NUTRITION_SCREENS.AiFoodSearch} />
                    <Stack.Screen
                      name="QuickFoodEntry"
                      component={NUTRITION_SCREENS.QuickFoodEntry}
                    />
                    <Stack.Screen
                      name="BarcodeScanner"
                      component={NUTRITION_SCREENS.BarcodeScanner}
                    />
                    <Stack.Screen
                      name="NutritionGoals"
                      component={NUTRITION_SCREENS.NutritionGoals}
                    />
                    <Stack.Screen
                      name="NutritionHistory"
                      component={NUTRITION_SCREENS.NutritionHistory}
                    />
                    <Stack.Screen name="DayFoods" component={NUTRITION_SCREENS.DayFoods} />
                    <Stack.Screen
                      name="CalorieEstimation"
                      component={NUTRITION_SCREENS.CalorieEstimation}
                    />
                    <Stack.Screen
                      name="Micronutrients"
                      component={NUTRITION_SCREENS.Micronutrients}
                    />
                    <Stack.Screen
                      name="NutrientDetail"
                      component={NUTRITION_SCREENS.NutrientDetail}
                    />
                    <Stack.Screen name="ProgressOverview" component={ProgressOverviewScreen} />
                    <Stack.Screen
                      name="ProgressExerciseDetail"
                      component={ProgressExerciseDetailScreen}
                    />
                    {/* Health's pages: a Phase 1 prototype, opened only from development builds. */}
                    <Stack.Screen name="HealthPreview" component={HealthPreviewScreen} />
                    {/* Apple Health sync (Phase 3): development builds only for now. */}
                    <Stack.Screen name="AppleHealthConnect" component={AppleHealthConnectScreen} />
                    <Stack.Screen name="WorkoutSplits" component={WorkoutSplitsScreen} />
                    <Stack.Screen name="FindSplit" component={FindSplitScreen} />
                    <Stack.Screen name="BrowseSplits" component={BrowseSplitsScreen} />
                    {/* Workout Programs (programs/programScreens.ts) -- onboarding's sheet has them too. */}
                    {PROGRAM_SCREENS.map((screen) => (
                      <Stack.Screen
                        key={screen.name}
                        name={screen.name}
                        component={screen.component}
                      />
                    ))}
                    <Stack.Screen name="WorkoutSplitView" component={WorkoutSplitViewScreen} />
                    <Stack.Screen name="SplitDayPlan" component={SplitDayPlanScreen} />
                    <Stack.Screen name="WorkoutSplitForm" component={WorkoutSplitFormScreen} />
                    <Stack.Screen name="ChooseWorkoutSplit" component={ChooseWorkoutSplitScreen} />
                    <Stack.Screen name="Profile" component={ProfileScreen} />
                    <Stack.Screen name="TrainerAccess" component={TrainerAccessScreen} />
                    <Stack.Screen name="TrainerClaim" component={TrainerClaimScreen} />
                    <Stack.Screen name="Groups" component={GroupsScreen} />
                    <Stack.Screen name="GroupSession" component={GroupSessionScreen} />
                    <Stack.Screen name="GroupStart" component={GroupStartScreen} />
                    <Stack.Screen name="TrainerLiveWorkout" component={TrainerLiveWorkoutScreen} />
                    <Stack.Screen name="TrainerClaimCode" component={TrainerClaimCodeScreen} />
                    <Stack.Screen name="TrainerClients" component={TrainerClientsScreen} />
                    <Stack.Screen name="TrainerClientForm" component={TrainerClientFormScreen} />
                    <Stack.Screen name="TrainerEditClient" component={TrainerClientFormScreen} />
                    <Stack.Screen
                      name="TrainerClientDetail"
                      component={TrainerClientDetailScreen}
                    />
                    <Stack.Screen
                      name="TrainerClientRepRanges"
                      component={TrainerClientRepRangesScreen}
                    />
                    <Stack.Screen name="TrainerActivity" component={TrainerActivityScreen} />
                    <Stack.Screen name="TrainerSessions" component={TrainerSessionsScreen} />
                    <Stack.Screen name="TrainerGroupStart" component={TrainerGroupStartScreen} />
                    <Stack.Screen name="FindPeople" component={FindPeopleScreen} />
                    <Stack.Screen name="Notifications" component={NotificationsScreen} />
                    <Stack.Screen name="PersonProfile" component={PersonProfileScreen} />
                    <Stack.Screen name="PersonExercise" component={PersonExerciseScreen} />
                    <Stack.Screen name="Achievements" component={AchievementsScreen} />
                    <Stack.Screen name="RankProgression" component={RankProgressionScreen} />
                    <Stack.Screen name="FollowList" component={FollowListScreen} />
                  </Stack.Navigator>
                </NavigationContainer>
              </View>

              {showGlobalBottomNav ? (
                // The strip behind the bar is the plain ground, as behind every screen.
                <View style={{ backgroundColor: colors.background }}>
                  <BottomNavBar
                    testID="app-bottom-nav"
                    active={routeToBottomNavTab(currentRouteName)}
                    workoutAccentColor={menuTheme.accent}
                    nutritionAccentColor={nutritionMenuTheme.accent}
                    neutralAccentColor={
                      backgroundMode === 'nutrition' ? nutritionMenuTheme.accent : menuTheme.accent
                    }
                    paddingBottom={Math.max(insets.bottom, 8)}
                    onNavigateFeed={() => openTab('Feed')}
                    onNavigateTrain={() => openTab('WorkoutHistory')}
                    onNavigateNutrition={() => openTab('Nutrition')}
                    onNavigateProgress={() => openTab('ProgressOverview')}
                    onNavigateYou={() => openTab('Profile')}
                    trainerTabs={workspace === 'trainer' ? trainerTabs : undefined}
                  />
                </View>
              ) : null}

              <AchievementUnlockHost
                currentRouteName={currentRouteName}
                onOpenAchievements={() => navigationRef.current?.navigate('Achievements')}
              />

              <SideMenu
                visible={menu.open}
                anchor={menu.anchor}
                sections={workspace === 'trainer' ? TRAINER_MENU_SECTIONS : APP_MENU_SECTIONS}
                activeRoute={currentRouteName}
                onNavigate={openFromMenu}
                onClose={closeMenu}
                accentColor={shownTheme.accent}
                onAccentColor={shownTheme.onAccent}
              />

              <WorkspaceTransition
                request={workspaceSwitch}
                onCovered={landWorkspace}
                onDone={endWorkspaceSwitch}
                avatarUrl={profile?.avatarUrl ?? null}
                initial={(profile?.displayName ?? '').trim().charAt(0).toUpperCase() || null}
              />
            </TutorialProvider>
          </View>
        </WorkspaceContext.Provider>
      </SideMenuContext.Provider>
    );
  }

  switch (mode) {
    case 'signUp':
      return <OnboardingNavigator onSwitchToSignIn={() => setMode('signIn')} />;
    case 'forgotPassword':
      return <ForgotPasswordScreen onBackToSignIn={() => setMode('signIn')} />;
    case 'signIn':
    default:
      return (
        <SignInScreen
          onSwitchToSignUp={() => setMode('signUp')}
          onForgotPassword={() => setMode('forgotPassword')}
        />
      );
  }
}

/** A first page with nothing to wait for: the launch mark can go (lib/launchHold.ts). */
function ReleaseLaunch() {
  useReleaseLaunch();
  return null;
}

// Fonts loading and the auth session check happen in parallel; the branded
// LaunchScreen covers both under one screen instead of two separate
// unbranded spinners. Root mounts underneath as soon as `ready` is true; signed
// in, the logo stays over it while its first page reads (at most LAUNCH_HOLD_MS)
// and fades straight into that page -- a fast resolve isn't padded, and a slow
// one just keeps the logo up for as long as it actually takes.
function AppShell({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { status } = useAuth();
  // The chosen theme is read before anything shows, so the default accent never flashes first.
  const { loaded: themeLoaded } = useAppTheme();
  const ready = fontsLoaded && status !== 'loading' && themeLoaded;
  // Opening signed in, the mark also waits for the first page (lib/launchHold.ts) -- Feed's,
  // once it's in -- so it fades straight into the page, never its placeholders; at most
  // LAUNCH_HOLD_MS. Once gone it stays gone (signing in later never brings it back).
  const holds = status === 'signedIn';
  const [firstPageIn, setFirstPageIn] = useState(false);
  const releaseLaunch = useCallback(() => setFirstPageIn(true), []);
  useEffect(() => {
    if (!ready || !holds) return undefined;
    const timer = setTimeout(releaseLaunch, LAUNCH_HOLD_MS);
    return () => clearTimeout(timer);
  }, [ready, holds, releaseLaunch]);
  const [launchGone, setLaunchGone] = useState(false);
  const launchGoes = launchGone || (ready && (firstPageIn || !holds));
  useEffect(() => {
    if (launchGoes) setLaunchGone(true);
  }, [launchGoes]);

  return (
    <View style={styles.shell}>
      {/* Lives here (rather than inside Root) because it needs to keep
          showing something even before Root ever mounts, e.g. during
          sign-in/sign-up, which render outside the Stack.Navigator entirely.
          Every signed-in screen paints its own opaque ScreenBackdrop over
          this now (see Root's screenLayout), so it is only ever actually
          *seen* pre-sign-in -- a plain flat theme fill, no glow, no mode. */}
      <AppBackgroundLayer />
      <LaunchHoldProvider value={releaseLaunch}>{ready ? <Root /> : null}</LaunchHoldProvider>
      <LaunchScreen ready={launchGoes} />
    </View>
  );
}

function App() {
  // The app's faces (design/theme.ts `fonts`): Barlow and Barlow Condensed bundled (assets/fonts,
  // SIL Open Font License), JetBrains Mono for figures.
  const [fontsLoaded] = useFonts({
    Barlow_400Regular: require('./assets/fonts/Barlow-Regular.ttf'),
    Barlow_500Medium: require('./assets/fonts/Barlow-Medium.ttf'),
    Barlow_600SemiBold: require('./assets/fonts/Barlow-SemiBold.ttf'),
    Barlow_700Bold: require('./assets/fonts/Barlow-Bold.ttf'),
    BarlowCondensed_600SemiBold: require('./assets/fonts/BarlowCondensed-SemiBold.ttf'),
    BarlowCondensed_700Bold: require('./assets/fonts/BarlowCondensed-Bold.ttf'),
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  return (
    // Gesture Handler's gestures (a live set swiped away) need its root around the whole app.
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AuthProvider>
          <ProfileProvider>
            <MembershipProvider>
              <NutritionGoalsProvider>
                <FoodLogProvider>
                  <AllTimeStatsProvider>
                    <AchievementsProvider>
                      <RemindersProvider>
                        <AppThemeProvider>
                          {/* An outdated build shows only Update Progresso (appUpdate). */}
                          <UpdateGate>
                            <AppShell fontsLoaded={fontsLoaded} />
                          </UpdateGate>
                          <WidgetSync />
                          <PushSync />
                          <AppleHealthSync />
                          <OuraSync />
                        </AppThemeProvider>
                      </RemindersProvider>
                    </AchievementsProvider>
                    <StatusBar style="light" />
                  </AllTimeStatsProvider>
                </FoodLogProvider>
              </NutritionGoalsProvider>
            </MembershipProvider>
          </ProfileProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** The tab bar going or coming back: a short ease, its own fade, and the page's size with it. */
const TAB_BAR_EASE = LayoutAnimation.create(260, 'easeInEaseOut', 'opacity');

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  shell: {
    flex: 1,
  },
  navigatorShell: {
    flex: 1,
  },
  // Above the persistent BottomNavBar (a normal in-flow sibling below this),
  // giving the navigator exactly the remaining space so no screen ever
  // renders underneath the bar and no screen needs its own bottom padding
  // to avoid it.
  navigatorContent: {
    flex: 1,
  },
});

export default wrapApp(App);
