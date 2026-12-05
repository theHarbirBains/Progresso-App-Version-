import type { BottomNavDestination } from '../design/BottomNavBar';
import type { RootStackParamList } from './types';

/**
 * Which of the persistent bottom nav's tabs a given route belongs to -- the
 * five personal ones, or the Trainer Workspace's three --
 * so a secondary/nested screen (e.g. ActiveWorkout, AccountSettings) keeps
 * its parent section's tab highlighted instead of showing no selection.
 * Feed is the landing screen and the fallback for anything unlisted.
 * Onboarding is deliberately absent: it never shows the bottom nav at all
 * (see App.tsx).
 */
const ROUTE_TABS: Partial<Record<keyof RootStackParamList, BottomNavDestination | null>> = {
  Feed: 'feed',
  ExerciseLibrary: 'train',
  WorkoutHistory: 'train',
  WorkoutDetail: 'train',
  ShareWorkout: 'train',
  NewWorkout: 'train',
  LogPastWorkout: 'train',
  ActiveWorkout: 'train',
  WorkoutSplits: 'train',
  FindSplit: 'train',
  BrowseSplits: 'train',
  WorkoutSplitView: 'train',
  SplitDayPlan: 'train',
  WorkoutSplitForm: 'train',
  ChooseWorkoutSplit: 'train',
  WorkoutPrograms: 'train',
  ProgramDetail: 'train',
  ProgramExercise: 'train',
  ProgramGuidance: 'train',
  ProgramVariations: 'train',
  ProgramAdded: 'train',
  Nutrition: 'nutrition',
  DayFoods: 'nutrition',
  FoodLibrary: 'nutrition',
  FoodSearch: 'nutrition',
  BarcodeScanner: 'nutrition',
  QuickFoodEntry: 'nutrition',
  NutritionGoals: 'nutrition',
  CalorieEstimation: 'nutrition',
  Micronutrients: 'nutrition',
  NutrientDetail: 'nutrition',
  ProgressOverview: 'progress',
  ProgressExerciseDetail: 'progress',
  HealthPreview: 'progress',
  AppleHealthConnect: 'progress',
  AccountSettings: 'you',
  SettingsPersonalInfo: 'you',
  ProfileMontage: 'you',
  ProfileMontageFrame: 'you',
  SettingsWorkoutPreferences: 'you',
  RepRangeExceptions: 'you',
  SettingsNutrition: 'you',
  SettingsNotifications: 'you',
  SettingsAppearance: 'you',
  SettingsAccountSecurity: 'you',
  SettingsChangePassword: 'you',
  SettingsBlockedPeople: 'you',
  SettingsSupport: 'you',
  Feedback: 'you',
  FeedbackForm: 'you',
  FeedbackDetail: 'you',
  AdminFeedbackInbox: 'you',
  AdminFeedbackReview: 'you',
  Profile: 'you',
  Achievements: 'you',
  RankProgression: 'you',
  // The Trainer Workspace's pages, under its own three tabs.
  TrainerClients: 'clients',
  TrainerClientDetail: 'clients',
  TrainerClientRepRanges: 'clients',
  TrainerClientForm: 'clients',
  TrainerEditClient: 'clients',
  TrainerClaimCode: 'clients',
  TrainerActivity: 'activity',
  TrainerSessions: 'sessions',
  TrainerGroupStart: 'sessions',
  TrainerLogWorkout: 'sessions',
  TrainerLiveWorkout: 'sessions',
};

export function routeToBottomNavTab(routeName: string | undefined): BottomNavDestination | null {
  if (routeName && routeName in ROUTE_TABS) {
    return ROUTE_TABS[routeName as keyof RootStackParamList] ?? null;
  }
  return 'feed';
}

// The live workouts -- yours, a group's, a trainer's session with a client: the tab bar steps aside
// for them, so the screen is the sets and nothing else (Meet Day).
const LIVE_WORKOUT_ROUTES: ReadonlySet<string> = new Set([
  'ActiveWorkout',
  'GroupSession',
  'TrainerLiveWorkout',
]);

/** Whether the tab bar shows on this page: on every page in the navigator but a live workout. */
export function showsTabBar(routeName: string | undefined): boolean {
  return routeName !== undefined && !LIVE_WORKOUT_ROUTES.has(routeName);
}
