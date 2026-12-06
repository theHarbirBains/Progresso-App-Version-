import type { MeasurementType } from '../exercises/movementTypes';
import { request } from './apiClient';
import type { FriendsFeedPage } from './feedApi';
import type { FollowSearchResult, FollowStatus, FollowUser } from './followsApi';
import type { CardioValues } from '../cardio/cardioActivities';

// Profiles, follower lists, finding friends from contacts, a followed person's workout, and
// likes and comments -- see apps/api/src/social. All through the API: they read other people's
// data, which only the server may decide to show (follows accepted, blocks either way).

/** An exercise as a profile shows it: what it is, which machine, and what its sets record. */
export interface ExerciseSummary {
  exerciseId: string;
  exerciseName: string;
  photoUrl: string | null;
  gym: string | null;
  grip: string | null;
  attachment: string | null;
  measurementType: MeasurementType;
}

/**
 * An exercise they've done, with its best set: the heaviest (weightKg x reps) for weights, the
 * most reps for bodyweight, the longest (durationSeconds) for timed.
 */
export interface ExerciseBest extends ExerciseSummary {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  performedAt: string;
  /** How many workouts it's in. */
  workouts: number;
  lastPerformedAt: string;
}

/** A workout's top set on one exercise. */
export interface TopSet {
  workoutId: string;
  performedAt: string;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
}

/** One exercise of theirs: each workout's top set, newest first, and the records they hold. */
export interface PersonExercise {
  exercise: ExerciseSummary;
  topSets: TopSet[];
  /** The heaviest at each rep count from 2 up, fewest reps first. */
  repPRs: { reps: number; weightKg: number; achievedAt: string }[];
  /** True 1RM: only ever a logged single. */
  oneRepMax: { weightKg: number; achievedAt: string } | null;
  mostReps: { reps: number; achievedAt: string } | null;
  longest: { durationSeconds: number; achievedAt: string } | null;
}

export interface ProfileStats {
  /** Finished workouts in all, and in the last 30 days. */
  workouts: number;
  lastThirtyDays: number;
  /** Everything lifted: each finished weighted set's weight x reps. */
  totalVolumeKg: number;
  /** Rep-count PRs and true 1RMs held now. */
  prCount: number;
  /** The most workouts finished in one calendar month. */
  bestMonthWorkouts: number;
}

/** A person's workout figures for Stats: yours worked out on the phone, a friend's by the API. */
export interface ProfileTraining {
  /** This week, from Monday: workouts, working sets and volume (kg). */
  thisWeek: { workouts: number; sets: number; volumeKg: number };
  /** Every working set -- never a warm-up, a drop being part of its set. */
  totalSets: number;
  /** Time trained: each workout start to finish, or with cardio its total. */
  totalMinutes: number;
  /** The most-trained muscle groups, most first, each with its working sets. */
  muscleGroups: { group: string; sets: number }[];
  /**
   * Their busiest month (YYYY-MM, in their own time zone; the latest on a tie) and how many
   * workouts -- from the API only, null with none, absent from an API before it.
   */
  bestMonth?: { month: string; workouts: number } | null;
}

/** One lift of a profile's trophy case. */
export type TrophyLiftKey = 'squat' | 'bench' | 'deadlift';

/** A 1RM as its owner typed it in Edit Profile (social/trophyLifts.ts), in kilograms. */
export interface TrophyLift {
  lift: TrophyLiftKey;
  weightKg: number;
  /**
   * Where its owner put it on the podium (20270119100000): 1 the top step in the middle, 2 left,
   * 3 right; null or absent, the places left by weight.
   */
  place?: 1 | 2 | 3 | null;
}

