import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import type { UpdateUserDto } from './dto/update-user.dto';

export interface UserProfile {
  weightUnit: 'kg' | 'lb';
  /** Their first name. */
  displayName: string | null;
  /** Their last name, shown after it on their profile (null for anyone who hasn't added one). */
  lastName: string | null;
  /** A line about themselves on their profile (null with none). */
  bio: string | null;
  username: string | null;
  workoutAccentColor: string | null;
  nutritionAccentColor: string | null;
  backgroundTheme: string | null;
  avatarUrl: string | null;
  activeWorkoutSplitId: string | null;
  gender: string | null;
  birthday: string | null;
  weightValue: number | null;
  heightValue: number | null;
  heightUnit: 'cm' | 'ft_in';
  fitnessGoal: string | null;
  fitnessGoals: string[];
  membershipTier: 'workouts' | 'workouts_nutrition' | 'everything';
  trainingExperience: string | null;
  workoutFrequencyDays: number | null;
  activityLevel: string | null;
  trainingStylePreference: string | null;
  emailOptIn: boolean | null;
  pushNotificationsOptIn: boolean | null;
  appleHealthPreference: string | null;
  onboardingCompletedAt: string | null;
  referralSource: string | null;
  country: string | null;
  averageWorkoutLength: string | null;
  trainingComfort: string | null;
  repRangeMin: number;
  repRangeMax: number;
  progressionCuesEnabled: boolean;
  /** Up to three areas to prioritize in the gym (or Balanced Development alone). */
  trainingPriorities: string[];
  /** Where they train: full_gym, dumbbells or bodyweight. */
  equipmentAccess: string | null;
  /** What they'd rather not train directly. */
  trainingExclusions: string[];
  /** Push for social activity: follow requests and accepts, likes, comments. */
  notifyFollows: boolean;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyClients: boolean;
  /** Whether people with this person's email in their contacts can find them. */
  findableByEmail: boolean;
  /** Their phone number (E.164) -- only ever their own; null for an account from before it was asked. */
  phoneNumber: string | null;
  /** Whether people with their phone number in their contacts can find them. */
  findableByPhone: boolean;
  /** Whether people who open their profile see their achievement rank (and its frame). */
  showRank: boolean;
  /** The achievement whose name shows under theirs as a title, or null for none. */
  profileTitle: string | null;
  /** Who sees their profile's training: accepted followers (private, the default) or every
   * signed-in user (public). */
  profileVisibility: 'private' | 'public';
  /** Whether a workout invite, and the answer to one they sent, is pushed to them. */
  notifyGroupInvites: boolean;
  /** Whether one of their follow requests being accepted is pushed to them. */
  notifyFollowAccepted: boolean;
  /** The equipment they have at home, for home programs; empty when not answered. */
  homeEquipment: string[];
}

const USERNAME_UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

