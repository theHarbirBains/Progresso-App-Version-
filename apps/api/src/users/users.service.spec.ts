import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { SupabaseService } from '../supabase/supabase.service';
import { UsersService } from './users.service';

function createMockClient(options: {
  selectData?: Record<string, unknown> | null;
  selectError?: { message: string } | null;
  updateData?: Record<string, unknown> | null;
  updateError?: { code?: string; message: string } | null;
}) {
  const selectMaybeSingle = jest
    .fn()
    .mockResolvedValue({ data: options.selectData ?? null, error: options.selectError ?? null });
  const selectEq = jest.fn().mockReturnValue({ maybeSingle: selectMaybeSingle });
  const select = jest.fn().mockReturnValue({ eq: selectEq });

  const updateMaybeSingle = jest
    .fn()
    .mockResolvedValue({ data: options.updateData ?? null, error: options.updateError ?? null });
  const updateSelect = jest.fn().mockReturnValue({ maybeSingle: updateMaybeSingle });
  const updateEq = jest.fn().mockReturnValue({ select: updateSelect });
  const update = jest.fn().mockReturnValue({ eq: updateEq });

  const from = jest.fn().mockReturnValue({ select, update });
  return { from, select, selectEq, update, updateEq, updateSelect };
}

function serviceWith(client: ReturnType<typeof createMockClient>): UsersService {
  const supabaseService = { getClient: () => client } as unknown as SupabaseService;
  return new UsersService(supabaseService);
}

