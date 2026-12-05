import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateUserDto } from './dto/update-user.dto';

// Checked the way the API's validation pipe checks it, unknown fields rejected.
async function errorsFor(payload: Record<string, unknown>): Promise<string[]> {
  const errors = await validate(plainToInstance(UpdateUserDto, payload), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((error) => error.property).sort();
}

describe('UpdateUserDto -- fitness goals and membership tier', () => {
  it('takes up to three different, known fitness goals', async () => {
    expect(await errorsFor({ fitnessGoals: [] })).toEqual([]);
    expect(await errorsFor({ fitnessGoals: ['lose_fat', 'get_stronger', 'other'] })).toEqual([]);
  });

  it('refuses more than three goals, a repeat, or one it does not know', async () => {
    expect(
      await errorsFor({ fitnessGoals: ['lose_fat', 'get_stronger', 'other', 'general_health'] }),
    ).toEqual(['fitnessGoals']);
    expect(await errorsFor({ fitnessGoals: ['lose_fat', 'lose_fat'] })).toEqual(['fitnessGoals']);
    expect(await errorsFor({ fitnessGoals: ['get_ripped'] })).toEqual(['fitnessGoals']);
    expect(await errorsFor({ fitnessGoals: 'lose_fat' })).toEqual(['fitnessGoals']);
  });

  it('still takes the one goal older app versions send', async () => {
    expect(await errorsFor({ fitnessGoal: 'build_muscle' })).toEqual([]);
  });

  it('takes one of the three membership tiers', async () => {
    for (const membershipTier of ['workouts', 'workouts_nutrition', 'everything']) {
      expect(await errorsFor({ membershipTier })).toEqual([]);
    }
    expect(await errorsFor({ membershipTier: 'platinum' })).toEqual(['membershipTier']);
  });
});

describe('UpdateUserDto -- last name', () => {
  it('takes a last name of 1 to 50 characters, trimmed', async () => {
    expect(await errorsFor({ lastName: 'Bains' })).toEqual([]);
    expect(plainToInstance(UpdateUserDto, { lastName: '  Bains ' }).lastName).toBe('Bains');
  });

  it('refuses a blank or overlong last name', async () => {
    expect(await errorsFor({ lastName: '   ' })).toEqual(['lastName']);
    expect(await errorsFor({ lastName: 'x'.repeat(51) })).toEqual(['lastName']);
  });
});

describe('UpdateUserDto -- phone number', () => {
  it('takes a real number in E.164 form', async () => {
    expect(await errorsFor({ phoneNumber: '+16045551234' })).toEqual([]);
    expect(await errorsFor({ phoneNumber: '+447911123456' })).toEqual([]);
    expect(await errorsFor({ findableByPhone: false })).toEqual([]);
  });

  it('refuses a number not in E.164 form, or not a real one', async () => {
    expect(await errorsFor({ phoneNumber: '604-555-1234' })).toEqual(['phoneNumber']);
    expect(await errorsFor({ phoneNumber: '+1123' })).toEqual(['phoneNumber']);
    expect(await errorsFor({ phoneNumber: null })).toEqual(['phoneNumber']);
  });
});

describe('UpdateUserDto -- training preferences', () => {
  it('takes up to three different areas to prioritize, where they train and what to leave out', async () => {
    expect(await errorsFor({ trainingPriorities: [] })).toEqual([]);
    expect(await errorsFor({ trainingPriorities: ['balanced'] })).toEqual([]);
    expect(await errorsFor({ trainingPriorities: ['chest', 'back', 'glutes'] })).toEqual([]);
    for (const equipmentAccess of ['full_gym', 'dumbbells', 'bodyweight']) {
      expect(await errorsFor({ equipmentAccess })).toEqual([]);
    }
    expect(await errorsFor({ trainingExclusions: ['chest', 'glutes'] })).toEqual([]);
    expect(await errorsFor({ trainingExclusions: [] })).toEqual([]);
    // Any of the six areas Find My Split asks about.
    expect(
      await errorsFor({
        trainingExclusions: ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes'],
      }),
    ).toEqual([]);
  });

  it('refuses a fourth area, a repeat, or anything it does not know', async () => {
    expect(await errorsFor({ trainingPriorities: ['chest', 'back', 'glutes', 'arms'] })).toEqual([
      'trainingPriorities',
    ]);
    expect(await errorsFor({ trainingPriorities: ['chest', 'chest'] })).toEqual([
      'trainingPriorities',
    ]);
    expect(await errorsFor({ trainingPriorities: ['neck'] })).toEqual(['trainingPriorities']);
    expect(await errorsFor({ equipmentAccess: 'home_gym' })).toEqual(['equipmentAccess']);
    expect(await errorsFor({ trainingExclusions: ['core'] })).toEqual(['trainingExclusions']);
    expect(await errorsFor({ trainingExclusions: ['back', 'back'] })).toEqual([
      'trainingExclusions',
    ]);
    expect(await errorsFor({ trainingExclusions: 'chest' })).toEqual(['trainingExclusions']);
  });
});