export interface PersonProfile {
  user: FollowUser;
  isSelf: boolean;
  /** Your follow of them. */
  followStatus: FollowStatus;
  /** Their accepted follow of you. */
  followsYou: boolean;
  /** Their request to follow you, waiting for your answer. */
  requestId: string | null;
  /** Their profile is public: everyone sees it as a follower would, and following needs no
   * request. Absent from an API from before profiles could be public. */
  isPublic?: boolean;
  followerCount: number;
  followingCount: number;
  /** Their last name, after their first (user.displayName) -- null with none. */
  lastName: string | null;
  /**
   * The Beta Tester badge: they had Progresso before it was released -- shown on every profile, a
   * private one too. Absent from an API from before it.
   */
  betaTester?: boolean;
  /**
   * The Creator of Progresso badge, in place of Beta Tester: the one who made it. Absent from an
   * API from before it.
   */
  creator?: boolean;
  /**
   * The title under their name: an achievement they've earned and picked (Edit Profile > Title).
   * Null with none, or while you can't see their achievements; absent from an API from before it.
   */
  title?: string | null;
  /** A line about themselves -- null with none, or while their profile is private to you. */
  bio: string | null;
  /** The people you follow who follow them too: how many, and up to 50 of them. */
  mutuals: { count: number; people: FollowUser[] };
  /** Whether you can see their workouts, stats and lifts: yours, or they accepted your follow. */
  canSeeActivity: boolean;
  stats: ProfileStats | null;
  /**
   * What their Stats tab shows -- this week, all time and their most-trained muscle groups, as your
   * own app works yours out (social/TrainingFigures.tsx). Null when hidden or it couldn't be read;
   * absent from an API from before it.
   */
  training?: ProfileTraining | null;
  /**
   * Their trophy case: the 1RMs they typed in Edit Profile, in a meet's order -- once their
   * activity can be seen (null otherwise). Absent from an API from before it.
   */
  trophies?: TrophyLift[] | null;
  /** Every exercise they've done, with its best set, the most-done first. */
  exercises: ExerciseBest[] | null;
  /** Their lifetime AP -- null when they hide their rank (never on your own). */
  rank: { points: number; awards: number } | null;
  /** The achievements they've earned, the latest first -- once their follow is accepted. */
  achievements: EarnedAchievement[] | null;
  /**
   * Their montage, in their order -- yours, or once their follow is accepted (null otherwise).
   * Missing from an API from before montages.
   */
  montage?: MontageItem[] | null;
}

/** One photo or video of a profile montage, with a link that works for an hour. */
export interface MontageItem {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  width: number | null;
  height: number | null;
  /** A video's length; null for a photo. */
  durationSeconds: number | null;
  /**
   * Where its owner placed a photo in its panel (montage/montageFrame.ts); null -- or missing,
   * from an API from before framing -- for the automatic framing, and for a video.
   */
  frame?: MontageFrame | null;
}

/**
 * A photo's place in its montage panel: the point of the photo at the panel's middle (0-1, across
 * and down) and how far it's zoomed in past just filling the panel (1-4).
 */
export interface MontageFrame {
  x: number;
  y: number;
  zoom: number;
}

/** An achievement someone's earned, as their profile lists it -- never a nutrition one. */
export interface EarnedAchievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  kind: 'single' | 'levels';
  /** The level reached, out of how many there are (1 of 1 for a single unlock). */
  level: number;
  levels: number;
  /** The AP every level reached has brought. */
  ap: number;
  firstAwardedAt: string;
  lastAwardedAt: string;
}

export function getPersonProfile(accessToken: string, personId: string): Promise<PersonProfile> {
  return request<PersonProfile>(`/api/v1/people/${encodeURIComponent(personId)}`, accessToken);
}

/** One exercise of theirs: its top set from each workout, and the records they hold on it. */
export function getPersonExercise(
  accessToken: string,
  personId: string,
  exerciseId: string,
): Promise<PersonExercise> {
  return request<PersonExercise>(
    `/api/v1/people/${encodeURIComponent(personId)}/exercises/${encodeURIComponent(exerciseId)}`,
    accessToken,
  );
}

/** A page of their finished workouts, as the Friends feed shows them. */
export function getPersonWorkouts(
  accessToken: string,
  personId: string,
  page = 0,
): Promise<FriendsFeedPage> {
  return request<FriendsFeedPage>(
    `/api/v1/people/${encodeURIComponent(personId)}/workouts?page=${page}`,
    accessToken,
  );
}

export function listPersonFollowers(
  accessToken: string,
  personId: string,
): Promise<FollowSearchResult[]> {
  return request<FollowSearchResult[]>(
    `/api/v1/people/${encodeURIComponent(personId)}/followers`,
    accessToken,
  );
}

export function listPersonFollowing(
  accessToken: string,
  personId: string,
): Promise<FollowSearchResult[]> {
  return request<FollowSearchResult[]>(
    `/api/v1/people/${encodeURIComponent(personId)}/following`,
    accessToken,
  );
}

/** The people on Progresso with one of these hashed contact emails or phone numbers (social/contactHashes.ts). */
export function matchContacts(
  accessToken: string,
  emailHashes: string[],
  phoneHashes: string[],
): Promise<FollowSearchResult[]> {
  return request<FollowSearchResult[]>('/api/v1/people/contacts', accessToken, {
    method: 'POST',
    body: JSON.stringify({ hashes: emailHashes, phoneHashes }),
  });
}

export interface FriendWorkoutSet {
  id: string;
  setIndex: number;
  side: 'left' | 'right' | null;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  completedAt: string | null;
  /** A warm-up: shown, marked W, counted toward nothing (older servers leave it out). */
  isWarmup?: boolean;
  /** A drop set: part of the working set before it, shown under it (older servers leave it out). */
  isDrop?: boolean;
}

