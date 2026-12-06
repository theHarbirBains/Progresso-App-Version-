import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPhoneNumber,
  IsPositive,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const USERNAME_PATTERN = /^[a-z0-9_]+$/;
const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const GENDERS = ['male', 'female', 'other', 'prefer_not_to_say'] as const;
const FITNESS_GOALS = [
  'build_muscle',
  'get_stronger',
  'lose_fat',
  'improve_fitness',
  'improve_athletic_performance',
  'maintain_fitness',
  'general_health',
  'other',
] as const;
const TRAINING_EXPERIENCES = ['beginner', 'intermediate', 'advanced'] as const;
// Which parts of the app a person uses (users.membership_tier): free, and theirs to change.
const MEMBERSHIP_TIERS = ['workouts', 'workouts_nutrition', 'everything'] as const;
// Program recommendations (supabase/migrations/20261217100000_training_preferences.sql).
const TRAINING_PRIORITIES = [
  'balanced',
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'glutes',
  'core',
] as const;
// Where they train: Full Gym or Home (Harbir's call, 2026-12-06 -- 20270119110000); Dumbbells Only
// and Bodyweight Only stay valid for the accounts (and older app versions) that send them.
const EQUIPMENT_ACCESS = ['full_gym', 'home', 'dumbbells', 'bodyweight'] as const;
// The six areas someone can leave out -- what Find My Split asks (20270111100000).
const TRAINING_EXCLUSIONS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes'] as const;
// Mirrors apps/mobile/src/nutrition/calorieEstimationInput.ts's ACTIVITY_LEVELS
// (the 5 Mifflin-St Jeor activity-multiplier tiers) -- kept as an
// independent literal list here the same way GENDERS/FITNESS_GOALS already
// are, since apps/api and apps/mobile don't share a types package.
const ACTIVITY_LEVELS = [
  'sedentary',
  'lightly_active',
  'moderately_active',
  'very_active',
  'extra_active',
] as const;
const TRAINING_STYLE_PREFERENCES = ['guided', 'build_your_own'] as const;
// How comfortable someone is planning and progressing their training -- the onboarding
// question that replaced trainingExperience and trainingStylePreference (still accepted
// from older app builds). See the rep_ranges migration.
const TRAINING_COMFORTS = [
  'still_learning',
  'knows_basics',
  'plans_and_progresses',
  'follows_method',
] as const;
const APPLE_HEALTH_PREFERENCES = ['connected', 'not_now'] as const;
const REFERRAL_SOURCES = [
  'tiktok',
  'instagram',
  'friend',
  'app_store',
  'google_search',
  'creator',
  'other',
] as const;
const AVERAGE_WORKOUT_LENGTHS = ['20_30', '30_45', '45_60', '60_plus'] as const;
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
// Dark variants only for now -- light themes are a follow-up (see the
// background_theme migration).
const BACKGROUND_THEMES = [
  'obsidian',
  'midnight',
  'forest',
  'plum',
  'starlight',
  'aurora',
  'topographic',
  'carbon',
  'particles',
] as const;

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  displayName?: string;

  /** Their last name, shown after their first (displayName) on their profile. Trimmed. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  lastName?: string;

  /**
   * A line about themselves on their profile, for anyone who opens it -- 80 characters at most.
   * Trimmed; blank (or null) clears it.
   */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsString()
  @MaxLength(80)
  bio?: string | null;

  // Lowercased before validation so "Harbir" is accepted and normalized
  // rather than rejected for not already being lowercase — Instagram-style
  // usernames are conventionally case-insensitive from the user's point of
  // view, not case-rejecting.
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase().trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  @Matches(USERNAME_PATTERN, {
    message: 'username may only contain lowercase letters, numbers, and underscores',
  })
  username?: string;

  @IsOptional()
  @IsIn(['kg', 'lb'])
  weightUnit?: 'kg' | 'lb';

  @IsOptional()
  @Matches(HEX_COLOR_PATTERN, { message: 'workoutAccentColor must be a hex color like #2F80FF' })
  workoutAccentColor?: string;

  @IsOptional()
  @Matches(HEX_COLOR_PATTERN, { message: 'nutritionAccentColor must be a hex color like #10B981' })
  nutritionAccentColor?: string;

  @IsOptional()
  @IsIn(BACKGROUND_THEMES)
  backgroundTheme?: (typeof BACKGROUND_THEMES)[number];

  // The Supabase Storage public URL for this user's uploaded avatar (see
  // AvatarBucket / ProfileScreen's upload flow) -- never a raw file upload
  // through this endpoint, only the resulting URL reference. Explicit null
  // clears it (removes the picture, reverting to the initial-letter/icon
  // fallback); omitting the field leaves it untouched, same convention as
  // every other optional field here. @IsOptional() skips IsUrl validation
  // for both undefined and null, so only an actual string value is checked.
  @IsOptional()
  @IsUrl({ require_tld: false }, { message: 'avatarUrl must be a valid URL' })
  avatarUrl?: string | null;

  // Ownership (does this split actually belong to the caller?) is enforced
  // by RLS + the workout_splits foreign key, not here -- an id for a split
  // that doesn't exist or belongs to someone else simply fails at the DB
  // layer, matching how every other cross-table reference in this app works.
  @IsOptional()
  @IsUUID()
  activeWorkoutSplitId?: string;

  @IsOptional()
  @IsIn(GENDERS)
  gender?: (typeof GENDERS)[number];

  @IsOptional()
  @IsDateString()
  birthday?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  weightValue?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  heightValue?: number;

  @IsOptional()
  @IsIn(['cm', 'ft_in'])
  heightUnit?: 'cm' | 'ft_in';

  @IsOptional()
  @IsIn(FITNESS_GOALS)
  fitnessGoal?: (typeof FITNESS_GOALS)[number];

  /** Up to three goals, in the order picked. Replaces fitnessGoal, which older versions send. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsIn(FITNESS_GOALS, { each: true })
  fitnessGoals?: (typeof FITNESS_GOALS)[number][];

  @IsOptional()
  @IsIn(MEMBERSHIP_TIERS)
  membershipTier?: (typeof MEMBERSHIP_TIERS)[number];

  @IsOptional()
  @IsIn(TRAINING_EXPERIENCES)
  trainingExperience?: (typeof TRAINING_EXPERIENCES)[number];

  @IsOptional()
  @IsIn(ACTIVITY_LEVELS)
  activityLevel?: (typeof ACTIVITY_LEVELS)[number];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  workoutFrequencyDays?: number;

  @IsOptional()
  @IsIn(TRAINING_STYLE_PREFERENCES)
  trainingStylePreference?: (typeof TRAINING_STYLE_PREFERENCES)[number];

  @IsOptional()
  @IsIn(TRAINING_COMFORTS)
  trainingComfort?: (typeof TRAINING_COMFORTS)[number];

  // The rep range every exercise is trained to. The database also checks the bottom stays
  // below the top, which covers changing just one end (UsersService.updateProfile).
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(49)
  repRangeMin?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(50)
  repRangeMax?: number;

  /** Whether the live workout suggests when to go heavier or make an exercise harder. */
  @IsOptional()
  @IsBoolean()
  progressionCuesEnabled?: boolean;

  /** What they want to prioritize in the gym: up to three areas, or Balanced Development alone
   * (the database checks that, and that none is one of trainingExclusions). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsIn(TRAINING_PRIORITIES, { each: true })
  trainingPriorities?: (typeof TRAINING_PRIORITIES)[number][];

  /** Where they train. */
  @IsOptional()
  @IsIn(EQUIPMENT_ACCESS)
  equipmentAccess?: (typeof EQUIPMENT_ACCESS)[number];

  /** The muscle groups they don't care about (would rather not train directly): any of six. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TRAINING_EXCLUSIONS.length)
  @ArrayUnique()
  @IsIn(TRAINING_EXCLUSIONS, { each: true })
  trainingExclusions?: (typeof TRAINING_EXCLUSIONS)[number][];

  /** Social push notifications, each on unless turned off. */
  @IsOptional()
  @IsBoolean()
  notifyFollows?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyLikes?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyComments?: boolean;

  /** A trainer's pushes about their clients (Client Activity), on unless turned off. */
  @IsOptional()
  @IsBoolean()
  notifyClients?: boolean;

  /** Whether people with this person's email in their contacts can find them. */
  @IsOptional()
  @IsBoolean()
  findableByEmail?: boolean;

  /**
   * Their phone number in E.164 form (+16045551234), worked out on the phone from what they
   * typed and their country -- a real number for its country, never confirmed by text. Asked for
   * at sign-up; it can be changed, never cleared.
   */
  // Only when sent -- and never null: a number can be changed, not taken away.
  @ValidateIf((dto: UpdateUserDto) => dto.phoneNumber !== undefined)
  @IsString()
  @Matches(/^\+[1-9]\d{6,14}$/)
  @IsPhoneNumber()
  phoneNumber?: string;

  /** Whether people with this person's phone number in their contacts can find them. */
  @IsOptional()
  @IsBoolean()
  findableByPhone?: boolean;

  /** Settings > Account & Security > Privacy: show my rank on my profile. */
  @IsOptional()
  @IsBoolean()
  showRank?: boolean;

  /**
   * Edit Profile > Title: the achievement whose name shows under theirs, or null for none. The
   * database takes only one they've earned, and a public one (20270104100000).
   */
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,48}$/)
  profileTitle?: string | null;

  /** What they have at home (onboarding, Settings > Workout Preferences): for home programs.
   * No Equipment ('bodyweight') is an answer of its own -- the database refuses it with others. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsIn(
    [
      'bodyweight',
      'dumbbells',
      'adjustable_dumbbells',
      'barbell',
      'bench',
      'resistance_bands',
      'pull_up_bar',
      'cable_machine',
      'home_gym',
      'other',
    ],
    { each: true },
  )
  homeEquipment?: string[];

  /** Settings > Notifications > Social: a workout invite, and the answer to one sent. */
  @IsOptional()
  @IsBoolean()
  notifyGroupInvites?: boolean;

  /** Settings > Notifications > Social: one of their follow requests accepted. */
  @IsOptional()
  @IsBoolean()
  notifyFollowAccepted?: boolean;

  /** Settings > Account & Security > Privacy: a private profile (the default) or a public one. */
  @IsOptional()
  @IsIn(['private', 'public'])
  profileVisibility?: 'private' | 'public';

  @IsOptional()
  @IsBoolean()
  emailOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  pushNotificationsOptIn?: boolean;

  @IsOptional()
  @IsIn(APPLE_HEALTH_PREFERENCES)
  appleHealthPreference?: (typeof APPLE_HEALTH_PREFERENCES)[number];

  // Set by the onboarding completion screen only, via a dedicated
  // "complete onboarding" write -- see UsersService.updateProfile. Not
  // meant to be set to an arbitrary value by the client; a boolean toggle
  // (rather than accepting a caller-supplied timestamp) keeps this
  // impossible to spoof to an unintended date.
  @IsOptional()
  @IsBoolean()
  onboardingCompleted?: boolean;

  @IsOptional()
  @IsIn(REFERRAL_SOURCES)
  referralSource?: (typeof REFERRAL_SOURCES)[number];

  @IsOptional()
  @Matches(COUNTRY_CODE_PATTERN, { message: 'country must be an ISO 3166-1 alpha-2 code' })
  country?: string;

  @IsOptional()
  @IsIn(AVERAGE_WORKOUT_LENGTHS)
  averageWorkoutLength?: (typeof AVERAGE_WORKOUT_LENGTHS)[number];
}
