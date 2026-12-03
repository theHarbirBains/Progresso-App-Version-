import type { Feather } from '@expo/vector-icons';
import type { RootStackParamList } from './types';

/** A route that can be opened with no params at all: the only kind a menu row can open. */
type NoParamRoute = {
  [K in keyof RootStackParamList]: undefined extends RootStackParamList[K] ? K : never;
}[keyof RootStackParamList];

export type AppMenuRoute = NoParamRoute;

export interface AppMenuItem {
  route: AppMenuRoute;
  label: string;
  icon: keyof typeof Feather.glyphMap;
}

/** A group of the menu's rows: a little more room between one group and the next, no heading. */
export interface AppMenuSection {
  key: 'training' | 'nutrition' | 'social' | 'settings' | 'trainer';
  items: AppMenuItem[];
}

/**
 * The side menu (design/SideMenu.tsx), back at Harbir's request (2026-12-03, after it went on
 * 2026-12-02): everything it held before, and only here -- the pages that took its
 * destinations in while it was gone no longer carry them, so nothing is doubled up. One list,
 * the same from whichever page opens it. Every row is a real, registered screen. Workouts and
 * Progress aren't in it: they're tabs of their own (Harbir's call, 2026-12-03).
 */
export const APP_MENU_SECTIONS: AppMenuSection[] = [
  {
    key: 'training',
    items: [
      { route: 'LogPastWorkout', label: 'Log a Past Workout', icon: 'edit-3' },
      { route: 'Achievements', label: 'Achievements', icon: 'award' },
      { route: 'Leaderboard', label: 'Leaderboard', icon: 'bar-chart' },
      { route: 'WorkoutSplits', label: 'Workout Splits', icon: 'layers' },
      { route: 'ExerciseLibrary', label: 'Exercise Library', icon: 'list' },
    ],
  },
  {
    key: 'nutrition',
    items: [
      { route: 'FoodLibrary', label: 'Food Library', icon: 'pie-chart' },
      { route: 'NutritionGoals', label: 'Nutrition Goals', icon: 'target' },
      { route: 'NutritionHistory', label: 'Nutrition History', icon: 'clock' },
    ],
  },
  {
    key: 'social',
    items: [
      { route: 'FindPeople', label: 'Find People', icon: 'user-plus' },
      // Everyone sees this: requests from trainers, and who can log for them.
      { route: 'TrainerAccess', label: 'Trainer Access', icon: 'user-check' },
    ],
  },
  {
    key: 'settings',
    items: [{ route: 'AccountSettings', label: 'Settings', icon: 'settings' }],
  },
];

/**
 * The menu for this person: Nutrition's rows only when their membership includes it (without it,
 * the Nutrition tab says what it's part of and how to change membership).
 */
export function appMenuSectionsFor(includesNutrition: boolean): AppMenuSection[] {
  return includesNutrition
    ? APP_MENU_SECTIONS
    : APP_MENU_SECTIONS.filter((section) => section.key !== 'nutrition');
}

/**
 * The menu while a trainer is in their Trainer Workspace (workspace/WorkspaceContext.tsx): its
 * three tabs' pages and adding a client. Their own app is a switch away, at the top of each page.
 */
export const TRAINER_MENU_SECTIONS: AppMenuSection[] = [
  {
    key: 'trainer',
    items: [
      { route: 'TrainerClients', label: 'Clients', icon: 'users' },
      { route: 'TrainerActivity', label: 'Activity', icon: 'activity' },
      { route: 'TrainerSessions', label: 'Sessions', icon: 'clock' },
      { route: 'TrainerClientForm', label: 'Add Client', icon: 'user-plus' },
    ],
  },
];