describe('UsersService', () => {
  describe('getProfile', () => {
    it('returns the profile when found', async () => {
      const client = createMockClient({
        selectData: {
          weight_unit: 'kg',
          display_name: 'Harbir',
          username: 'harbir',
          workout_accent_color: '#2F80FF',
          nutrition_accent_color: '#10B981',
          background_theme: 'midnight',
          active_workout_split_id: 'split-1',
        },
      });
      const service = serviceWith(client);

      await expect(service.getProfile('user-1')).resolves.toEqual({
        weightUnit: 'kg',
        displayName: 'Harbir',
        username: 'harbir',
        workoutAccentColor: '#2F80FF',
        nutritionAccentColor: '#10B981',
        backgroundTheme: 'midnight',
        activeWorkoutSplitId: 'split-1',
      });
    });

    it('throws NotFoundException when no row exists', async () => {
      const client = createMockClient({ selectData: null });
      const service = serviceWith(client);

      await expect(service.getProfile('user-1')).rejects.toBeInstanceOf(NotFoundException);
    });

    // A real query error (a bad column, connectivity, RLS) used to be
    // reported identically to "no row for this user" -- the exact same 404
    // either way, which misleadingly reads as a missing-account problem
    // even when the real cause is e.g. a migration not yet applied.
    it('throws a real server error, not NotFoundException, when the query itself errors', async () => {
      const client = createMockClient({
        selectData: null,
        selectError: { message: 'column users.country does not exist' },
      });
      const service = serviceWith(client);

      await expect(service.getProfile('user-1')).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe('updateProfile', () => {
    it('updates only the provided fields', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'lb',
          display_name: 'Harbir',
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
        },
      });
      const service = serviceWith(client);

      await service.updateProfile('user-1', { weightUnit: 'lb' });

      expect(client.update).toHaveBeenCalledWith({ weight_unit: 'lb' });
      expect(client.updateEq).toHaveBeenCalledWith('id', 'user-1');
    });

    it('saves a last name beside the first', async () => {
      const client = createMockClient({
        updateData: { display_name: 'Harbir', last_name: 'Bains' },
      });
      const service = serviceWith(client);

      const profile = await service.updateProfile('user-1', {
        displayName: 'Harbir',
        lastName: 'Bains',
      });

      expect(client.update).toHaveBeenCalledWith({ display_name: 'Harbir', last_name: 'Bains' });
      expect(profile).toMatchObject({ displayName: 'Harbir', lastName: 'Bains' });
    });

    it('saves a phone number, and whether people with it in their contacts find them', async () => {
      const client = createMockClient({
        updateData: { phone_e164: '+16045551234', findable_by_phone: false },
      });
      const service = serviceWith(client);

      const profile = await service.updateProfile('user-1', {
        phoneNumber: '+16045551234',
        findableByPhone: false,
      });

      expect(client.update).toHaveBeenCalledWith({
        phone_e164: '+16045551234',
        findable_by_phone: false,
      });
      expect(profile).toMatchObject({ phoneNumber: '+16045551234', findableByPhone: false });
    });

    it('saves whether people who open the profile see the rank', async () => {
      const client = createMockClient({ updateData: { show_rank: false } });
      const service = serviceWith(client);

      const profile = await service.updateProfile('user-1', { showRank: false });

      expect(client.update).toHaveBeenCalledWith({ show_rank: false });
      expect(profile.showRank).toBe(false);
    });

    it('updates the workout and nutrition accent colors independently', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: '#EF4444',
          nutrition_accent_color: null,
          active_workout_split_id: null,
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', { workoutAccentColor: '#EF4444' });

      expect(client.update).toHaveBeenCalledWith({ workout_accent_color: '#EF4444' });
      expect(result.workoutAccentColor).toBe('#EF4444');
      expect(result.nutritionAccentColor).toBeNull();
    });

    it('updates the background theme independently of accent colors', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          background_theme: 'forest',
          active_workout_split_id: null,
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', { backgroundTheme: 'forest' });

      expect(client.update).toHaveBeenCalledWith({ background_theme: 'forest' });
      expect(result.backgroundTheme).toBe('forest');
      expect(result.workoutAccentColor).toBeNull();
    });

    it('sets the avatar URL', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
          avatar_url:
            'https://project.supabase.co/storage/v1/object/public/avatars/user-1/avatar.jpg',
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', {
        avatarUrl: 'https://project.supabase.co/storage/v1/object/public/avatars/user-1/avatar.jpg',
      });

      expect(client.update).toHaveBeenCalledWith({
        avatar_url:
          'https://project.supabase.co/storage/v1/object/public/avatars/user-1/avatar.jpg',
      });
      expect(result.avatarUrl).toBe(
        'https://project.supabase.co/storage/v1/object/public/avatars/user-1/avatar.jpg',
      );
    });

    it('clears the avatar URL when explicitly set to null (removing the picture)', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
          avatar_url: null,
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', { avatarUrl: null });

      expect(client.update).toHaveBeenCalledWith({ avatar_url: null });
      expect(result.avatarUrl).toBeNull();
    });

    it('leaves the avatar URL untouched when omitted', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'lb',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
        },
      });
      const service = serviceWith(client);

      await service.updateProfile('user-1', { weightUnit: 'lb' });

      expect(client.update).toHaveBeenCalledWith({ weight_unit: 'lb' });
      expect(client.update.mock.calls[0][0]).not.toHaveProperty('avatar_url');
    });

    it('updates the active workout split', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: 'split-1',
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', { activeWorkoutSplitId: 'split-1' });

      expect(client.update).toHaveBeenCalledWith({ active_workout_split_id: 'split-1' });
      expect(result.activeWorkoutSplitId).toBe('split-1');
    });

    it('updates onboarding profile fields', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
          gender: 'other',
          birthday: '2001-09-14',
          weight_value: 79.2,
          height_value: 174,
          height_unit: 'cm',
          fitness_goal: 'build_muscle',
          training_experience: 'intermediate',
          workout_frequency_days: 4,
          training_style_preference: 'build_your_own',
          email_opt_in: true,
          push_notifications_opt_in: false,
          apple_health_preference: 'not_now',
          onboarding_completed_at: null,
          activity_level: 'moderately_active',
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', {
        gender: 'other',
        birthday: '2001-09-14',
        weightValue: 79.2,
        heightValue: 174,
        heightUnit: 'cm',
        fitnessGoal: 'build_muscle',
        trainingExperience: 'intermediate',
        workoutFrequencyDays: 4,
        trainingStylePreference: 'build_your_own',
        emailOptIn: true,
        pushNotificationsOptIn: false,
        appleHealthPreference: 'not_now',
        activityLevel: 'moderately_active',
      });

      expect(client.update).toHaveBeenCalledWith({
        gender: 'other',
        birthday: '2001-09-14',
        weight_value: 79.2,
        height_value: 174,
        height_unit: 'cm',
        fitness_goal: 'build_muscle',
        training_experience: 'intermediate',
        workout_frequency_days: 4,
        training_style_preference: 'build_your_own',
        email_opt_in: true,
        push_notifications_opt_in: false,
        apple_health_preference: 'not_now',
        activity_level: 'moderately_active',
      });
      expect(result.fitnessGoal).toBe('build_muscle');
      expect(result.pushNotificationsOptIn).toBe(false);
      expect(result.activityLevel).toBe('moderately_active');
    });

    it('saves several fitness goals and the membership tier, and reads them back', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          fitness_goal: 'lose_fat',
          fitness_goals: ['lose_fat', 'get_stronger'],
          membership_tier: 'workouts_nutrition',
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', {
        fitnessGoals: ['lose_fat', 'get_stronger'],
        membershipTier: 'workouts_nutrition',
      });

      expect(client.update).toHaveBeenCalledWith({
        fitness_goals: ['lose_fat', 'get_stronger'],
        membership_tier: 'workouts_nutrition',
      });
      expect(result.fitnessGoals).toEqual(['lose_fat', 'get_stronger']);
      expect(result.fitnessGoal).toBe('lose_fat');
      expect(result.membershipTier).toBe('workouts_nutrition');
    });

    it('saves the training preferences and reads them back', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          training_priorities: ['glutes', 'back'],
          equipment_access: 'dumbbells',
          training_exclusions: ['chest'],
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', {
        trainingPriorities: ['glutes', 'back'],
        equipmentAccess: 'dumbbells',
        trainingExclusions: ['chest'],
      });

      expect(client.update).toHaveBeenCalledWith({
        training_priorities: ['glutes', 'back'],
        equipment_access: 'dumbbells',
        training_exclusions: ['chest'],
      });
      expect(result.trainingPriorities).toEqual(['glutes', 'back']);
      expect(result.equipmentAccess).toBe('dumbbells');
      expect(result.trainingExclusions).toEqual(['chest']);
    });

    it('marks onboarding complete as a server-set timestamp, not a client-supplied value', async () => {
      const client = createMockClient({
        updateData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
          onboarding_completed_at: '2026-09-08T00:00:00.000Z',
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', { onboardingCompleted: true });

      const updateArg = client.update.mock.calls[0][0] as { onboarding_completed_at: string };
      expect(typeof updateArg.onboarding_completed_at).toBe('string');
      expect(result.onboardingCompletedAt).toBe('2026-09-08T00:00:00.000Z');
    });

    it('is a no-op read when the dto is empty (no fields to update)', async () => {
      const client = createMockClient({
        selectData: {
          weight_unit: 'kg',
          display_name: null,
          username: null,
          workout_accent_color: null,
          nutrition_accent_color: null,
          active_workout_split_id: null,
        },
      });
      const service = serviceWith(client);

      const result = await service.updateProfile('user-1', {});

      expect(client.update).not.toHaveBeenCalled();
      expect(result).toEqual({
        weightUnit: 'kg',
        displayName: null,
        username: null,
        workoutAccentColor: null,
        nutritionAccentColor: null,
        activeWorkoutSplitId: null,
      });
    });

    it('translates a unique-violation into ConflictException', async () => {
      const client = createMockClient({ updateError: { code: '23505', message: 'duplicate key' } });
      const service = serviceWith(client);

      await expect(service.updateProfile('user-1', { username: 'taken' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('saves the comfort answer, rep range and suggestions setting, and returns them', async () => {
      const client = createMockClient({
        updateData: {
          training_comfort: 'knows_basics',
          rep_range_min: 8,
          rep_range_max: 12,
          progression_cues_enabled: false,
        },
      });
      const service = serviceWith(client);

      const profile = await service.updateProfile('user-1', {
        trainingComfort: 'knows_basics',
        repRangeMin: 8,
        repRangeMax: 12,
        progressionCuesEnabled: false,
      });

      expect(client.update).toHaveBeenCalledWith({
        training_comfort: 'knows_basics',
        rep_range_min: 8,
        rep_range_max: 12,
        progression_cues_enabled: false,
      });
      expect(profile).toMatchObject({
        trainingComfort: 'knows_basics',
        repRangeMin: 8,
        repRangeMax: 12,
        progressionCuesEnabled: false,
      });
    });

    it("says so when a range's bottom isn't below its top", async () => {
      const client = createMockClient({
        updateError: {
          code: '23514',
          message: 'new row for relation "users" violates check constraint "users_rep_range_check"',
        },
      });
      const service = serviceWith(client);

      await expect(service.updateProfile('user-1', { repRangeMin: 12 })).rejects.toThrow(
        new BadRequestException('The bottom of your rep range has to be below the top'),
      );
    });

    it("says so when a title isn't an achievement they've earned (the database decides)", async () => {
      const client = createMockClient({
        updateError: { code: '23514', message: 'A title is an achievement you have earned' },
      });
      const service = serviceWith(client);

      await expect(
        service.updateProfile('user-1', { profileTitle: 'iron-regular' }),
      ).rejects.toThrow(new BadRequestException("A title is an achievement you've earned"));
      expect(client.update).toHaveBeenCalledWith({ profile_title: 'iron-regular' });
    });

    it("explains a priority that is also something they'd leave out, or Balanced with others", async () => {
      const agree = serviceWith(
        createMockClient({
          updateError: {
            code: '23514',
            message:
              'new row for relation "users" violates check constraint "users_training_preferences_agree_check"',
          },
        }),
      );
      await expect(
        agree.updateProfile('user-1', { trainingPriorities: ['chest'] }),
      ).rejects.toThrow(
        new BadRequestException("You can't prioritize an area you've chosen to leave out"),
      );
      const balanced = serviceWith(
        createMockClient({
          updateError: {
            code: '23514',
            message:
              'new row for relation "users" violates check constraint "users_training_priorities_check"',
          },
        }),
      );
      await expect(
        balanced.updateProfile('user-1', { trainingPriorities: ['balanced', 'chest'] }),
      ).rejects.toThrow(
        new BadRequestException(
          'Pick up to three areas to prioritize, or Balanced Development on its own',
        ),
      );
    });

    it('throws NotFoundException when the target row does not exist', async () => {
      const client = createMockClient({ updateData: null });
      const service = serviceWith(client);

      await expect(service.updateProfile('user-1', { displayName: 'X' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('isUsernameAvailable', () => {
    it('is available when no row has that username', async () => {
      const client = createMockClient({ selectData: null });
      const service = serviceWith(client);

      await expect(service.isUsernameAvailable('newname', 'user-1')).resolves.toBe(true);
    });

    it('is available when the only match is the same user (keeping their own username)', async () => {
      const client = createMockClient({ selectData: { id: 'user-1' } });
      const service = serviceWith(client);

      await expect(service.isUsernameAvailable('myname', 'user-1')).resolves.toBe(true);
    });

    it('is unavailable when a different user already has it', async () => {
      const client = createMockClient({ selectData: { id: 'user-2' } });
      const service = serviceWith(client);

      await expect(service.isUsernameAvailable('taken', 'user-1')).resolves.toBe(false);
    });

    it('normalizes case before checking', async () => {
      const client = createMockClient({ selectData: null });
      const service = serviceWith(client);

      await service.isUsernameAvailable('Harbir', 'user-1');

      expect(client.selectEq).toHaveBeenCalledWith('username', 'harbir');
    });
  });
});
