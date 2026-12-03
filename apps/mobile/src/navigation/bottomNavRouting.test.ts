import { routeToBottomNavTab, showsTabBar } from './bottomNavRouting';

describe('routeToBottomNavTab', () => {
  it("maps each of the 5 tabs' own primary route to itself", () => {
    expect(routeToBottomNavTab('Feed')).toBe('feed');
    expect(routeToBottomNavTab('WorkoutHistory')).toBe('train');
    expect(routeToBottomNavTab('Nutrition')).toBe('nutrition');
    expect(routeToBottomNavTab('ProgressOverview')).toBe('progress');
    expect(routeToBottomNavTab('Profile')).toBe('you');
  });

  it("keeps a secondary/nested screen's parent section active", () => {
    expect(routeToBottomNavTab('ActiveWorkout')).toBe('train');
    expect(routeToBottomNavTab('WorkoutDetail')).toBe('train');
    expect(routeToBottomNavTab('ExerciseLibrary')).toBe('train');
    expect(routeToBottomNavTab('FoodLibrary')).toBe('nutrition');
    expect(routeToBottomNavTab('FoodSearch')).toBe('nutrition');
    expect(routeToBottomNavTab('BarcodeScanner')).toBe('nutrition');
    expect(routeToBottomNavTab('NutritionGoals')).toBe('nutrition');
    expect(routeToBottomNavTab('ProgressExerciseDetail')).toBe('progress');
    expect(routeToBottomNavTab('HealthPreview')).toBe('progress');
    expect(routeToBottomNavTab('AccountSettings')).toBe('you');
    expect(routeToBottomNavTab('SettingsPersonalInfo')).toBe('you');
    expect(routeToBottomNavTab('SettingsWorkoutPreferences')).toBe('you');
    expect(routeToBottomNavTab('SettingsNutrition')).toBe('you');
    expect(routeToBottomNavTab('SettingsNotifications')).toBe('you');
    expect(routeToBottomNavTab('SettingsAccountSecurity')).toBe('you');
    expect(routeToBottomNavTab('SettingsChangePassword')).toBe('you');
    expect(routeToBottomNavTab('SettingsSupport')).toBe('you');
  });

  it('falls back to feed for an unmapped or undefined route', () => {
    expect(routeToBottomNavTab(undefined)).toBe('feed');
    expect(routeToBottomNavTab('SomeFutureScreen')).toBe('feed');
  });
});

describe('routeToBottomNavTab -- the Trainer Workspace', () => {
  it("files a trainer page under the Trainer Workspace's own tabs", () => {
    expect(routeToBottomNavTab('TrainerClients')).toBe('clients');
    expect(routeToBottomNavTab('TrainerClientDetail')).toBe('clients');
    expect(routeToBottomNavTab('TrainerClientForm')).toBe('clients');
    expect(routeToBottomNavTab('TrainerEditClient')).toBe('clients');
    expect(routeToBottomNavTab('TrainerClaimCode')).toBe('clients');
    expect(routeToBottomNavTab('TrainerActivity')).toBe('activity');
    expect(routeToBottomNavTab('TrainerSessions')).toBe('sessions');
    expect(routeToBottomNavTab('TrainerLogWorkout')).toBe('sessions');
    expect(routeToBottomNavTab('TrainerLiveWorkout')).toBe('sessions');
  });
});

describe('showsTabBar', () => {
  it("steps the tab bar aside for every live workout -- yours, a group's, a trainer's session", () => {
    expect(showsTabBar('ActiveWorkout')).toBe(false);
    expect(showsTabBar('GroupSession')).toBe(false);
    expect(showsTabBar('TrainerLiveWorkout')).toBe(false);
  });

  it('shows it on every other page in the navigator, and none outside it', () => {
    expect(showsTabBar('Feed')).toBe(true);
    expect(showsTabBar('WorkoutDetail')).toBe(true);
    expect(showsTabBar(undefined)).toBe(false);
  });
});