/** A followed person's finished workout, to read. */
export interface FriendWorkout {
  id: string;
  name: string;
  performedAt: string;
  completedAt: string | null;
  author: FollowUser;
  exercises: {
    id: string;
    exerciseId: string;
    exerciseName: string;
    muscleGroup: string;
    movementType: string;
    measurementType: string;
    photoUrl: string | null;
    gym: string | null;
    grip: string | null;
    attachment: string | null;
    orderIndex: number;
    sets: FriendWorkoutSet[];
    /**
     * Its top set, picked by the server in the author's rep range (their ranges are theirs);
     * absent from an API from before, when the app works it out as the heaviest.
     */
    topSetId?: string | null;
  }[];
  /** Its cardio, in the order added. Absent from an API before cardio. */
  cardio?: (CardioValues & { id: string; afterStrength: boolean })[];
  /** When its strength part ended, for cardio after it. */
  strengthEndedAt?: string | null;
  /** The group workout it was part of (absent from an API from before, null when it wasn't
   * one): everyone who trained in it, each with their workout's id only where you may open it. */
  group?: FriendWorkoutGroup | null;
}

export interface FriendWorkoutGroup {
  id: string;
  name: string;
  participants: {
    user: FollowUser;
    /** The workout this is. */
    isAuthor: boolean;
    canSeeWorkout: boolean;
    workoutId: string | null;
  }[];
}

export function getFriendWorkout(accessToken: string, workoutId: string): Promise<FriendWorkout> {
  return request<FriendWorkout>(`/api/v1/workouts/${encodeURIComponent(workoutId)}`, accessToken);
}

export interface WorkoutComment {
  id: string;
  workoutId: string;
  user: FollowUser;
  body: string;
  createdAt: string;
  /** You wrote it, or it's on your workout. */
  canDelete: boolean;
}

export interface WorkoutSocial {
  likeCount: number;
  likedByMe: boolean;
  likers: FollowUser[];
  comments: WorkoutComment[];
}

export interface SocialSummary {
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
}

export function getWorkoutSocial(accessToken: string, workoutId: string): Promise<WorkoutSocial> {
  return request<WorkoutSocial>(
    `/api/v1/workouts/${encodeURIComponent(workoutId)}/social`,
    accessToken,
  );
}

/** Likes and comments on each of these workouts you can see (others are left out). */
export function getSocialSummary(
  accessToken: string,
  workoutIds: string[],
): Promise<Record<string, SocialSummary>> {
  return request<Record<string, SocialSummary>>('/api/v1/workouts/social-summary', accessToken, {
    method: 'POST',
    body: JSON.stringify({ workoutIds }),
  });
}

export function likeWorkout(accessToken: string, workoutId: string): Promise<null> {
  return request<null>(`/api/v1/workouts/${encodeURIComponent(workoutId)}/like`, accessToken, {
    method: 'PUT',
  });
}

export function unlikeWorkout(accessToken: string, workoutId: string): Promise<null> {
  return request<null>(`/api/v1/workouts/${encodeURIComponent(workoutId)}/like`, accessToken, {
    method: 'DELETE',
  });
}

export function postComment(
  accessToken: string,
  workoutId: string,
  body: string,
): Promise<WorkoutComment> {
  return request<WorkoutComment>(
    `/api/v1/workouts/${encodeURIComponent(workoutId)}/comments`,
    accessToken,
    { method: 'POST', body: JSON.stringify({ body }) },
  );
}

export function deleteComment(accessToken: string, commentId: string): Promise<null> {
  return request<null>(`/api/v1/workouts/comments/${encodeURIComponent(commentId)}`, accessToken, {
    method: 'DELETE',
  });
}

/** What a friends leaderboard ranks by: lifetime AP (Rank), weight lifted, sets, workouts or one muscle group's sets. */
export type LeaderboardMetric = 'ap' | 'volume' | 'sets' | 'workouts' | 'muscle';
/** The workout boards' window -- Rank is always lifetime. */
export type LeaderboardPeriod = 'month' | 'all';

export interface LeaderboardEntry {
  /** Their place, from 1 -- a tie shares it. */
  place: number;
  user: FollowUser;
  /** AP, kilograms lifted, sets or workouts. */
  value: number;
  isYou: boolean;
}

export interface Leaderboard {
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
  muscle: string | null;
  entries: LeaderboardEntry[];
}

/** The friends leaderboard: you and the people you follow, ranked (GET /leaderboard). */
export function getLeaderboard(
  accessToken: string,
  query: { metric: LeaderboardMetric; period: LeaderboardPeriod; muscle?: string | null },
): Promise<Leaderboard> {
  const params = [
    `metric=${encodeURIComponent(query.metric)}`,
    `period=${encodeURIComponent(query.period)}`,
    ...(query.metric === 'muscle' && query.muscle
      ? [`muscle=${encodeURIComponent(query.muscle)}`]
      : []),
  ];
  return request<Leaderboard>(`/api/v1/leaderboard?${params.join('&')}`, accessToken);
}