const PROFILE_COLUMNS =
  'weight_unit, display_name, last_name, username, workout_accent_color, nutrition_accent_color, ' +
  'background_theme, avatar_url, active_workout_split_id, gender, birthday, weight_value, ' +
  'height_value, height_unit, fitness_goal, training_experience, workout_frequency_days, ' +
  'training_style_preference, email_opt_in, push_notifications_opt_in, ' +
  'apple_health_preference, onboarding_completed_at, activity_level, ' +
  'referral_source, country, average_workout_length, training_comfort, rep_range_min, ' +
  'rep_range_max, progression_cues_enabled, fitness_goals, membership_tier, ' +
  'notify_follows, notify_likes, notify_comments, notify_clients, findable_by_email, bio, show_rank, ' +
  'phone_e164, findable_by_phone, training_priorities, equipment_access, training_exclusions, ' +
  'profile_visibility, notify_group_invites, notify_follow_accepted, home_equipment, ' +
  'profile_title';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toProfile(data: any): UserProfile {
  return {
    weightUnit: data.weight_unit,
    displayName: data.display_name,
    lastName: data.last_name,
    bio: data.bio,
    username: data.username,
    workoutAccentColor: data.workout_accent_color,
    nutritionAccentColor: data.nutrition_accent_color,
    backgroundTheme: data.background_theme,
    avatarUrl: data.avatar_url,
    activeWorkoutSplitId: data.active_workout_split_id,
    gender: data.gender,
    birthday: data.birthday,
    weightValue: data.weight_value,
    heightValue: data.height_value,
    heightUnit: data.height_unit,
    fitnessGoal: data.fitness_goal,
    fitnessGoals: data.fitness_goals,
    membershipTier: data.membership_tier,
    trainingExperience: data.training_experience,
    workoutFrequencyDays: data.workout_frequency_days,
    activityLevel: data.activity_level,
    trainingStylePreference: data.training_style_preference,
    emailOptIn: data.email_opt_in,
    pushNotificationsOptIn: data.push_notifications_opt_in,
    appleHealthPreference: data.apple_health_preference,
    onboardingCompletedAt: data.onboarding_completed_at,
    referralSource: data.referral_source,
    country: data.country,
    averageWorkoutLength: data.average_workout_length,
    trainingComfort: data.training_comfort,
    repRangeMin: data.rep_range_min,
    repRangeMax: data.rep_range_max,
    progressionCuesEnabled: data.progression_cues_enabled,
    trainingPriorities: data.training_priorities,
    equipmentAccess: data.equipment_access,
    trainingExclusions: data.training_exclusions,
    notifyFollows: data.notify_follows,
    notifyLikes: data.notify_likes,
    notifyComments: data.notify_comments,
    notifyClients: data.notify_clients,
    findableByEmail: data.findable_by_email,
    phoneNumber: data.phone_e164,
    findableByPhone: data.findable_by_phone,
    showRank: data.show_rank,
    profileTitle: data.profile_title,
    profileVisibility: data.profile_visibility,
    notifyGroupInvites: data.notify_group_invites,
    notifyFollowAccepted: data.notify_follow_accepted,
    homeEquipment: data.home_equipment,
  };
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('users')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    // A real query error (bad column, connectivity, RLS misconfiguration)
    // used to be reported identically to "no row for this user" -- the
    // exact same 404 "User profile not found" either way, which reads as a
    // missing-account problem even when the actual cause is a schema
    // mismatch (e.g. a migration not yet applied to this database). Logged
    // and surfaced as a real 500 now so the two are never confused again.
    if (error) {
      this.logger.error(`Failed to load profile for ${userId}: ${error.message}`);
      throw new InternalServerErrorException('Failed to load profile');
    }
    if (!data) {
      throw new NotFoundException('User profile not found');
    }

    return toProfile(data);
  }

  async updateProfile(userId: string, dto: UpdateUserDto): Promise<UserProfile> {
    const updatePayload: Record<string, unknown> = {};
    if (dto.displayName !== undefined) updatePayload.display_name = dto.displayName;
    if (dto.lastName !== undefined) updatePayload.last_name = dto.lastName;
    if (dto.bio !== undefined) updatePayload.bio = dto.bio;
    if (dto.username !== undefined) updatePayload.username = dto.username;
    if (dto.weightUnit !== undefined) updatePayload.weight_unit = dto.weightUnit;
    if (dto.workoutAccentColor !== undefined) {
      updatePayload.workout_accent_color = dto.workoutAccentColor;
    }
    if (dto.nutritionAccentColor !== undefined) {
      updatePayload.nutrition_accent_color = dto.nutritionAccentColor;
    }
    if (dto.backgroundTheme !== undefined) {
      updatePayload.background_theme = dto.backgroundTheme;
    }
    if (dto.avatarUrl !== undefined) updatePayload.avatar_url = dto.avatarUrl;
    if (dto.activeWorkoutSplitId !== undefined) {
      updatePayload.active_workout_split_id = dto.activeWorkoutSplitId;
    }
    if (dto.gender !== undefined) updatePayload.gender = dto.gender;
    if (dto.birthday !== undefined) updatePayload.birthday = dto.birthday;
    if (dto.weightValue !== undefined) updatePayload.weight_value = dto.weightValue;
    if (dto.heightValue !== undefined) updatePayload.height_value = dto.heightValue;
    if (dto.heightUnit !== undefined) updatePayload.height_unit = dto.heightUnit;
    if (dto.fitnessGoal !== undefined) updatePayload.fitness_goal = dto.fitnessGoal;
    // The database keeps fitness_goal as the first of these (users_sync_fitness_goals).
    if (dto.fitnessGoals !== undefined) updatePayload.fitness_goals = dto.fitnessGoals;
    if (dto.membershipTier !== undefined) updatePayload.membership_tier = dto.membershipTier;
    if (dto.trainingExperience !== undefined) {
      updatePayload.training_experience = dto.trainingExperience;
    }
    if (dto.workoutFrequencyDays !== undefined) {
      updatePayload.workout_frequency_days = dto.workoutFrequencyDays;
    }
    if (dto.activityLevel !== undefined) updatePayload.activity_level = dto.activityLevel;
    if (dto.trainingStylePreference !== undefined) {
      updatePayload.training_style_preference = dto.trainingStylePreference;
    }
    if (dto.emailOptIn !== undefined) updatePayload.email_opt_in = dto.emailOptIn;
    if (dto.pushNotificationsOptIn !== undefined) {
      updatePayload.push_notifications_opt_in = dto.pushNotificationsOptIn;
    }
    if (dto.appleHealthPreference !== undefined) {
      updatePayload.apple_health_preference = dto.appleHealthPreference;
    }
    // A boolean flag in the DTO, but a server-set timestamp in the DB --
    // the client can only ever mark onboarding done "now", never spoof a
    // specific completion date.
    if (dto.onboardingCompleted !== undefined) {
      updatePayload.onboarding_completed_at = dto.onboardingCompleted
        ? new Date().toISOString()
        : null;
    }
    if (dto.referralSource !== undefined) updatePayload.referral_source = dto.referralSource;
    if (dto.country !== undefined) updatePayload.country = dto.country;
    if (dto.averageWorkoutLength !== undefined) {
      updatePayload.average_workout_length = dto.averageWorkoutLength;
    }
    if (dto.trainingComfort !== undefined) updatePayload.training_comfort = dto.trainingComfort;
    if (dto.repRangeMin !== undefined) updatePayload.rep_range_min = dto.repRangeMin;
    if (dto.repRangeMax !== undefined) updatePayload.rep_range_max = dto.repRangeMax;
    if (dto.progressionCuesEnabled !== undefined) {
      updatePayload.progression_cues_enabled = dto.progressionCuesEnabled;
    }
    if (dto.trainingPriorities !== undefined) {
      updatePayload.training_priorities = dto.trainingPriorities;
    }
    if (dto.equipmentAccess !== undefined) updatePayload.equipment_access = dto.equipmentAccess;
    if (dto.trainingExclusions !== undefined) {
      updatePayload.training_exclusions = dto.trainingExclusions;
    }
    if (dto.notifyFollows !== undefined) updatePayload.notify_follows = dto.notifyFollows;
    if (dto.notifyLikes !== undefined) updatePayload.notify_likes = dto.notifyLikes;
    if (dto.notifyComments !== undefined) updatePayload.notify_comments = dto.notifyComments;
    if (dto.notifyClients !== undefined) updatePayload.notify_clients = dto.notifyClients;
    if (dto.notifyGroupInvites !== undefined) {
      updatePayload.notify_group_invites = dto.notifyGroupInvites;
    }
    if (dto.notifyFollowAccepted !== undefined) {
      updatePayload.notify_follow_accepted = dto.notifyFollowAccepted;
    }
    if (dto.homeEquipment !== undefined) updatePayload.home_equipment = dto.homeEquipment;
    if (dto.findableByEmail !== undefined) updatePayload.findable_by_email = dto.findableByEmail;
    if (dto.phoneNumber !== undefined) updatePayload.phone_e164 = dto.phoneNumber;
    if (dto.findableByPhone !== undefined) updatePayload.findable_by_phone = dto.findableByPhone;
    if (dto.showRank !== undefined) updatePayload.show_rank = dto.showRank;
    if (dto.profileTitle !== undefined) updatePayload.profile_title = dto.profileTitle;
    if (dto.profileVisibility !== undefined) {
      updatePayload.profile_visibility = dto.profileVisibility;
    }

    if (Object.keys(updatePayload).length === 0) {
      return this.getProfile(userId);
    }

    const { data, error } = await this.supabaseService
      .getClient()
      .from('users')
      .update(updatePayload)
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .maybeSingle();

    if (error) {
      if (error.code === USERNAME_UNIQUE_VIOLATION) {
        throw new ConflictException('That username is already taken');
      }
      if (error.code === CHECK_VIOLATION && error.message.includes('A title is an achievement')) {
        throw new BadRequestException("A title is an achievement you've earned");
      }
      if (error.code === CHECK_VIOLATION && error.message.includes('users_rep_range_check')) {
        throw new BadRequestException('The bottom of your rep range has to be below the top');
      }
      if (
        error.code === CHECK_VIOLATION &&
        error.message.includes('users_training_priorities_check')
      ) {
        throw new BadRequestException(
          'Pick up to three areas to prioritize, or Balanced Development on its own',
        );
      }
      if (
        error.code === CHECK_VIOLATION &&
        error.message.includes('users_training_preferences_agree_check')
      ) {
        throw new BadRequestException("You can't prioritize an area you've chosen to leave out");
      }
      if (error.code === CHECK_VIOLATION && error.message.includes('users_home_equipment_check')) {
        throw new BadRequestException('No Equipment is an answer on its own');
      }
      throw new InternalServerErrorException('Failed to update profile');
    }

    if (!data) {
      throw new NotFoundException('User profile not found');
    }

    return toProfile(data);
  }

  /** True when the username is free, or already belongs to this same user. */
  async isUsernameAvailable(username: string, currentUserId: string): Promise<boolean> {
    const normalized = username.toLowerCase().trim();

    const { data, error } = await this.supabaseService
      .getClient()
      .from('users')
      .select('id')
      .eq('username', normalized)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException('Failed to check username availability');
    }

    return !data || data.id === currentUserId;
  }
}
