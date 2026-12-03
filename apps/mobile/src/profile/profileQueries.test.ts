import { supabase } from '../lib/supabase';
import { fetchMyProfile } from './profileQueries';

jest.mock('../lib/supabase', () => ({
  supabase: { from: jest.fn() },
}));

const mockFrom = supabase.from as jest.Mock;

function mockQuery(result: { data: unknown; error: { message: string } | null }) {
  const maybeSingle = jest.fn().mockResolvedValue(result);
  const eq = jest.fn().mockReturnValue({ maybeSingle });
  const select = jest.fn().mockReturnValue({ eq });
  mockFrom.mockReturnValue({ select });
  return { select, eq, maybeSingle };
}

const row = {
  weight_unit: 'lb',
  display_name: 'Harbir',
  last_name: 'Bains',
  username: 'harbir',
  workout_accent_color: '#EF4444',
  nutrition_accent_color: null,
  background_theme: 'obsidian',
  avatar_url: null,
  active_workout_split_id: 'split-1',
  gender: 'male',
  birthday: '1999-04-02',
  weight_value: 80,
  height_value: 180,
  height_unit: 'cm',
  fitness_goal: 'build_muscle',
  training_experience: 'intermediate',
  workout_frequency_days: 4,
  training_style_preference: 'guided',
  email_opt_in: false,
  push_notifications_opt_in: true,
  apple_health_preference: null,
  onboarding_completed_at: '2026-09-01T00:00:00Z',
  activity_level: 'moderately_active',
  referral_source: 'friend',
  country: 'CA',
  average_workout_length: '45_60',
  training_comfort: 'knows_basics',
  rep_range_min: 8,
  rep_range_max: 12,
  progression_cues_enabled: true,
  fitness_goals: ['build_muscle', 'lose_fat'],
  membership_tier: 'workouts_nutrition',
  notify_follows: true,
  notify_likes: false,
  notify_comments: true,
  findable_by_email: null,
  bio: 'Chasing progress.',
  // Never set before the switch existed: the rank shows.
  show_rank: null,
  phone_e164: '+16045551234',
  profile_visibility: 'private',
  notify_group_invites: true,
  notify_follow_accepted: true,
  home_equipment: [],
  questions_asked: ['workoutFrequency'],
  findable_by_phone: null,
  training_priorities: ['glutes', 'back'],
  equipment_access: 'dumbbells',
  // An answer never given reads as none.
  training_exclusions: null,
};

beforeEach(() => {
  mockFrom.mockReset();
});

describe('fetchMyProfile', () => {
  it("reads the signed-in user's own row and maps it to the profile shape", async () => {
    const { eq } = mockQuery({ data: row, error: null });

    const profile = await fetchMyProfile('user-1');

    expect(mockFrom).toHaveBeenCalledWith('users');
    // Filtered by id: a trainer can also read their clients' rows, so RLS alone isn't enough.
    expect(eq).toHaveBeenCalledWith('id', 'user-1');
    expect(profile).toEqual({
      id: 'user-1',
      weightUnit: 'lb',
      displayName: 'Harbir',
      lastName: 'Bains',
      username: 'harbir',
      workoutAccentColor: '#EF4444',
      nutritionAccentColor: null,
      backgroundTheme: 'obsidian',
      avatarUrl: null,
      activeWorkoutSplitId: 'split-1',
      gender: 'male',
      birthday: '1999-04-02',
      weightValue: 80,
      heightValue: 180,
      heightUnit: 'cm',
      fitnessGoal: 'build_muscle',
      trainingExperience: 'intermediate',
      workoutFrequencyDays: 4,
      trainingStylePreference: 'guided',
      emailOptIn: false,
      pushNotificationsOptIn: true,
      appleHealthPreference: null,
      onboardingCompletedAt: '2026-09-01T00:00:00Z',
      activityLevel: 'moderately_active',
      referralSource: 'friend',
      country: 'CA',
      averageWorkoutLength: '45_60',
      trainingComfort: 'knows_basics',
      repRangeMin: 8,
      repRangeMax: 12,
      progressionCuesEnabled: true,
      fitnessGoals: ['build_muscle', 'lose_fat'],
      membershipTier: 'workouts_nutrition',
      notifyFollows: true,
      notifyLikes: false,
      notifyComments: true,
      // On unless turned off.
      findableByEmail: true,
      bio: 'Chasing progress.',
      showRank: true,
      phoneNumber: '+16045551234',
      profileVisibility: 'private',
      notifyGroupInvites: true,
      notifyFollowAccepted: true,
      homeEquipment: [],
      questionsAsked: ['workoutFrequency'],
      findableByPhone: true,
      trainingPriorities: ['glutes', 'back'],
      equipmentAccess: 'dumbbells',
      trainingExclusions: [],
    });
  });

  it('selects exactly the columns the API returns', async () => {
    const { select } = mockQuery({ data: row, error: null });

    await fetchMyProfile('user-1');

    const columns = (select.mock.calls[0][0] as string).split(',').map((c) => c.trim());
    expect(columns.sort()).toEqual(Object.keys(row).sort());
  });

  it('throws the database error message when the query fails', async () => {
    mockQuery({ data: null, error: { message: 'permission denied for table users' } });

    await expect(fetchMyProfile('user-1')).rejects.toThrow('permission denied for table users');
  });

  it('throws when there is no profile row for the user', async () => {
    mockQuery({ data: null, error: null });

    await expect(fetchMyProfile('user-1')).rejects.toThrow('User profile not found');
  });
});
