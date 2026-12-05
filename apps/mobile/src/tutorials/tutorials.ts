/**
 * The first-time tutorials (Harbir's call, 2026-12-03): a short one for each tab and the live
 * workout, offered the first time it's opened -- never one tour of the whole app. Each step points
 * at something on its page (a `TutorialTarget` with the step's `target`) and says in a line what
 * it's for. A step whose target isn't on the page (no steps on this phone, nothing logged yet,
 * below the fold) is left out, so a tutorial only ever shows what's there. Every line is what the
 * app does -- and nothing about food without Nutrition in the membership (`text` sees it).
 */

export type TutorialKey = 'feed' | 'workouts' | 'nutrition' | 'progress' | 'you' | 'liveWorkout';

/** What a step's words may depend on. */
export interface TutorialContext {
  nutrition: boolean;
}

export interface TutorialStep {
  /** The `TutorialTarget` it points at. Two steps may share one. */
  target: string;
  title: string;
  text: string | ((context: TutorialContext) => string);
}

export interface Tutorial {
  /** Where it is, for the offer: "Take a quick tour of Progress?" */
  place: string;
  steps: TutorialStep[];
}

export const TUTORIALS: Record<TutorialKey, Tutorial> = {
  feed: {
    place: 'Feed',
    steps: [
      {
        target: 'feed.next',
        title: 'Up Next',
        text: 'Your next workout: the next day of your split, with what you lifted last time. Start Workout begins it.',
      },
      {
        target: 'feed.activity',
        title: 'Activity',
        text: 'Every workout you and the people you follow finish, with likes and comments.',
      },
      {
        target: 'feed.quick',
        title: 'Quick Start',
        text: ({ nutrition }) =>
          nutrition ? 'Start a workout or log food in a tap.' : 'Start a workout in a tap.',
      },
      {
        target: 'feed.notifications',
        title: 'Notifications',
        text: 'Follow requests, likes, comments and workout invites.',
      },
      {
        target: 'feed.menu',
        title: 'The Menu',
        text: 'Everything else: Log a Past Workout, Achievements, Workout Splits, the Exercise Library, Find People and Settings.',
      },
    ],
  },
  workouts: {
    place: 'Workouts',
    steps: [
      {
        target: 'workouts.next',
        title: 'Next Workout',
        text: "The next day of your split, once you've chosen one. A missed workout never skips a day.",
      },
      {
        target: 'workouts.calendar',
        title: 'Your Month',
        text: 'Each day you trained is lit. Tap a day to see its workout, or swipe to another month.',
      },
      {
        target: 'workouts.recent',
        title: 'Recent Workouts',
        text: 'Every workout you finish, newest first. Filter by muscle, or open one to see or edit it.',
      },
      {
        target: 'workouts.menu',
        title: 'More for Training',
        text: 'Log a Past Workout, Workout Splits and the Exercise Library are in the menu.',
      },
    ],
  },
  nutrition: {
    place: 'Nutrition',
    steps: [
      {
        target: 'nutrition.day',
        title: 'Any Day',
        text: 'Swipe the page to another day: one before today, or ahead to plan.',
      },
      {
        target: 'nutrition.calories',
        title: 'Calories Left',
        text: "What's left of the day's calories, and what you've eaten. Edit Targets changes them.",
      },
      {
        target: 'nutrition.log',
        title: 'Log Food',
        text: 'Scan a barcode, search, describe it, or enter it quickly. The Food Library has your foods and meals.',
      },
      {
        target: 'nutrition.foods',
        title: "The Day's Foods",
        text: 'Everything logged for the day. Tap one to change it.',
      },
      {
        target: 'nutrition.week',
        title: 'Your Week',
        text: 'The week against your daily target. Tap it for each day.',
      },
    ],
  },
  progress: {
    place: 'Progress',
    steps: [
      {
        target: 'progress.tabs',
        title: 'Your Progress',
        text: 'Each tab is one side of your training. Tap one to switch.',
      },
      {
        target: 'progress.map',
        title: 'Muscle Heat Map',
        text: 'Days since you last trained each muscle: red today or yesterday, yellow 2 days ago, then fresh.',
      },
      {
        target: 'progress.period',
        title: '7, 30 or 90 Days',
        text: 'How far back the stats under the heat map look.',
      },
    ],
  },
  you: {
    place: 'your profile',
    steps: [
      {
        target: 'you.photo',
        title: 'Your Photo',
        text: 'Tap to see it full size. Change it in Edit Profile, from the ··· at the top.',
      },
      {
        target: 'you.rank',
        title: 'Your Rank',
        text: 'Earned with Achievement Points. Tap it to see every rank.',
      },
      {
        target: 'you.tabs',
        title: 'Your Profile',
        text: 'Your stats, workouts, PRs and achievements, as the people who follow you see them.',
      },
      {
        target: 'you.more',
        title: 'Edit or Share',
        text: 'Edit your profile, or share it.',
      },
      {
        target: 'you.menu',
        title: 'The Menu',
        text: 'Find People, Settings and more.',
      },
    ],
  },
  liveWorkout: {
    place: 'the live workout',
    steps: [
      {
        target: 'live.bar',
        title: 'Your Workout',
        text: 'The clock, and the sets done so far.',
      },
      {
        target: 'live.pages',
        title: 'Lifting and Cardio',
        text: 'Swipe or tap between them: one workout holds both.',
      },
      {
        target: 'live.exercise',
        title: 'Log as You Go',
        text: "Each set saves as you type. Last time's set shows faint beside it: tap it to copy it in.",
      },
      {
        target: 'live.exercise',
        title: 'Warm-ups and Removing',
        text: "Tap a set's number to mark it a warm-up. Swipe a set left to remove it.",
      },
      {
        target: 'live.add',
        title: 'Add Exercise',
        text: 'What you did last time first, or the whole library.',
      },
      {
        target: 'live.finish',
        title: 'Finish',
        text: 'Saves the workout. A set left empty is asked about first.',
      },
    ],
  },
};

/** A step's words, for this person. */
export function stepText(step: TutorialStep, context: TutorialContext): string {
  return typeof step.text === 'function' ? step.text(context) : step.text;
}
