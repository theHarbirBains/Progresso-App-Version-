// Applies every migration to a real, ephemeral local Postgres instance
// (no Docker required) and runs security/correctness tests against it.
// Dev/CI tooling only - not part of the shipped app.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, '..', 'migrations');
const seedFile = join(__dirname, '..', 'seed.sql');
const shimFile = join(__dirname, 'auth-shim.sql');
const storageShimFile = join(__dirname, 'storage-shim.sql');

// The built-in catalogue (supabase/catalog) and the migration its generator writes now: checks of
// the library follow them, so retiring or renaming a built-in never needs a test edited.
const catalogueDir = join(__dirname, '..', 'catalog');
const libraryCatalogue = (
  await Promise.all(
    [
      'dumbbell',
      'barbell',
      'bodyweight',
      'cable',
      'machine',
      'smith',
      'kettlebell',
      'accessories',
    ].map(
      async (file) => (await import(pathToFileURL(join(catalogueDir, `${file}.mjs`)).href)).default,
    ),
  )
).flat();
const retiredNames = new Set(libraryCatalogue.filter((e) => e.retired).map((e) => e.name));
const libraryMigration = readFileSync(join(catalogueDir, 'generate.mjs'), 'utf8').match(
  /'(\d{14}_[a-z_]+\.sql)'/,
)[1];

const PORT = 54329;
const dataDir = mkdtempSync(join(tmpdir(), 'progresso-pgtest-'));

const pgInstance = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port: PORT,
  persistent: false,
  // UTF-8, like Supabase's databases: a machine's own default (WIN1252 on Windows) can't hold
  // text such as Health Canada's "≤18 y". The locale is left as it is, so sorting doesn't change.
  initdbFlags: ['--encoding=UTF8'],
});

const results = [];

function record(name, passed, detail) {
  results.push({ name, passed, detail });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}${detail ? ' - ' + detail : ''}`);
}

function expectRowCount(res, expected, name) {
  const passed = res.rowCount === expected;
  record(name, passed, passed ? undefined : `expected ${expected} rows, got ${res.rowCount}`);
}

async function expectThrows(promise, name, matcher) {
  try {
    await promise;
    record(name, false, 'expected an error but none was thrown');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    record(
      name,
      matcher.test(message),
      matcher.test(message) ? undefined : `unexpected error: ${message}`,
    );
  }
}

/**
 * Same as expectThrows, but for a query that must run inside an already-open,
 * still-needed shared transaction (e.g. the PR-recompute/unilateral tests,
 * which build up state across many statements on one `admin` transaction
 * rather than a fresh asUser() connection per check). Postgres aborts the
 * *entire* transaction after any error until it sees a ROLLBACK, so without
 * a savepoint here, one expected constraint-violation would silently poison
 * every later statement in the same transaction (they'd all fail with
 * "current transaction is aborted"). Wrapping in SAVEPOINT/ROLLBACK TO
 * SAVEPOINT contains the expected failure to just this one check.
 */
async function expectThrowsInTransaction(client, queryPromiseFactory, name, matcher) {
  await client.query('savepoint expect_throws_sp');
  try {
    await queryPromiseFactory();
    record(name, false, 'expected an error but none was thrown');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    record(
      name,
      matcher.test(message),
      matcher.test(message) ? undefined : `unexpected error: ${message}`,
    );
  } finally {
    await client.query('rollback to savepoint expect_throws_sp');
  }
}

function connect() {
  return new pg.Client({
    host: '127.0.0.1',
    port: PORT,
    user: 'postgres',
    password: 'postgres',
    database: 'postgres',
  });
}

async function asClaims(client, userId) {
  await client.query('set local role authenticated');
  await client.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
}

/** Runs fn as userId on a fresh connection/transaction, always rolled back. */
async function asUser(userId, fn) {
  const client = connect();
  await client.connect();
  try {
    await client.query('begin');
    await asClaims(client, userId);
    return await fn(client);
  } finally {
    await client.query('rollback').catch(() => {});
    await client.end();
  }
}

/** Runs fn as userId on a fresh connection/transaction, committed on success. */
async function asUserCommitted(userId, fn) {
  const client = connect();
  await client.connect();
  try {
    await client.query('begin');
    await asClaims(client, userId);
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

const RLS_ERROR = /row-level security|policy/i;

async function main() {
  console.log('Starting embedded Postgres (no Docker required)...');
  await pgInstance.initialise();
  await pgInstance.start();

  const admin = connect();
  await admin.connect();

  console.log('Applying auth shim...');
  await admin.query(readFileSync(shimFile, 'utf8'));

  console.log('Applying storage shim...');
  await admin.query(readFileSync(storageShimFile, 'utf8'));

  console.log('Applying migrations...');
  const migrationFiles = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    console.log(`  -> ${file}`);
    await admin.query(readFileSync(join(migrationsDir, file), 'utf8'));
  }

  console.log('Applying seed data...');
  await admin.query(readFileSync(seedFile, 'utf8'));

  // ---- fixtures ----
  const userA = randomUUID();
  const userB = randomUUID();
  await admin.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [
    userA,
    'a@test.local',
    userB,
    'b@test.local',
  ]);

  const benchPress = (
    await admin.query("select id from public.exercises where name = 'Barbell Bench Press'")
  ).rows[0].id;
  // Used only by the PR recompute tests below, kept separate from benchPress
  // so fixtureA/fixtureB's own bench press sets can't contaminate those
  // assertions (PRs are computed globally per user+exercise, across every
  // workout, not scoped to one workout).
  const squat = (
    await admin.query("select id from public.exercises where name = 'Barbell Back Squat'")
  ).rows[0].id;
  // Used only by the additional PR edge-case tests below, kept separate from
  // squat/benchPress for the same reason: no cross-contamination between
  // assertions that all read global per-user-per-exercise PR state.
  const deadlift = (
    await admin.query("select id from public.exercises where name = 'Barbell Deadlift'")
  ).rows[0].id;
  const overheadPress = (
    await admin.query("select id from public.exercises where name = 'Barbell Overhead Press'")
  ).rows[0].id;
  const testFood = (
    await admin.query(
      `insert into public.foods (name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g)
       values ('Protein Bar', 1, 'bar', 200, 20, 15, 8) returning id`,
    )
  ).rows[0].id;

  async function buildFixture(userId, label) {
    return asUserCommitted(userId, async (client) => {
      const workout = (
        await client.query(
          'insert into public.workouts (user_id, name, performed_at) values ($1, $2, now()) returning id',
          [userId, `${label} Workout`],
        )
      ).rows[0];
      const workoutExercise = (
        await client.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [workout.id, benchPress],
        )
      ).rows[0];
      const set = (
        await client.query(
          'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps) values ($1, 1, 100, 5) returning id',
          [workoutExercise.id],
        )
      ).rows[0];
      const foodLog = (
        await client.query(
          `insert into public.food_logs (user_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g)
           values ($1, 'Chicken Breast', 100, 'g', 1, 165, 31, 0, 3.6) returning id`,
          [userId],
        )
      ).rows[0];
      const foodLogWithSource = (
        await client.query(
          `insert into public.food_logs (user_id, food_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g)
           values ($1, $2, 'Protein Bar', 1, 'bar', 1, 200, 20, 15, 8) returning id`,
          [userId, testFood],
        )
      ).rows[0];
      return {
        workoutId: workout.id,
        workoutExerciseId: workoutExercise.id,
        setId: set.id,
        foodLogId: foodLog.id,
        foodLogWithSourceId: foodLogWithSource.id,
      };
    });
  }

  const fixtureA = await buildFixture(userA, 'A');
  const fixtureB = await buildFixture(userB, 'B');

  console.log('\nRunning profile/username tests...\n');

  await asUserCommitted(userA, async (client) => {
    await client.query("update public.users set username = 'harbir_b' where id = $1", [userA]);
  });
  await asUser(userA, async (client) => {
    const res = await client.query('select username from public.users where id = $1', [userA]);
    record(
      'User A can set their own username via the existing self-update RLS policy',
      res.rows[0]?.username === 'harbir_b',
      `got ${res.rows[0]?.username}`,
    );
  });

  await asUser(userB, async (client) => {
    const res = await client.query("update public.users set username = 'stolen' where id = $1", [
      userA,
    ]);
    const passed = res.rowCount === 0;
    record(
      "User B cannot modify User A's username via UPDATE",
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await expectThrows(
    admin.query("update public.users set username = 'Has-Dash' where id = $1", [userA]),
    'Uppercase/invalid-character usernames are rejected by the format constraint',
    /violates check constraint/i,
  );

  await admin.query('begin');
  try {
    await admin.query("update public.users set username = 'dup_name' where id = $1", [userA]);
    await expectThrows(
      admin.query("update public.users set username = 'dup_name' where id = $1", [userB]),
      'Duplicate usernames are rejected by the unique constraint',
      /duplicate key|unique constraint/i,
    );
  } finally {
    await admin.query('rollback').catch(() => {});
  }

  // Only userA's username change was actually committed above (userB's was
  // rolled back with the duplicate-username transaction); reset it so
  // later tests start from a clean, username-less state.
  await admin.query('update public.users set username = null where id = $1', [userA]);

  console.log('\nRunning theme color tests...\n');

  await asUserCommitted(userA, async (client) => {
    await client.query(
      "update public.users set workout_accent_color = '#2F80FF', nutrition_accent_color = '#10B981' where id = $1",
      [userA],
    );
  });
  await asUser(userA, async (client) => {
    const res = await client.query(
      'select workout_accent_color, nutrition_accent_color from public.users where id = $1',
      [userA],
    );
    record(
      'User A can set their own workout/nutrition accent colors via the existing self-update RLS policy',
      res.rows[0]?.workout_accent_color === '#2F80FF' &&
        res.rows[0]?.nutrition_accent_color === '#10B981',
      `got ${JSON.stringify(res.rows[0])}`,
    );
  });

  await asUser(userB, async (client) => {
    const res = await client.query(
      "update public.users set workout_accent_color = '#000000' where id = $1",
      [userA],
    );
    const passed = res.rowCount === 0;
    record(
      "User B cannot modify User A's theme colors via UPDATE",
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await expectThrows(
    admin.query("update public.users set workout_accent_color = 'not-a-hex' where id = $1", [
      userA,
    ]),
    'An invalid workout_accent_color is rejected by the format constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    admin.query("update public.users set nutrition_accent_color = 'blue' where id = $1", [userA]),
    'An invalid nutrition_accent_color is rejected by the format constraint',
    /violates check constraint/i,
  );

  await admin.query('update public.users set workout_accent_color = null where id = $1', [userA]);
  const nullCheck = await admin.query(
    'select workout_accent_color from public.users where id = $1',
    [userA],
  );
  record(
    'workout_accent_color can be cleared back to null (no value chosen yet)',
    nullCheck.rows[0]?.workout_accent_color === null,
    `got ${nullCheck.rows[0]?.workout_accent_color}`,
  );

  // Reset both to a clean, uncustomized state so later tests aren't affected.
  await admin.query(
    'update public.users set workout_accent_color = null, nutrition_accent_color = null where id = $1',
    [userA],
  );

  console.log('\nRunning onboarding profile field tests...\n');

  await asUserCommitted(userA, async (client) => {
    await client.query(
      `update public.users set
         gender = 'other',
         birthday = '2001-09-14',
         weight_value = 79.2,
         height_value = 174,
         height_unit = 'cm',
         fitness_goal = 'build_muscle',
         training_experience = 'intermediate',
         workout_frequency_days = 4,
         training_style_preference = 'build_your_own',
         email_opt_in = true,
         push_notifications_opt_in = false,
         apple_health_preference = 'not_now',
         onboarding_completed_at = now()
       where id = $1`,
      [userA],
    );
  });
  await asUser(userA, async (client) => {
    const res = await client.query(
      `select gender, birthday, weight_value, height_value, height_unit, fitness_goal,
              training_experience, workout_frequency_days, training_style_preference,
              email_opt_in, push_notifications_opt_in, apple_health_preference,
              onboarding_completed_at
       from public.users where id = $1`,
      [userA],
    );
    const row = res.rows[0];
    const passed =
      row?.gender === 'other' &&
      row?.fitness_goal === 'build_muscle' &&
      row?.training_experience === 'intermediate' &&
      row?.workout_frequency_days === 4 &&
      row?.training_style_preference === 'build_your_own' &&
      row?.email_opt_in === true &&
      row?.push_notifications_opt_in === false &&
      row?.apple_health_preference === 'not_now' &&
      row?.onboarding_completed_at !== null;
    record(
      'User A can set their own onboarding profile fields via the existing self-update RLS policy',
      passed,
      passed ? undefined : `got ${JSON.stringify(row)}`,
    );
  });

  await asUser(userB, async (client) => {
    const res = await client.query("update public.users set gender = 'male' where id = $1", [
      userA,
    ]);
    const passed = res.rowCount === 0;
    record(
      "User B cannot modify User A's onboarding profile fields via UPDATE",
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await expectThrows(
    admin.query("update public.users set gender = 'robot' where id = $1", [userA]),
    'An invalid gender is rejected by the format constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    admin.query("update public.users set height_unit = 'inches' where id = $1", [userA]),
    'An invalid height_unit is rejected by the format constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    admin.query("update public.users set fitness_goal = 'get_ripped' where id = $1", [userA]),
    'An invalid fitness_goal is rejected by the format constraint',
    /violates check constraint/i,
  );

  // ---- several fitness goals, kept in step with the single one ----
  await admin.query(
    "update public.users set fitness_goals = array['lose_fat', 'get_stronger'] where id = $1",
    [userA],
  );
  const goals = await admin.query(
    'select fitness_goal, fitness_goals from public.users where id = $1',
    [userA],
  );
  record(
    'Saving several fitness goals keeps the first as fitness_goal, for older app versions',
    goals.rows[0].fitness_goal === 'lose_fat' &&
      JSON.stringify(goals.rows[0].fitness_goals) === JSON.stringify(['lose_fat', 'get_stronger']),
    JSON.stringify(goals.rows[0]),
  );
  await admin.query("update public.users set fitness_goal = 'general_health' where id = $1", [
    userA,
  ]);
  const oneGoal = await admin.query('select fitness_goals from public.users where id = $1', [
    userA,
  ]);
  record(
    'An older app version saving one goal replaces the list with it',
    JSON.stringify(oneGoal.rows[0].fitness_goals) === JSON.stringify(['general_health']),
    JSON.stringify(oneGoal.rows[0]),
  );
  await admin.query("update public.users set fitness_goals = '{}' where id = $1", [userA]);
  const noGoals = await admin.query('select fitness_goal from public.users where id = $1', [userA]);
  record('Clearing the goals clears fitness_goal too', noGoals.rows[0].fitness_goal === null);
  await expectThrows(
    admin.query(
      "update public.users set fitness_goals = array['lose_fat', 'get_stronger', 'build_muscle', 'other'] where id = $1",
      [userA],
    ),
    'More than three fitness goals are rejected',
    /violates check constraint/i,
  );
  await expectThrows(
    admin.query("update public.users set fitness_goals = array['get_ripped'] where id = $1", [
      userA,
    ]),
    'An unknown fitness goal in the list is rejected',
    /violates check constraint/i,
  );

  // ---- training preferences, for program recommendations ----
  const unanswered = await admin.query(
    'select training_priorities, equipment_access, training_exclusions from public.users where id = $1',
    [userA],
  );
  record(
    'Training preferences start unanswered',
    JSON.stringify(unanswered.rows[0]) ===
      JSON.stringify({ training_priorities: [], equipment_access: null, training_exclusions: [] }),
    JSON.stringify(unanswered.rows[0]),
  );
  await admin.query(
    "update public.users set training_priorities = array['glutes', 'back', 'arms'], equipment_access = 'dumbbells', training_exclusions = array['chest'] where id = $1",
    [userA],
  );
  const preferences = await admin.query(
    'select training_priorities, equipment_access, training_exclusions from public.users where id = $1',
    [userA],
  );
  record(
    'Three priorities, where they train and what they leave out are saved in order',
    JSON.stringify(preferences.rows[0]) ===
      JSON.stringify({
        training_priorities: ['glutes', 'back', 'arms'],
        equipment_access: 'dumbbells',
        training_exclusions: ['chest'],
      }),
    JSON.stringify(preferences.rows[0]),
  );
  await expectThrows(
    admin.query(
      "update public.users set training_priorities = array['glutes', 'back', 'arms', 'core'] where id = $1",
      [userA],
    ),
    'More than three priorities are rejected',
    /users_training_priorities_check/i,
  );
  await expectThrows(
    admin.query(
      "update public.users set training_priorities = array['balanced', 'glutes'] where id = $1",
      [userA],
    ),
    'Balanced Development goes on its own, never with another priority',
    /users_training_priorities_check/i,
  );
  await expectThrows(
    admin.query("update public.users set training_priorities = array['neck'] where id = $1", [
      userA,
    ]),
    'An unknown priority is rejected',
    /users_training_priorities_check/i,
  );
  await expectThrows(
    admin.query("update public.users set training_priorities = array['chest'] where id = $1", [
      userA,
    ]),
    "A priority can't be something they'd rather not train",
    /users_training_preferences_agree_check/i,
  );
  await expectThrows(
    admin.query("update public.users set equipment_access = 'home_gym' where id = $1", [userA]),
    'An unknown equipment answer is rejected',
    /users_equipment_access_check/i,
  );
  await expectThrows(
    admin.query("update public.users set training_exclusions = array['core'] where id = $1", [
      userA,
    ]),
    'Only the six areas can be left out -- never core, calves or forearms',
    /users_training_exclusions_check/i,
  );
  await admin.query(
    "update public.users set training_priorities = '{}', training_exclusions = array['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes'] where id = $1",
    [userA],
  );
  record(
    'Any of the six areas can be left out (Find My Split)',
    (
      await admin.query('select training_exclusions from public.users where id = $1', [userA])
    ).rows[0].training_exclusions.length === 6,
  );
  await expectThrows(
    admin.query("update public.users set training_priorities = array['back'] where id = $1", [
      userA,
    ]),
    'A priority is still never one left out',
    /users_training_preferences_agree_check/i,
  );
  await admin.query(
    "update public.users set training_priorities = array['balanced'], equipment_access = null, training_exclusions = '{}' where id = $1",
    [userA],
  );
  await admin.query("update public.users set training_priorities = '{}' where id = $1", [userA]);

  // ---- onboarding questions asked after sign-up (catch-up) ----
  const askedOf = async (user) =>
    (await admin.query('select questions_asked from public.users where id = $1', [user])).rows[0]
      .questions_asked;
  record('An account starts with no catch-up questions asked', (await askedOf(userA)).length === 0);
  await asUserCommitted(userA, (c) =>
    c.query("select public.mark_questions_asked(array['workoutFrequency', 'trainingComfort'])"),
  );
  await asUserCommitted(userA, (c) =>
    c.query("select public.mark_questions_asked(array['trainingComfort', 'averageWorkoutLength'])"),
  );
  record(
    "Questions asked are added to, each once, never anyone else's",
    JSON.stringify(await askedOf(userA)) ===
      JSON.stringify(['averageWorkoutLength', 'trainingComfort', 'workoutFrequency']) &&
      (await askedOf(userB)).length === 0,
    JSON.stringify(await askedOf(userA)),
  );
  await asUserCommitted(userA, (c) => c.query("select public.mark_questions_asked('{}')"));
  record('Asking nothing changes nothing', (await askedOf(userA)).length === 3);
  await expectThrows(
    asUser(userA, (c) => c.query("select public.mark_questions_asked(array['drop table'])")),
    'A question that is not a key is refused',
    /Unknown question/i,
  );
  await admin.query(
    "update public.users set questions_asked = array['trainingComfort'] where id = $1",
    [userB],
  );
  await asUserCommitted(userA, (c) =>
    c.query("update public.users set questions_asked = '{}' where id = $1", [userB]),
  );
  record(
    "Nobody changes anyone else's questions asked",
    JSON.stringify(await askedOf(userB)) === JSON.stringify(['trainingComfort']),
    JSON.stringify(await askedOf(userB)),
  );
  await admin.query("update public.users set questions_asked = '{}' where id = $1", [userB]);
  await expectThrows(
    (async () => {
      const c = connect();
      await c.connect();
      try {
        await c.query('begin');
        await c.query('set local role anon');
        await c.query("select public.mark_questions_asked(array['trainingComfort'])");
      } finally {
        await c.query('rollback').catch(() => {});
        await c.end();
      }
    })(),
    'Signed out, nothing can be marked asked',
    /permission denied/i,
  );
  await admin.query("update public.users set questions_asked = '{}' where id = $1", [userA]);

  // ---- membership tiers ----
  const tier = await admin.query('select membership_tier from public.users where id = $1', [userA]);
  record(
    'An account starts on the everything tier',
    tier.rows[0].membership_tier === 'everything',
    JSON.stringify(tier.rows[0]),
  );
  await admin.query("update public.users set membership_tier = 'workouts' where id = $1", [userA]);
  await expectThrows(
    admin.query("update public.users set membership_tier = 'platinum' where id = $1", [userA]),
    'An unknown membership tier is rejected',
    /violates check constraint/i,
  );
  await admin.query("update public.users set membership_tier = 'everything' where id = $1", [
    userA,
  ]);

  await expectThrows(
    admin.query('update public.users set workout_frequency_days = 9 where id = $1', [userA]),
    'An out-of-range workout_frequency_days is rejected by the format constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    admin.query(
      "update public.users set training_style_preference = 'ai_generated' where id = $1",
      [userA],
    ),
    'An invalid training_style_preference is rejected by the format constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    admin.query("update public.users set apple_health_preference = 'maybe' where id = $1", [userA]),
    'An invalid apple_health_preference is rejected by the format constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    admin.query(
      `update public.users set birthday = (current_date + interval '1 day') where id = $1`,
      [userA],
    ),
    'A future birthday is rejected by the format constraint',
    /violates check constraint/i,
  );

  // Reset to a clean, unanswered state so later tests aren't affected.
  await admin.query(
    `update public.users set
       gender = null, birthday = null, weight_value = null, height_value = null,
       height_unit = 'cm', fitness_goal = null, training_experience = null,
       workout_frequency_days = null, training_style_preference = null,
       email_opt_in = null, push_notifications_opt_in = null,
       apple_health_preference = null, onboarding_completed_at = null
     where id = $1`,
    [userA],
  );

  console.log('\nRunning exercise library tests...\n');

  const customExerciseId = await asUserCommitted(userA, async (client) => {
    const res = await client.query(
      "insert into public.exercises (name, muscle_group, created_by) values ('My Curl Variation', 'biceps', $1) returning id",
      [userA],
    );
    return res.rows[0].id;
  });

  // Two machines may share a name -- told apart by their photo, gym and grip -- and a deleted
  // one's name is free too.
  const reusable = await asUserCommitted(userA, async (client) => {
    const res = await client.query(
      "insert into public.exercises (name, muscle_group, created_by) values ('Reusable Name Check', 'biceps', $1) returning id",
      [userA],
    );
    return res.rows[0].id;
  });
  // Succeeds, or the insert throws and the run stops here.
  await asUserCommitted(userA, (client) =>
    client.query(
      "insert into public.exercises (name, muscle_group, created_by) values ('Reusable Name Check', 'biceps', $1)",
      [userA],
    ),
  );
  record('A second custom exercise may have the same name', true);
  await admin.query('update public.exercises set is_active = false where id = $1', [reusable]);
  // Succeeds, or the insert throws and the run stops here.
  await asUserCommitted(userA, (client) =>
    client.query(
      "insert into public.exercises (name, muscle_group, created_by) values ('Reusable Name Check', 'biceps', $1)",
      [userA],
    ),
  );
  console.log('[PASS] After a custom exercise is deleted, its name can be used again');

  // ---- what sets a machine apart: gym, how it feels, its handle ----
  // The same name at two gyms is two machines -- and at the same gym too, told apart by their
  // photo and grip.
  await admin.query(
    `insert into public.exercises (name, muscle_group, created_by, gym, feel_notes, attachment)
     values ('Leg Extension Gym Check', 'quadriceps', $1, 'Downtown', 'Feels heavier than Gym B', null),
            ('Leg Extension Gym Check', 'quadriceps', $1, 'Gym B', null, null)`,
    [userA],
  );
  record('The same exercise name can be used at two different gyms', true);
  await admin.query(
    "insert into public.exercises (name, muscle_group, created_by, gym, attachment) values ('Leg Extension Gym Check', 'quadriceps', $1, 'downtown', 'Toes in')",
    [userA],
  );
  record('The same exercise name can be used twice at the same gym', true);
  // exercise_machine_key(name, gym, grip, attachment, photo, load_type, pulley, pulley_position,
  // equipment) -- setup notes are deliberately not part of it.
  const key = (args) => `public.exercise_machine_key(${args})`;
  const machineKeys = (
    await admin.query(
      `select ${key("' Lat Pulldown ', 'Downtown', 'Wide grip', 'Lat bar', 'a.jpg', 'single_stack', 'heavier', 'high', 'cable'")} =
              ${key("'lat pulldown', 'downtown ', 'WIDE GRIP', 'lat bar', 'a.jpg', 'single_stack', 'heavier', 'high', 'cable'")} as same,
              ${key("'Lat Pulldown', 'Downtown', 'Wide grip', null, 'a.jpg', null, null, null, null")} =
              ${key("'Lat Pulldown', 'Downtown', 'Close grip', null, 'a.jpg', null, null, null, null")} as other_grip,
              ${key("'Lat Pulldown', 'Downtown', null, 'Rope', null, null, null, null, null")} =
              ${key("'Lat Pulldown', 'Downtown', null, 'V-handle', null, null, null, null, null")} as other_attachment,
              ${key("'Lat Pulldown', 'Downtown', 'Neutral grip', null, null, null, null, null, null")} =
              ${key("'Lat Pulldown', 'Downtown', null, 'Neutral grip', null, null, null, null, null")} as grip_or_handle,
              ${key("'Lat Pulldown', 'Downtown', null, null, 'a.jpg', null, null, null, null")} =
              ${key("'Lat Pulldown', 'Downtown', null, null, 'b.jpg', null, null, null, null")} as other_photo,
              ${key("'Lat Pulldown', 'Downtown', null, null, null, 'single_stack', null, null, null")} =
              ${key("'Lat Pulldown', 'Downtown', null, null, null, 'double_stack', null, null, null")} as other_load,
              ${key("'Lat Pulldown', 'Downtown', null, null, null, 'single_stack', 'heavier', null, null")} =
              ${key("'Lat Pulldown', 'Downtown', null, null, null, 'single_stack', 'lighter', null, null")} as other_pulley,
              ${key("'Lat Pulldown', 'Downtown', null, null, null, null, null, 'high', null")} =
              ${key("'Lat Pulldown', 'Downtown', null, null, null, null, null, 'low', null")} as other_pulley_position,
              ${key("'Curl', null, null, null, null, null, null, null, 'dumbbell'")} =
              ${key("'Curl', null, null, null, null, null, null, null, 'cable'")} as other_equipment`,
    )
  ).rows[0];
  record(
    'One machine is its name, gym, grip, attachment, photo, weight type, pulley, pulley position and equipment -- case and spaces aside, grip and handle never confused',
    machineKeys.same === true &&
      machineKeys.other_grip === false &&
      machineKeys.other_attachment === false &&
      machineKeys.grip_or_handle === false &&
      machineKeys.other_photo === false &&
      machineKeys.other_load === false &&
      machineKeys.other_pulley === false &&
      machineKeys.other_pulley_position === false &&
      machineKeys.other_equipment === false,
    JSON.stringify(machineKeys),
  );
  for (const [column, value, what] of [
    ['equipment', "'treadmill'", 'Equipment is one of the seven kinds -- nothing else'],
    [
      'pulley_position',
      "'medium'",
      "A pulley's position is high, mid, low, adjustable or other -- nothing else",
    ],
    ['grip', `'${'x'.repeat(61)}'`, 'A grip is kept short'],
    ['setup_details', `'${'x'.repeat(301)}'`, 'Setup notes are kept to 300 characters'],
  ]) {
    await expectThrows(
      admin.query(
        `insert into public.exercises (name, muscle_group, created_by, ${column}) values ('Setup Check', 'back', $1, ${value})`,
        [userA],
      ),
      what,
      /violates check constraint/i,
    );
  }

  // Two custom exercises of the same name told apart by their setup never share records.
  const [wideRow, closeRow] = (
    await admin.query(
      `insert into public.exercises (name, muscle_group, created_by, equipment, grip, attachment, pulley_position, setup_details)
       values ('Setup Row', 'back', $1, 'cable', 'Wide grip', 'Straight bar', 'mid', 'Seat height: 4'),
              ('Setup Row', 'back', $1, 'cable', 'Close grip', 'V-handle', 'low', null)
       returning id`,
      [userA],
    )
  ).rows.map((row) => row.id);
  const setupWorkout = (
    await admin.query(
      "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Setup PRs', now(), now()) returning id",
      [userA],
    )
  ).rows[0].id;
  for (const [index, exerciseId, weight] of [
    [1, wideRow, 60],
    [2, closeRow, 80],
  ]) {
    const we = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, $3) returning id',
        [setupWorkout, exerciseId, index],
      )
    ).rows[0].id;
    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, $2, 8, now())',
      [we, weight],
    );
  }
  const setupPrs = (
    await admin.query(
      'select exercise_id, best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = any($2::uuid[]) and reps = 8',
      [userA, [wideRow, closeRow]],
    )
  ).rows;
  const prOf = (id) => setupPrs.find((row) => row.exercise_id === id)?.best_weight_kg;
  record(
    'Two exercises of the same name with different setups keep their own records: 60 kg wide on the straight bar, 80 kg close on the V-handle',
    setupPrs.length === 2 && prOf(wideRow) === '60.00' && prOf(closeRow) === '80.00',
    JSON.stringify(setupPrs),
  );
  await expectThrows(
    admin.query(
      "insert into public.exercises (name, muscle_group, created_by, load_type) values ('Load Check', 'back', $1, 'cable')",
      [userA],
    ),
    'A machine is loaded by one stack, two, or plates -- nothing else',
    /violates check constraint/i,
  );
  await expectThrows(
    admin.query(
      "insert into public.exercises (name, muscle_group, created_by, pulley) values ('Pulley Check', 'back', $1, 'medium')",
      [userA],
    ),
    'The old pulley column, kept for the exercises that have one, is heavier or lighter -- nothing else',
    /violates check constraint/i,
  );
  await expectThrows(
    admin.query(
      "insert into public.exercises (name, muscle_group, created_by, attachment) values ('Long Handle Check', 'back', $1, $2)",
      [userA, 'x'.repeat(61)],
    ),
    "A machine's handle is kept short",
    /violates check constraint/i,
  );

  await asUser(userA, async (client) => {
    const res = await client.query(
      "update public.exercises set name = 'My Curl Variation v2' where id = $1",
      [customExerciseId],
    );
    const passed = res.rowCount === 1;
    record(
      'User A can update their own custom exercise via the existing RLS policy',
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query(
      "update public.exercises set name = 'Hacked Bench Press' where id = $1",
      [benchPress],
    );
    const passed = res.rowCount === 0;
    record(
      'User A cannot modify a built-in exercise via UPDATE',
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await asUser(userB, async (client) => {
    const res = await client.query(
      "update public.exercises set name = 'Stolen Curl' where id = $1",
      [customExerciseId],
    );
    const passed = res.rowCount === 0;
    record(
      "User B cannot modify User A's custom exercise via UPDATE",
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.exercises (name, muscle_group, created_by) values ('Spoofed Builtin', 'chest', null)",
      ),
    ),
    'User A cannot create a built-in exercise by spoofing created_by to null',
    RLS_ERROR,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.exercises (name, muscle_group, created_by) values ('Spoofed Owner', 'chest', $1)",
        [userB],
      ),
    ),
    'User A cannot create a custom exercise spoofing User B as the owner',
    RLS_ERROR,
  );

  await asUser(userB, async (client) => {
    expectRowCount(
      await client.query('select id from public.exercises where id = $1', [customExerciseId]),
      0,
      "User B cannot see User A's custom exercise",
    );
  });

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select id from public.exercises where id = $1', [benchPress]),
      1,
      'User A can see built-in exercises',
    );
  });

  await admin.query('begin');
  try {
    await admin.query('update public.exercises set is_active = false where id = $1', [
      customExerciseId,
    ]);
    await asClaims(admin, userA);
    expectRowCount(
      await admin.query('select id from public.exercises where id = $1', [customExerciseId]),
      1,
      'A deactivated custom exercise remains visible by id (historical integrity)',
    );
  } finally {
    await admin.query('reset role').catch(() => {});
    await admin.query('rollback').catch(() => {});
  }

  console.log('\nRunning ownership/isolation tests...\n');

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select id from public.workouts where id = $1', [fixtureA.workoutId]),
      1,
      'User A can access their own workout',
    );
  });

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select id from public.workouts where id = $1', [fixtureB.workoutId]),
      0,
      "User A cannot access User B's workout",
    );
  });

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select id from public.sets where id = $1', [fixtureB.setId]),
      0,
      "User A cannot access User B's sets",
    );
  });

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select id from public.food_logs where id = $1', [fixtureB.foodLogId]),
      0,
      "User A cannot access User B's nutrition logs",
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query("update public.workouts set name = 'hacked' where id = $1", [
      fixtureB.workoutId,
    ]);
    const passed = res.rowCount === 0;
    record(
      "User A cannot modify User B's workout via UPDATE",
      passed,
      passed ? undefined : `rowCount=${res.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query('insert into public.workouts (user_id, name) values ($1, $2)', [
        userB,
        'spoofed',
      ]),
    ),
    'User A cannot create a workout with a spoofed user_id',
    RLS_ERROR,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        'insert into public.sets (workout_exercise_id, user_id, set_index, weight_kg, reps) values ($1, $2, 99, 999, 1)',
        [fixtureB.workoutExerciseId, userA],
      ),
    ),
    "User A cannot attach a set to User B's workout_exercise by spoofing user_id",
    RLS_ERROR,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        'insert into public.workout_exercises (workout_id, exercise_id, user_id, order_index) values ($1, $2, $3, 99)',
        [fixtureB.workoutId, benchPress, userA],
      ),
    ),
    "User A cannot attach a workout_exercise to User B's workout",
    RLS_ERROR,
  );

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select * from public.admin_users'),
      0,
      'Normal users cannot read admin_users',
    );
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query("insert into public.admin_users (user_id, role) values ($1, 'full_admin')", [
        userA,
      ]),
    ),
    'User A cannot grant themself admin via INSERT',
    RLS_ERROR,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.subscriptions (user_id, revenuecat_customer_id, status) values ($1, 'fake', 'active')",
        [userA],
      ),
    ),
    'User A cannot create their own subscription row',
    RLS_ERROR,
  );

  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select * from public.subscription_events'),
      0,
      'Normal users cannot read subscription_events',
    );
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.subscription_events (id, event_type, app_user_id, occurred_at, payload) values ('evt_fake', 'INITIAL_PURCHASE', $1, now(), '{}'::jsonb)",
        [userA],
      ),
    ),
    'User A cannot fabricate a subscription_events row (audit log integrity)',
    RLS_ERROR,
  );

  console.log('\nRunning workout logging tests (Phase 3)...\n');

  await asUser(userB, async (client) => {
    expectRowCount(
      await client.query('select id from public.workout_exercises where id = $1', [
        fixtureA.workoutExerciseId,
      ]),
      0,
      "User B cannot access User A's workout_exercises",
    );
  });

  // One-active-workout-per-user: fixtureA/fixtureB's fixture workouts are
  // already active (completed_at is null), so a second active workout for
  // the same user should be rejected by the partial unique index.
  await expectThrows(
    asUserCommitted(userA, (client) =>
      client.query("insert into public.workouts (user_id, name) values ($1, 'Second Active')", [
        userA,
      ]),
    ),
    'User A cannot have two simultaneous active (incomplete) workouts',
    /duplicate key|unique constraint/i,
  );

  await asUserCommitted(userA, async (client) => {
    await client.query('update public.workouts set completed_at = now() where id = $1', [
      fixtureA.workoutId,
    ]);
    const res = await client.query(
      "insert into public.workouts (user_id, name) values ($1, 'New Active Workout') returning id",
      [userA],
    );
    record(
      'Completing the active workout frees the slot for a new one',
      res.rowCount === 1,
      `rowCount=${res.rowCount}`,
    );
    // Regular users have no DELETE policy on workouts (soft-delete only via
    // UPDATE, matching the schema's design) -- so cleanup here completes the
    // extra workout too, freeing the slot back for fixtureA, rather than
    // trying to hard-delete it.
    await client.query('update public.workouts set completed_at = now() where id = $1', [
      res.rows[0].id,
    ]);
    await client.query('update public.workouts set completed_at = null where id = $1', [
      fixtureA.workoutId,
    ]);
  });

  // Reordering exercises: the mobile app sends a single bulk upsert (one
  // PostgREST request = one transaction) covering every reordered row. Since
  // the (workout_id, order_index) uniqueness constraint is
  // "deferrable initially deferred", it's only checked at commit -- not
  // after each row within the statement -- so a same-statement swap of two
  // rows' order_index values should succeed even though an intermediate
  // state would otherwise collide. This test exists specifically to verify
  // that assumption against a real database before the mobile app relies on
  // it.
  await asUserCommitted(userA, async (client) => {
    const squatWe = (
      await client.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 2) returning id',
        [fixtureA.workoutId, squat],
      )
    ).rows[0];

    // Single statement, single request: swap order_index 1<->2 for the two
    // rows via one multi-row INSERT ... ON CONFLICT (id) DO UPDATE, exactly
    // mirroring what a bulk supabase-js .upsert() call sends.
    await client.query(
      `insert into public.workout_exercises (id, workout_id, exercise_id, order_index)
       values ($1, $2, $3, 2), ($4, $2, $5, 1)
       on conflict (id) do update set order_index = excluded.order_index`,
      [fixtureA.workoutExerciseId, fixtureA.workoutId, benchPress, squatWe.id, squat],
    );

    const rows = (
      await client.query(
        'select id, order_index from public.workout_exercises where workout_id = $1 order by order_index',
        [fixtureA.workoutId],
      )
    ).rows;
    const passed =
      rows.length === 2 && rows[0].id === squatWe.id && rows[1].id === fixtureA.workoutExerciseId;
    record(
      'Bulk single-statement upsert can swap order_index values without tripping the deferred unique constraint',
      passed,
      passed ? undefined : `got ${JSON.stringify(rows)}`,
    );

    // Restore original ordering for later tests/fixtures.
    await client.query(
      `insert into public.workout_exercises (id, workout_id, exercise_id, order_index)
       values ($1, $2, $3, 1), ($4, $2, $5, 2)
       on conflict (id) do update set order_index = excluded.order_index`,
      [fixtureA.workoutExerciseId, fixtureA.workoutId, benchPress, squatWe.id, squat],
    );
    await client.query('delete from public.workout_exercises where id = $1', [squatWe.id]);
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps) values ($1, 99, -10, 5)',
        [fixtureA.workoutExerciseId],
      ),
    ),
    'A non-positive weight is rejected by the check constraint',
    /violates check constraint/i,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps) values ($1, 99, 100, 0)',
        [fixtureA.workoutExerciseId],
      ),
    ),
    'A non-positive rep count is rejected by the check constraint',
    /violates check constraint/i,
  );

  // A removed exercise is soft-deleted, not hard-deleted, so its row -- and the order
  // index it held -- still exists. workout_exercises' (workout_id, order_index) unique
  // constraint applies to it too. The next order index for a new exercise must be
  // computed from every order index the workout has ever used, including removed
  // exercises', never just the currently visible ones -- otherwise re-adding one after
  // removing the highest-ordered exercise collides with its still-reserved slot.
  //
  // Each step below is its own asUserCommitted call -- its own committed transaction,
  // same as the real app's separate requests -- since the unique constraint is
  // deferrable initially deferred: bundling these into one transaction would only
  // check it once, at that transaction's own single commit, not after each insert.
  {
    const orderWorkout = await asUserCommitted(
      userA,
      async (client) =>
        (
          await client.query(
            "insert into public.workouts (user_id, name, completed_at) values ($1, 'Order Index Check', now()) returning id",
            [userA],
          )
        ).rows[0],
    );
    const highest = await asUserCommitted(
      userA,
      async (client) =>
        (
          await client.query(
            'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 3) returning id',
            [orderWorkout.id, benchPress],
          )
        ).rows[0],
    );
    await asUserCommitted(userA, (client) =>
      client.query('update public.workout_exercises set deleted_at = now() where id = $1', [
        highest.id,
      ]),
    );
    await expectThrows(
      asUserCommitted(userA, (client) =>
        client.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 3)',
          [orderWorkout.id, benchPress],
        ),
      ),
      "A removed exercise's order index is still reserved by its soft-deleted row",
      /duplicate key|unique constraint/i,
    );
    try {
      await asUserCommitted(userA, (client) =>
        client.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 4)',
          [orderWorkout.id, benchPress],
        ),
      );
      record(
        'Continuing past every order index ever used, including removed exercises, always succeeds',
        true,
      );
    } catch (err) {
      record(
        'Continuing past every order index ever used, including removed exercises, always succeeds',
        false,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log('\nRunning set completion-state tests...\n');

  // Own isolated exercise, not shared with any other test's PR expectations
  // (PRs are global per user+exercise across every workout) -- added as a
  // second exercise onto fixtureA's existing workout rather than creating a
  // new one, since a user can only have one active (incomplete) workout at
  // a time (workouts_one_active_per_user) and fixtureA's is already active.
  // A weighted exercise: these checks are about weighted PRs (Pull-Up itself is reps-only).
  const pullUp = (
    await admin.query("select id from public.exercises where name = 'Weighted Pull-Up'")
  ).rows[0].id;

  const setCompletionFixture = await asUserCommitted(userA, async (client) => {
    const we = (
      await client.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 99) returning id',
        [fixtureA.workoutId, pullUp],
      )
    ).rows[0];
    return { workoutExerciseId: we.id };
  });

  let blankSetId;
  await asUserCommitted(userA, async (client) => {
    const blank = (
      await client.query(
        'insert into public.sets (workout_exercise_id, set_index) values ($1, 1) returning id, weight_kg, reps, completed_at',
        [setCompletionFixture.workoutExerciseId],
      )
    ).rows[0];
    record(
      'A blank (planned) set can be created with no weight/reps/completed_at',
      blank.weight_kg === null && blank.reps === null && blank.completed_at === null,
      `got weight_kg=${blank.weight_kg} reps=${blank.reps} completed_at=${blank.completed_at}`,
    );
    blankSetId = blank.id;
  });

  const prBeforeCompletion = await admin.query(
    'select 1 from public.rep_prs where user_id = $1 and exercise_id = $2',
    [userA, pullUp],
  );
  record(
    'A blank set does not create a rep PR',
    prBeforeCompletion.rowCount === 0,
    `got ${prBeforeCompletion.rowCount} rows`,
  );

  await asUserCommitted(userA, async (client) => {
    const completed = (
      await client.query(
        `update public.sets set weight_kg = 50, reps = 8, completed_at = now()
         where id = $1 returning weight_kg, reps, completed_at`,
        [blankSetId],
      )
    ).rows[0];
    record(
      'Filling in weight/reps and completing a previously-blank set succeeds',
      completed.weight_kg === '50.00' && completed.reps === 8 && completed.completed_at !== null,
      `got weight_kg=${completed.weight_kg} reps=${completed.reps} completed_at=${completed.completed_at}`,
    );
  });

  const prAfterCompletion = await admin.query(
    'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
    [userA, pullUp],
  );
  record(
    'Completing a set with real values now creates its rep PR',
    prAfterCompletion.rows[0]?.best_weight_kg === '50.00',
    `got ${prAfterCompletion.rows[0]?.best_weight_kg}`,
  );

  console.log('\nRunning workout split tests...\n');

  const splitA = await asUserCommitted(userA, async (client) => {
    const res = await client.query(
      "insert into public.workout_splits (user_id, name) values ($1, 'PPL - Hypertrophy') returning id",
      [userA],
    );
    return res.rows[0];
  });

  const pushDay = await asUserCommitted(userA, async (client) => {
    const res = await client.query(
      'insert into public.workout_split_days (workout_split_id, name, order_index) values ($1, $2, 1) returning id',
      [splitA.id, 'Push'],
    );
    return res.rows[0];
  });

  await asUserCommitted(userA, (client) =>
    client.query(
      "insert into public.workout_split_day_muscle_groups (workout_split_day_id, muscle_group) values ($1, 'chest'), ($1, 'shoulders'), ($1, 'triceps')",
      [pushDay.id],
    ),
  );

  await asUser(userA, async (client) => {
    const res = await client.query(
      'select muscle_group from public.workout_split_day_muscle_groups where workout_split_day_id = $1 order by muscle_group',
      [pushDay.id],
    );
    const passed = res.rows.map((r) => r.muscle_group).join(',') === 'chest,shoulders,triceps';
    record(
      "User A can create a split with a day and that day's muscle groups",
      passed,
      passed ? undefined : `got ${JSON.stringify(res.rows)}`,
    );
  });

  // split_muscle_group is deliberately a small, general vocabulary (Chest/
  // Back/Shoulders/Biceps/Triceps/Forearms/Abs/Quads/Hamstrings/Glutes/
  // Calves -- legs deliberately split into 4 specific categories rather
  // than one general "legs") -- prove both that every remaining value is
  // accepted and that an old, no-longer-valid value (a finer-grained value
  // from before the general-vocabulary migration, and the interim general
  // "legs" value from before it was split back out) is rejected.
  await asUserCommitted(userA, (client) =>
    client.query(
      `insert into public.workout_split_day_muscle_groups (workout_split_day_id, muscle_group)
       values ($1, 'back'), ($1, 'biceps'), ($1, 'forearms'), ($1, 'abs'),
              ($1, 'quads'), ($1, 'hamstrings'), ($1, 'glutes'), ($1, 'calves')`,
      [pushDay.id],
    ),
  );
  await asUser(userA, async (client) => {
    const res = await client.query(
      'select count(*)::int as count from public.workout_split_day_muscle_groups where workout_split_day_id = $1',
      [pushDay.id],
    );
    record(
      'Every general split_muscle_group value is accepted (full 11-value enum coverage)',
      res.rows[0]?.count === 11,
      `got ${res.rows[0]?.count}`,
    );
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.workout_split_day_muscle_groups (workout_split_day_id, muscle_group) values ($1, 'front_delts')",
        [pushDay.id],
      ),
    ),
    "The old, finer-grained 'front_delts' value is no longer valid for split_muscle_group",
    /invalid input value for enum/i,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.workout_split_day_muscle_groups (workout_split_day_id, muscle_group) values ($1, 'legs')",
        [pushDay.id],
      ),
    ),
    "The interim general 'legs' value is no longer valid now that it's split into specific categories",
    /invalid input value for enum/i,
  );

  await asUser(userA, async (client) => {
    const res = await client.query('select user_id from public.workout_split_days where id = $1', [
      pushDay.id,
    ]);
    record(
      "A split day's user_id is auto-derived from its parent split, not left null",
      res.rows[0]?.user_id === userA,
      `got ${res.rows[0]?.user_id}`,
    );
  });

  await asUser(userB, async (client) => {
    expectRowCount(
      await client.query('select id from public.workout_splits where id = $1', [splitA.id]),
      0,
      "User B cannot see User A's workout split",
    );
    expectRowCount(
      await client.query('select id from public.workout_split_days where id = $1', [pushDay.id]),
      0,
      "User B cannot see User A's split day",
    );
  });

  await asUser(userB, async (client) => {
    const upd = await client.query(
      "update public.workout_splits set name = 'hacked' where id = $1",
      [splitA.id],
    );
    record(
      "User B cannot rename User A's workout split via UPDATE",
      upd.rowCount === 0,
      `rowCount=${upd.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userB, (client) =>
      client.query(
        'insert into public.workout_split_days (workout_split_id, name, order_index) values ($1, $2, 99)',
        [splitA.id, 'Hacked Day'],
      ),
    ),
    "User B cannot attach a day to User A's split",
    RLS_ERROR,
  );

  await asUserCommitted(userA, (client) =>
    client.query('update public.users set active_workout_split_id = $1 where id = $2', [
      splitA.id,
      userA,
    ]),
  );
  await asUser(userA, async (client) => {
    const res = await client.query(
      'select active_workout_split_id from public.users where id = $1',
      [userA],
    );
    record(
      'User A can set their own active workout split',
      res.rows[0]?.active_workout_split_id === splitA.id,
      `got ${res.rows[0]?.active_workout_split_id}`,
    );
  });

  // User B can update their own users row (RLS allows id = auth.uid()), but
  // cannot point active_workout_split_id at User A's split -- the
  // owner-mismatch guard trigger nulls the spoofed reference out.
  await asUserCommitted(userB, (client) =>
    client.query('update public.users set active_workout_split_id = $1 where id = $2', [
      splitA.id,
      userB,
    ]),
  );
  await asUser(userB, async (client) => {
    const res = await client.query(
      'select active_workout_split_id from public.users where id = $1',
      [userB],
    );
    record(
      "User B cannot set their active split to User A's split (owner-mismatch guard nulls it)",
      res.rows[0]?.active_workout_split_id === null,
      `got ${res.rows[0]?.active_workout_split_id}`,
    );
  });

  // Tag fixtureA's own workout with pushDay -- a legitimate same-user tag.
  await asUserCommitted(userA, (client) =>
    client.query('update public.workouts set workout_split_day_id = $1 where id = $2', [
      pushDay.id,
      fixtureA.workoutId,
    ]),
  );
  await asUser(userA, async (client) => {
    const res = await client.query(
      'select workout_split_day_id from public.workouts where id = $1',
      [fixtureA.workoutId],
    );
    record(
      'User A can tag their own workout with their own split day',
      res.rows[0]?.workout_split_day_id === pushDay.id,
      `got ${res.rows[0]?.workout_split_day_id}`,
    );
  });

  // User B cannot tag their own workout with User A's split day -- even
  // though B owns the workout row (so RLS alone would allow the UPDATE),
  // the owner-mismatch guard trigger nulls the spoofed reference out.
  await asUserCommitted(userB, (client) =>
    client.query('update public.workouts set workout_split_day_id = $1 where id = $2', [
      pushDay.id,
      fixtureB.workoutId,
    ]),
  );
  await asUser(userB, async (client) => {
    const res = await client.query(
      'select workout_split_day_id from public.workouts where id = $1',
      [fixtureB.workoutId],
    );
    record(
      "User B cannot tag their workout with User A's split day (owner-mismatch guard nulls it)",
      res.rows[0]?.workout_split_day_id === null,
      `got ${res.rows[0]?.workout_split_day_id}`,
    );
  });

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        "insert into public.workout_split_day_muscle_groups (workout_split_day_id, muscle_group) values ($1, 'not_a_real_group')",
        [pushDay.id],
      ),
    ),
    'An invalid muscle group is rejected by the enum type',
    /invalid input value for enum/i,
  );

  // Deleting the split cascades to its days/muscle groups and clears
  // dependent references rather than blocking the delete.
  await asUserCommitted(userA, (client) =>
    client.query('delete from public.workout_splits where id = $1', [splitA.id]),
  );
  await asUser(userA, async (client) => {
    expectRowCount(
      await client.query('select id from public.workout_split_days where id = $1', [pushDay.id]),
      0,
      'Deleting a split cascades to its days',
    );
    expectRowCount(
      await client.query(
        'select id from public.workout_split_day_muscle_groups where workout_split_day_id = $1',
        [pushDay.id],
      ),
      0,
      "Deleting a split cascades to its days' muscle groups",
    );
    const userRow = await client.query(
      'select active_workout_split_id from public.users where id = $1',
      [userA],
    );
    record(
      "Deleting the active split clears the user's active_workout_split_id rather than blocking",
      userRow.rows[0]?.active_workout_split_id === null,
      `got ${userRow.rows[0]?.active_workout_split_id}`,
    );
    const workoutRow = await client.query(
      'select workout_split_day_id from public.workouts where id = $1',
      [fixtureA.workoutId],
    );
    record(
      "Deleting the split day clears the workout's workout_split_day_id rather than blocking",
      workoutRow.rows[0]?.workout_split_day_id === null,
      `got ${workoutRow.rows[0]?.workout_split_day_id}`,
    );
  });

  console.log('\nRunning historical-integrity tests...\n');

  await admin.query('begin');
  try {
    await admin.query('update public.exercises set is_active = false where id = $1', [benchPress]);
    await asClaims(admin, userA);
    expectRowCount(
      await admin.query(
        `select e.name from public.workout_exercises we
         join public.exercises e on e.id = we.exercise_id
         where we.id = $1`,
        [fixtureA.workoutExerciseId],
      ),
      1,
      'Deactivated exercise is still visible through a historical workout',
    );
    await admin.query('reset role');
    await expectThrows(
      admin.query('delete from public.exercises where id = $1', [benchPress]),
      'Deactivated exercise referenced by history cannot be hard-deleted',
      /foreign key|violat/i,
    );
  } finally {
    await admin.query('reset role').catch(() => {});
    await admin.query('rollback').catch(() => {});
  }

  await admin.query('begin');
  try {
    await admin.query('update public.foods set calories = calories + 500 where id = $1', [
      testFood,
    ]);
    await asClaims(admin, userA);
    const snap = await admin.query('select calories from public.food_logs where id = $1', [
      fixtureA.foodLogWithSourceId,
    ]);
    const passed = snap.rows[0] && Number(snap.rows[0].calories) === 200;
    record(
      'Food log snapshot unchanged after source food is edited',
      Boolean(passed),
      passed ? undefined : `calories=${snap.rows[0]?.calories}`,
    );
  } finally {
    await admin.query('reset role').catch(() => {});
    await admin.query('rollback').catch(() => {});
  }

  console.log('\nRunning PR/1RM recompute engine tests...\n');

  await admin.query('begin');
  try {
    await asClaims(admin, userA);

    // completed_at is set at creation (rather than left active) purely so
    // this doesn't collide with fixtureA's own already-active workout under
    // the one-active-workout-per-user constraint -- PR recomputation itself
    // doesn't care about completed_at at all, only deleted_at/performed_at.
    const w = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'PR Test Workout', now(), now()) returning id",
        [userA],
      )
    ).rows[0];
    const we = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [w.id, squat],
      )
    ).rows[0];

    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 100, 5, now())',
      [we.id],
    );
    const set110 = (
      await admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 2, 110, 5, now()) returning id',
        [we.id],
      )
    ).rows[0];

    let pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Rep-count PR reflects the heaviest 5-rep set (110kg)',
      pr.rows[0]?.best_weight_kg === '110.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );

    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 3, 140, 1, now())',
      [we.id],
    );

    let orm = await admin.query(
      'select weight_kg from public.one_rep_maxes where user_id = $1 and exercise_id = $2',
      [userA, squat],
    );
    record(
      'True 1RM recorded from the single 1-rep set (140kg)',
      orm.rows[0]?.weight_kg === '140.00',
      `got ${orm.rows[0]?.weight_kg}`,
    );

    expectRowCount(
      await admin.query(
        'select 1 from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 1',
        [userA, squat],
      ),
      0,
      'The 1-rep set is not duplicated into rep_prs',
    );

    await admin.query('update public.sets set deleted_at = now() where id = $1', [set110.id]);
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Soft-deleting the PR set recomputes down to the remaining set (100kg)',
      pr.rows[0]?.best_weight_kg === '100.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );

    await admin.query('update public.sets set deleted_at = null where id = $1', [set110.id]);
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Restoring the set recomputes the PR back up (110kg)',
      pr.rows[0]?.best_weight_kg === '110.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );

    // A warm-up counts toward nothing: marking the 110kg set one drops the PR to 100kg, a heavier
    // warm-up never becomes one, and unmarking puts the 110kg PR straight back.
    await admin.query('update public.sets set is_warmup = true where id = $1', [set110.id]);
    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_warmup) values ($1, 4, 130, 5, now(), true)',
      [we.id],
    );
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'A warm-up set is never a PR: marking the 110kg set a warm-up drops it to 100kg, and a 130kg warm-up never counts',
      pr.rows[0]?.best_weight_kg === '100.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );
    await admin.query('update public.sets set is_warmup = false where id = $1', [set110.id]);
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Unmarking the warm-up puts its PR straight back (110kg)',
      pr.rows[0]?.best_weight_kg === '110.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );
    await admin.query(
      'update public.sets set deleted_at = now() where workout_exercise_id = $1 and set_index = 4',
      [we.id],
    );

    // Drop sets are part of the set before them: their volume counts, but never as a set of their
    // own, and never as a PR or a true 1RM, however heavy.
    const totalsOf = async () => {
      await admin.query('reset role');
      const row = (
        await admin.query(
          'select total_sets, total_volume_kg from public.person_profile_totals($1, true)',
          [userA],
        )
      ).rows[0];
      await asClaims(admin, userA);
      return row;
    };
    const beforeDrops = await totalsOf();
    const drop = (
      await admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_drop) values ($1, 5, 120, 5, now(), true) returning id',
        [we.id],
      )
    ).rows[0];
    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_drop) values ($1, 6, 150, 1, now(), true)',
      [we.id],
    );
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    orm = await admin.query(
      'select weight_kg from public.one_rep_maxes where user_id = $1 and exercise_id = $2',
      [userA, squat],
    );
    record(
      'A drop set is never a PR or a true 1RM: a 120kg x 5 and a 150kg x 1 drop leave them at 110kg and 140kg',
      pr.rows[0]?.best_weight_kg === '110.00' && orm.rows[0]?.weight_kg === '140.00',
      `got ${pr.rows[0]?.best_weight_kg} and ${orm.rows[0]?.weight_kg}`,
    );
    const withDrops = await totalsOf();
    record(
      "A drop set adds its volume but isn't a set of its own in a profile's totals",
      withDrops.total_sets === beforeDrops.total_sets &&
        Number(withDrops.total_volume_kg) - Number(beforeDrops.total_volume_kg) === 750,
      `sets ${beforeDrops.total_sets} -> ${withDrops.total_sets}, volume ${beforeDrops.total_volume_kg} -> ${withDrops.total_volume_kg}`,
    );
    await expectThrowsInTransaction(
      admin,
      () => admin.query('update public.sets set is_warmup = true where id = $1', [drop.id]),
      'A set is never both a warm-up and a drop set',
      /sets_warmup_or_drop/,
    );

    // move_sets puts sets at new places in one go: two sets can swap slots, which a plain update
    // of each would refuse (sets_live_slot_key).
    const slotIds = async () =>
      Object.fromEntries(
        (
          await admin.query(
            'select set_index, id from public.sets where workout_exercise_id = $1 and deleted_at is null',
            [we.id],
          )
        ).rows.map((row) => [row.set_index, row.id]),
      );
    const before = await slotIds();
    await admin.query('select public.move_sets($1)', [
      JSON.stringify([
        { id: before[2], setIndex: 3 },
        { id: before[3], setIndex: 2 },
      ]),
    ]);
    const swapped = await slotIds();
    record(
      'move_sets swaps two sets of an exercise in one go',
      swapped[2] === before[3] && swapped[3] === before[2],
      JSON.stringify(swapped),
    );
    await expectThrowsInTransaction(
      admin,
      () =>
        admin.query('select public.move_sets($1)', [
          JSON.stringify([
            { id: before[2], setIndex: 2 },
            { id: randomUUID(), setIndex: 9 },
          ]),
        ]),
      "move_sets moves nothing when a set can't be found (another person's, under RLS, or none)",
      /a set to move was not found/,
    );
    await admin.query('select public.move_sets($1)', [
      JSON.stringify([
        { id: before[2], setIndex: 2 },
        { id: before[3], setIndex: 3 },
      ]),
    ]);
    await admin.query(
      'update public.sets set deleted_at = now() where workout_exercise_id = $1 and is_drop',
      [we.id],
    );

    // A person's own exercise, done one side at a time, takes drop sets like a built-in: each
    // side of a drop is its own row at the drop's place (sets_live_slot_key is per side), a set
    // waiting below moves down with both its sides at once (move_sets), and a drop adds both
    // sides' volume but is never a PR or a set of its own.
    const ownSingleArm = (
      await admin.query(
        "insert into public.exercises (name, muscle_group, created_by, movement_type, logging_style, gym) values ('Single-Arm Cable Row', 'back', $1, 'unilateral', 'alternating', 'Downtown') returning id",
        [userA],
      )
    ).rows[0].id;
    const uniWe = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 2) returning id',
        [w.id, ownSingleArm],
      )
    ).rows[0];
    const uniSet = async (setIndex, side, weight, reps, isDrop = false) =>
      (
        await admin.query(
          `insert into public.sets (workout_exercise_id, set_index, side, weight_kg, reps, completed_at, is_drop)
           values ($1, $2, $3, $4, $5, case when $6::boolean then now() end, $7) returning id`,
          [uniWe.id, setIndex, side, weight, reps, weight !== null, isDrop],
        )
      ).rows[0].id;
    await uniSet(1, 'left', 50, 10);
    await uniSet(1, 'right', 50, 10);
    const waitingLeft = await uniSet(2, 'left', null, null);
    const waitingRight = await uniSet(2, 'right', null, null);
    const uniBefore = await totalsOf();
    await admin.query('select public.move_sets($1)', [
      JSON.stringify([
        { id: waitingLeft, setIndex: 3 },
        { id: waitingRight, setIndex: 3 },
      ]),
    ]);
    await uniSet(2, 'left', 40, 12, true);
    await uniSet(2, 'right', 40, 12, true);
    const uniSlots = (
      await admin.query(
        'select set_index, side::text as side, is_drop from public.sets where workout_exercise_id = $1 and deleted_at is null order by set_index, side::text',
        [uniWe.id],
      )
    ).rows
      .map((row) => `${row.set_index}${row.side[0]}${row.is_drop ? 'd' : ''}`)
      .join(' ');
    record(
      "A person's own unilateral exercise takes a drop on both sides, the set waiting below moving down with both of its",
      uniSlots === '1l 1r 2ld 2rd 3l 3r',
      uniSlots,
    );
    const uniPr = async (reps) =>
      (
        await admin.query(
          'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = $3',
          [userA, ownSingleArm, reps],
        )
      ).rows[0]?.best_weight_kg ?? null;
    const uniPr10 = await uniPr(10);
    const uniPr12 = await uniPr(12);
    record(
      "A drop on one's own unilateral exercise is never a PR: its 10-rep PR stays the working set's 50kg, and the 12-rep drop makes none",
      uniPr10 === '50.00' && uniPr12 === null,
      `10 reps: ${uniPr10}, 12 reps: ${uniPr12}`,
    );
    const uniAfter = await totalsOf();
    record(
      "A unilateral drop adds both sides' volume (2 x 40kg x 12) and no set",
      uniAfter.total_sets === uniBefore.total_sets &&
        Number(uniAfter.total_volume_kg) - Number(uniBefore.total_volume_kg) === 960,
      `sets ${uniBefore.total_sets} -> ${uniAfter.total_sets}, volume ${uniBefore.total_volume_kg} -> ${uniAfter.total_volume_kg}`,
    );
    await admin.query('update public.sets set deleted_at = now() where workout_exercise_id = $1', [
      uniWe.id,
    ]);

    await admin.query('update public.workouts set deleted_at = now() where id = $1', [w.id]);
    expectRowCount(
      await admin.query(
        'select 1 from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
        [userA, squat],
      ),
      0,
      'Deleting the workout removes the now-unqualified PR entirely',
    );

    await admin.query('update public.workouts set deleted_at = null where id = $1', [w.id]);
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Restoring the workout recomputes the PR again (110kg)',
      pr.rows[0]?.best_weight_kg === '110.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );

    // A set counts toward PRs only while it's ticked. Un-ticking in the live
    // workout clears completed_at but keeps the weight and reps it was logged
    // with, so the PR must come from the completion, not from the values.
    await admin.query('update public.sets set completed_at = null where id = $1', [set110.id]);
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Un-ticking the PR set (weight and reps kept) recomputes down to the completed set (100kg)',
      pr.rows[0]?.best_weight_kg === '100.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );

    await admin.query('update public.sets set completed_at = now() where id = $1', [set110.id]);
    pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, squat],
    );
    record(
      'Ticking it again restores the PR (110kg)',
      pr.rows[0]?.best_weight_kg === '110.00',
      `got ${pr.rows[0]?.best_weight_kg}`,
    );

    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps) values ($1, 4, 200, 3)',
      [we.id],
    );
    expectRowCount(
      await admin.query(
        'select 1 from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 3',
        [userA, squat],
      ),
      0,
      'A set with a weight and reps that was never ticked creates no PR',
    );

    await admin.query(
      'update public.sets set completed_at = null where workout_exercise_id = $1 and reps = 1',
      [we.id],
    );
    expectRowCount(
      await admin.query(
        'select 1 from public.one_rep_maxes where user_id = $1 and exercise_id = $2',
        [userA, squat],
      ),
      0,
      'Un-ticking the only single-rep set removes the true 1RM',
    );
    await admin.query(
      'update public.sets set completed_at = now() where workout_exercise_id = $1 and reps = 1',
      [we.id],
    );
    orm = await admin.query(
      'select weight_kg from public.one_rep_maxes where user_id = $1 and exercise_id = $2',
      [userA, squat],
    );
    record(
      'Ticking the single-rep set again restores the true 1RM (140kg)',
      orm.rows[0]?.weight_kg === '140.00',
      `got ${orm.rows[0]?.weight_kg}`,
    );

    // completed_at set at creation, same reasoning as the "PR Test Workout"
    // above -- avoids colliding with the one-active-workout-per-user index.
    const wD = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'PR Edge Case Workout', now(), now()) returning id",
        [userA],
      )
    ).rows[0];
    const weD = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [wD.id, deadlift],
      )
    ).rows[0];

    const set8a = (
      await admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 150, 8, now()) returning id',
        [weD.id],
      )
    ).rows[0];

    let pr8 = await admin.query(
      'select best_weight_kg, source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
      [userA, deadlift],
    );
    record(
      '8-rep PR is created from the first qualifying 8-rep set (150kg)',
      pr8.rows[0]?.best_weight_kg === '150.00',
      `got ${pr8.rows[0]?.best_weight_kg}`,
    );

    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 2, 140, 8, now())',
      [weD.id],
    );
    pr8 = await admin.query(
      'select best_weight_kg, source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
      [userA, deadlift],
    );
    record(
      'A lighter set at the same rep count does not replace the PR',
      pr8.rows[0]?.best_weight_kg === '150.00' && pr8.rows[0]?.source_set_id === set8a.id,
      `weight=${pr8.rows[0]?.best_weight_kg}, source=${pr8.rows[0]?.source_set_id}`,
    );

    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 3, 160, 6, now())',
      [weD.id],
    );
    const pr6 = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 6',
      [userA, deadlift],
    );
    const pr8Still = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
      [userA, deadlift],
    );
    record(
      'A different rep count maintains an independent PR (6-rep and 8-rep coexist)',
      pr6.rows[0]?.best_weight_kg === '160.00' && pr8Still.rows[0]?.best_weight_kg === '150.00',
      `6-rep=${pr6.rows[0]?.best_weight_kg}, 8-rep=${pr8Still.rows[0]?.best_weight_kg}`,
    );

    expectRowCount(
      await admin.query(
        'select 1 from public.one_rep_maxes where user_id = $1 and exercise_id = $2',
        [userA, deadlift],
      ),
      0,
      'A set above 1 rep never creates a true 1RM',
    );

    await admin.query('update public.sets set weight_kg = 170 where id = $1', [set8a.id]);
    pr8 = await admin.query(
      'select best_weight_kg, source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
      [userA, deadlift],
    );
    record(
      "Editing a set's weight recomputes its rep-count PR",
      pr8.rows[0]?.best_weight_kg === '170.00' && pr8.rows[0]?.source_set_id === set8a.id,
      `got ${pr8.rows[0]?.best_weight_kg}`,
    );

    // set8a (currently the 8-rep PR at 170kg) moves to 6 reps. The other
    // 8-rep set inserted earlier (140kg) is still qualifying, so the 8-rep
    // PR must fall back to it rather than disappear -- and the 6-rep PR
    // must pick up set8a's new 170kg, since that beats the existing 160kg
    // 6-rep set.
    await admin.query('update public.sets set reps = 6 where id = $1', [set8a.id]);
    const pr8AfterMove = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
      [userA, deadlift],
    );
    const pr6Moved = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 6',
      [userA, deadlift],
    );
    record(
      "Editing a set's reps moves it out of its old rep-count PR slot and into the new one",
      pr8AfterMove.rows[0]?.best_weight_kg === '140.00' &&
        pr6Moved.rows[0]?.best_weight_kg === '170.00',
      `8-rep=${pr8AfterMove.rows[0]?.best_weight_kg}, 6-rep=${pr6Moved.rows[0]?.best_weight_kg}`,
    );

    // Workout date (performed_at) changes and tie-break ordering.
    const dateEarly = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Date Early', '2024-01-01T00:00:00Z', now()) returning id",
        [userA],
      )
    ).rows[0];
    const weEarly = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [dateEarly.id, overheadPress],
      )
    ).rows[0];
    const setEarly = (
      await admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 100, 5, now()) returning id',
        [weEarly.id],
      )
    ).rows[0];

    const dateLate = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Date Late', '2024-06-01T00:00:00Z', now()) returning id",
        [userA],
      )
    ).rows[0];
    const weLate = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [dateLate.id, overheadPress],
      )
    ).rows[0];
    const setLate = (
      await admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 100, 5, now()) returning id',
        [weLate.id],
      )
    ).rows[0];

    let ohp = await admin.query(
      'select source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, overheadPress],
    );
    record(
      'A tie in weight keeps the earliest-performed set as the PR source',
      ohp.rows[0]?.source_set_id === setEarly.id,
      `source=${ohp.rows[0]?.source_set_id}, expected=${setEarly.id}`,
    );

    await admin.query('update public.workouts set performed_at = $2 where id = $1', [
      dateEarly.id,
      '2024-12-01T00:00:00Z',
    ]);
    ohp = await admin.query(
      'select source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [userA, overheadPress],
    );
    record(
      "Changing a workout's date re-derives which tied set is the PR source",
      ohp.rows[0]?.source_set_id === setLate.id,
      `source=${ohp.rows[0]?.source_set_id}, expected=${setLate.id}`,
    );

    // Isolation and manufacture-prevention on rep_prs/one_rep_maxes.
    await asUser(userA, async (client) => {
      expectRowCount(
        await client.query('select * from public.rep_prs where user_id = $1', [userB]),
        0,
        "User A cannot select User B's rep_prs rows",
      );
    });

    await asUser(userA, async (client) => {
      expectRowCount(
        await client.query('select * from public.one_rep_maxes where user_id = $1', [userB]),
        0,
        "User A cannot select User B's one_rep_maxes rows",
      );
    });

    await expectThrows(
      asUser(userA, (client) =>
        client.query(
          'insert into public.rep_prs (user_id, exercise_id, reps, best_weight_kg, source_set_id, achieved_at) values ($1, $2, 5, 999, $3, now())',
          [userA, deadlift, set8a.id],
        ),
      ),
      'User cannot manufacture a rep_prs record via INSERT',
      RLS_ERROR,
    );

    await expectThrows(
      asUser(userA, (client) =>
        client.query(
          'insert into public.one_rep_maxes (user_id, exercise_id, weight_kg, source_set_id, achieved_at) values ($1, $2, 999, $3, now())',
          [userA, deadlift, set8a.id],
        ),
      ),
      'User cannot manufacture a one_rep_maxes record via INSERT',
      RLS_ERROR,
    );

    await asUser(userA, async (client) => {
      const upd = await client.query(
        'update public.rep_prs set best_weight_kg = 999 where user_id = $1',
        [userA],
      );
      record(
        'User cannot modify their own rep_prs record via UPDATE',
        upd.rowCount === 0,
        `rowCount=${upd.rowCount}`,
      );
    });

    await asUser(userA, async (client) => {
      const upd = await client.query(
        'update public.one_rep_maxes set weight_kg = 999 where user_id = $1',
        [userA],
      );
      record(
        'User cannot modify their own one_rep_maxes record via UPDATE',
        upd.rowCount === 0,
        `rowCount=${upd.rowCount}`,
      );
    });

    await asUser(userA, async (client) => {
      const del = await client.query('delete from public.rep_prs where user_id = $1', [userA]);
      record(
        'User cannot delete their own rep_prs record via DELETE',
        del.rowCount === 0,
        `rowCount=${del.rowCount}`,
      );
    });

    await asUser(userA, async (client) => {
      const del = await client.query('delete from public.one_rep_maxes where user_id = $1', [
        userA,
      ]);
      record(
        'User cannot delete their own one_rep_maxes record via DELETE',
        del.rowCount === 0,
        `rowCount=${del.rowCount}`,
      );
    });
  } finally {
    await admin.query('reset role').catch(() => {});
    await admin.query('rollback').catch(() => {});
  }

  console.log('\nRunning unilateral exercise tests...\n');

  await admin.query('begin');
  try {
    await asClaims(admin, userA);

    const bulgarianSplitSquat = (
      await admin.query(
        "select id, movement_type, logging_style from public.exercises where name = 'Dumbbell Bulgarian Split Squat'",
      )
    ).rows[0];
    record(
      'Bulgarian Split Squat is reclassified as unilateral/alternating',
      bulgarianSplitSquat.movement_type === 'unilateral' &&
        bulgarianSplitSquat.logging_style === 'alternating',
      `movement_type=${bulgarianSplitSquat.movement_type}, logging_style=${bulgarianSplitSquat.logging_style}`,
    );

    const singleArmRow = (
      await admin.query(
        "select movement_type, logging_style from public.exercises where name = 'Single-Arm Dumbbell Row'",
      )
    ).rows[0];
    record(
      'Single-Arm Dumbbell Row is reclassified as unilateral/single_side',
      singleArmRow.movement_type === 'unilateral' && singleArmRow.logging_style === 'single_side',
      `movement_type=${singleArmRow.movement_type}, logging_style=${singleArmRow.logging_style}`,
    );

    const benchPressRow = (
      await admin.query(
        "select movement_type, logging_style from public.exercises where name = 'Barbell Bench Press'",
      )
    ).rows[0];
    record(
      'An untouched built-in exercise stays bilateral with no logging_style (backward-compatible default)',
      benchPressRow.movement_type === 'bilateral' && benchPressRow.logging_style === null,
      `movement_type=${benchPressRow.movement_type}, logging_style=${benchPressRow.logging_style}`,
    );

    await expectThrowsInTransaction(
      admin,
      () =>
        admin.query(
          "insert into public.exercises (name, muscle_group, created_by, movement_type) values ('Bad Unilateral', 'chest', $1, 'unilateral')",
          [userA],
        ),
      'A unilateral exercise cannot be created without a logging_style',
      /check constraint|logging_style/i,
    );

    await expectThrowsInTransaction(
      admin,
      () =>
        admin.query(
          "insert into public.exercises (name, muscle_group, created_by, movement_type, logging_style) values ('Bad Bilateral', 'chest', $1, 'bilateral', 'single_side')",
          [userA],
        ),
      'A bilateral exercise cannot be created with a logging_style',
      /check constraint|logging_style/i,
    );

    // --- sets.side / uniqueness ---
    const w = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Unilateral Test Workout', now(), now()) returning id",
        [userA],
      )
    ).rows[0];
    const we = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [w.id, bulgarianSplitSquat.id],
      )
    ).rows[0];

    const leftSet = (
      await admin.query(
        "insert into public.sets (workout_exercise_id, set_index, side, weight_kg, reps, completed_at) values ($1, 1, 'left', 42.5, 10, now()) returning id",
        [we.id],
      )
    ).rows[0];
    const rightSet = (
      await admin.query(
        "insert into public.sets (workout_exercise_id, set_index, side, weight_kg, reps, completed_at) values ($1, 1, 'right', 40, 10, now()) returning id",
        [we.id],
      )
    ).rows[0];
    record(
      'Left and right rows can share the same set_index',
      Boolean(leftSet.id) && Boolean(rightSet.id),
    );

    // The live-slot unique index is checked immediately, so the violation
    // below raises within this still-open transaction.
    await expectThrowsInTransaction(
      admin,
      () =>
        admin.query(
          "insert into public.sets (workout_exercise_id, set_index, side, weight_kg, reps, completed_at) values ($1, 1, 'left', 50, 8, now())",
          [we.id],
        ),
      'A second left row at the same set_index still violates uniqueness',
      /duplicate key|unique/i,
    );

    // A plain bilateral exercise's set (side defaults to 'none') at the same
    // workout_exercise_id/set_index combo -- the original one-row-per-
    // set_index guarantee must still hold now that side exists, proving
    // 'none' behaves as a real, equal-to-itself value rather than a null
    // that would silently stop being enforced by the unique constraint.
    const weBilateral = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 2) returning id',
        [w.id, squat],
      )
    ).rows[0];
    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 100, 5, now())',
      [weBilateral.id],
    );
    await expectThrowsInTransaction(
      admin,
      () =>
        admin.query(
          'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 105, 5, now())',
          [weBilateral.id],
        ),
      "A second bilateral set at the same set_index still violates uniqueness ('none' is a real value, not null)",
      /duplicate key|unique/i,
    );

    // --- PR recompute treats each side's weight independently, never combined ---
    let bssPr = await admin.query(
      'select best_weight_kg, source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 10',
      [userA, bulgarianSplitSquat.id],
    );
    record(
      "Unilateral PR reflects the heavier side's weight (42.5kg), never a combined 82.5kg",
      bssPr.rows[0]?.best_weight_kg === '42.50' && bssPr.rows[0]?.source_set_id === leftSet.id,
      `best_weight_kg=${bssPr.rows[0]?.best_weight_kg}, source=${bssPr.rows[0]?.source_set_id}`,
    );

    // The right side later becomes the heavier one -- the PR must follow it,
    // not stay pinned to whichever side happened to be entered first.
    await admin.query('update public.sets set weight_kg = 45 where id = $1', [rightSet.id]);
    bssPr = await admin.query(
      'select best_weight_kg, source_set_id from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 10',
      [userA, bulgarianSplitSquat.id],
    );
    record(
      'Increasing the right side above the left recomputes the PR to the new heavier side',
      bssPr.rows[0]?.best_weight_kg === '45.00' && bssPr.rows[0]?.source_set_id === rightSet.id,
      `best_weight_kg=${bssPr.rows[0]?.best_weight_kg}, source=${bssPr.rows[0]?.source_set_id}`,
    );
  } finally {
    await admin.query('reset role').catch(() => {});
    await admin.query('rollback').catch(() => {});
  }

  console.log('\nRunning bodyweight and timed exercise tests...\n');

  {
    const builtin = async (name) =>
      (
        await admin.query(
          'select id, measurement_type from public.exercises where created_by is null and name = $1',
          [name],
        )
      ).rows[0];
    const pushUp = await builtin('Push-Up');
    const pullUp = await builtin('Pull-Up');
    const abWheel = await builtin('Ab Wheel Rollout');
    const plank = await builtin('Plank');
    const deadHang = await builtin('Dead Hang');
    const weightedPullUp = await builtin('Weighted Pull-Up');
    const backSquat = await builtin('Barbell Back Squat');
    const gluteBridge = await builtin('Glute Bridge');
    record(
      'Push-Up, Pull-Up and the other bodyweight built-ins measure reps only',
      pushUp?.measurement_type === 'bodyweight' &&
        pullUp?.measurement_type === 'bodyweight' &&
        abWheel?.measurement_type === 'bodyweight',
    );
    record(
      'Plank and Dead Hang are timed, and Weighted Pull-Up is its own weight-and-reps exercise',
      plank?.measurement_type === 'timed' &&
        deadHang?.measurement_type === 'timed' &&
        weightedPullUp?.measurement_type === 'weight_reps',
    );
    record(
      'Every other built-in still measures weight and reps',
      backSquat?.measurement_type === 'weight_reps' &&
        gluteBridge?.measurement_type === 'weight_reps',
    );

    // The ones Harbir hasn't retired since (supabase/catalog).
    const libraryNames = [
      'Push-Up',
      'Pull-Up',
      'Sit-Up',
      'Hanging Leg Raise',
      'Nordic Hamstring Curl',
      'Ab Wheel Rollout',
      'Plank',
      'Dead Hang',
      'Weighted Pull-Up',
    ].filter((name) => !retiredNames.has(name));
    const activeInLibrary = (
      await admin.query(
        'select name from public.exercises where created_by is null and is_active and name = any($1)',
        [libraryNames],
      )
    ).rows.map((row) => row.name);
    record(
      'Every bodyweight and timed built-in, Weighted Pull-Up and Dead Hang are in the library',
      libraryNames.every((name) => activeInLibrary.includes(name)),
    );
    // Machines and cables were left out of the built-ins from 2026-10-05 until the complete library
    // (20261129100000) brought them back, each on the row it always had.
    const machinesBack = (
      await admin.query(
        "select count(*)::int as n from public.exercises where created_by is null and is_active and slug is not null and name in ('Leg Press', 'Cable Fly', 'Lat Pulldown — Wide-Grip Straight Bar')",
      )
    ).rows[0].n;
    record('Machine and cable built-ins are back in the library', machinesBack === 3);

    const bwUser = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      bwUser,
      'bodyweight@test.local',
    ]);

    await admin.query('begin');
    try {
      const w = (
        await admin.query(
          "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Calisthenics', '2026-10-10T09:00:00Z', '2026-10-10T10:00:00Z') returning id",
          [bwUser],
        )
      ).rows[0].id;
      let order = 0;
      const logExercise = async (exerciseId, claimedType = null) => {
        order += 1;
        return (
          await admin.query(
            "insert into public.workout_exercises (workout_id, exercise_id, order_index, measurement_type) values ($1, $2, $3, coalesce($4::public.measurement_type, 'weight_reps')) returning id, measurement_type",
            [w, exerciseId, order, claimedType],
          )
        ).rows[0];
      };
      const addSet = async (
        workoutExerciseId,
        index,
        { weight = null, reps = null, duration = null, done = true } = {},
      ) =>
        (
          await admin.query(
            'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, duration_seconds, completed_at) values ($1, $2, $3, $4, $5, $6) returning id',
            [
              workoutExerciseId,
              index,
              weight,
              reps,
              duration,
              done ? '2026-10-10T09:30:00Z' : null,
            ],
          )
        ).rows[0].id;
      const repRecord = async (exerciseId) =>
        (
          await admin.query(
            'select reps from public.rep_records where user_id = $1 and exercise_id = $2',
            [bwUser, exerciseId],
          )
        ).rows[0]?.reps;
      const durationRecord = async (exerciseId) =>
        (
          await admin.query(
            'select duration_seconds from public.duration_records where user_id = $1 and exercise_id = $2',
            [bwUser, exerciseId],
          )
        ).rows[0]?.duration_seconds;

      // A logged exercise takes its exercise's type, whatever the writer says.
      const pushUpRow = await logExercise(pushUp.id, 'timed');
      record(
        "A logged exercise always takes its exercise's type, never one the writer chooses",
        pushUpRow.measurement_type === 'bodyweight',
        pushUpRow.measurement_type,
      );

      await addSet(pushUpRow.id, 1, { reps: 12 });
      const fifteen = await addSet(pushUpRow.id, 2, { reps: 15 });
      record(
        'A bodyweight set logs with reps only, and the most reps is the record',
        (await repRecord(pushUp.id)) === 15,
      );

      await admin.query('update public.sets set completed_at = null where id = $1', [fifteen]);
      record(
        'Un-ticking the record set recomputes the record from the sets still completed',
        (await repRecord(pushUp.id)) === 12,
      );

      // An app build from before this change still sends a weight with a bodyweight set.
      await addSet(pushUpRow.id, 3, { weight: 80, reps: 20 });
      record(
        "A bodyweight set from an older app (with a weight) still logs; its reps count, its weight doesn't",
        (await repRecord(pushUp.id)) === 20,
      );
      expectRowCount(
        await admin.query('select 1 from public.rep_prs where user_id = $1 and exercise_id = $2', [
          bwUser,
          pushUp.id,
        ]),
        0,
        'A bodyweight session never produces a weighted PR',
      );

      await expectThrowsInTransaction(
        admin,
        () => addSet(pushUpRow.id, 4, { reps: 10, duration: 30 }),
        'Only a timed exercise’s set may hold a duration',
        /only a timed exercise/,
      );
      await expectThrowsInTransaction(
        admin,
        () => addSet(pushUpRow.id, 4, { weight: 20 }),
        'A completed bodyweight set needs reps',
        /needs reps/,
      );

      const plankRow = await logExercise(plank.id);
      record('A Plank logged today is timed', plankRow.measurement_type === 'timed');
      await addSet(plankRow.id, 1, { duration: 60 });
      await addSet(plankRow.id, 2, { duration: 95 });
      record(
        'A timed set logs a duration, and the longest is the record',
        (await durationRecord(plank.id)) === 95,
      );
      // An older app logs a plank with weight and reps and no duration: allowed, sets no record.
      await addSet(plankRow.id, 3, { weight: 1, reps: 1 });
      record(
        'A timed set from an older app (no duration) still logs and sets no record',
        (await durationRecord(plank.id)) === 95,
      );

      const weightedRow = await logExercise(weightedPullUp.id);
      await expectThrowsInTransaction(
        admin,
        () => addSet(weightedRow.id, 1, { reps: 8 }),
        'A completed weighted set needs a weight',
        /needs a weight and reps/,
      );
      await addSet(weightedRow.id, 1, { weight: 20, reps: 8 });
      record(
        'A weighted pull-up keeps ordinary rep PRs, the weight being the load added',
        (
          await admin.query(
            'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 8',
            [bwUser, weightedPullUp.id],
          )
        ).rows[0]?.best_weight_kg === '20.00',
      );

      // Re-classifying an exercise changes new sessions only.
      const custom = (
        await admin.query(
          "insert into public.exercises (created_by, name, muscle_group, measurement_type) values ($1, 'Ring Dip', 'triceps', 'bodyweight') returning id",
          [bwUser],
        )
      ).rows[0].id;
      const dipRow = await logExercise(custom);
      await addSet(dipRow.id, 1, { reps: 9 });
      await admin.query(
        "update public.exercises set measurement_type = 'weight_reps' where id = $1",
        [custom],
      );
      await admin.query('update public.workout_exercises set order_index = 99 where id = $1', [
        dipRow.id,
      ]);
      const dipType = (
        await admin.query('select measurement_type from public.workout_exercises where id = $1', [
          dipRow.id,
        ])
      ).rows[0].measurement_type;
      record(
        'Changing what an exercise measures leaves sessions already logged as they were',
        dipType === 'bodyweight' && (await repRecord(custom)) === 9,
        dipType,
      );

      await admin.query('update public.workouts set deleted_at = now() where id = $1', [w]);
      record(
        'Deleting the workout removes its bodyweight and timed records',
        (await repRecord(pushUp.id)) === undefined &&
          (await durationRecord(plank.id)) === undefined,
      );
      await admin.query('update public.workouts set deleted_at = null where id = $1', [w]);
      record(
        'Restoring it brings them back',
        (await repRecord(pushUp.id)) === 20 && (await durationRecord(plank.id)) === 95,
      );

      await asClaims(admin, bwUser);
      const ownRecords = await admin.query('select reps from public.rep_records');
      await admin.query('reset role');
      await asClaims(admin, userA);
      const othersRecords = await admin.query(
        'select reps from public.rep_records where user_id = $1',
        [bwUser],
      );
      await admin.query('reset role');
      record(
        'A user reads their own records, and nobody else’s',
        ownRecords.rows.length >= 1 && othersRecords.rows.length === 0,
        `own=${ownRecords.rows.length}, other=${othersRecords.rows.length}`,
      );
    } finally {
      await admin.query('reset role').catch(() => {});
      await admin.query('rollback').catch(() => {});
    }
  }

  console.log('\nRunning nutrition tests (Phase 6)...\n');

  // Built via asUserCommitted (a real committed transaction on its own
  // connection), same as fixtureA/fixtureB above -- this is what makes the
  // isolation checks below meaningful. If these rows only existed inside an
  // uncommitted transaction, a different session's queries wouldn't see
  // them regardless of RLS (plain MVCC snapshot isolation), which would
  // make "User B cannot select User A's X" trivially true for the wrong
  // reason instead of actually exercising the policy.
  const userAFood = (
    await asUserCommitted(userA, (client) =>
      client.query(
        `insert into public.foods (created_by, name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g)
         values ($1, 'Nutrition Test Food', 100, 'g', 100, 10, 10, 2) returning id`,
        [userA],
      ),
    )
  ).rows[0];

  const userAFoodLog = (
    await asUserCommitted(userA, (client) =>
      client.query(
        `insert into public.food_logs (user_id, food_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g)
         values ($1, $2, 'Nutrition Test Food', 100, 'g', 1, 100, 10, 10, 2) returning id`,
        [userA, userAFood.id],
      ),
    )
  ).rows[0];

  await asUserCommitted(userA, (client) =>
    client.query(
      `insert into public.nutrition_goals (user_id, calories, protein_g, carbs_g, fat_g)
       values ($1, 2000, 180, 200, 60)`,
      [userA],
    ),
  );

  await asUser(userB, async (client) => {
    expectRowCount(
      await client.query('select * from public.foods where id = $1', [userAFood.id]),
      0,
      "User B cannot select User A's custom food",
    );
  });

  await asUser(userB, async (client) => {
    const upd = await client.query("update public.foods set name = 'hacked' where id = $1", [
      userAFood.id,
    ]);
    record(
      "User B cannot modify User A's custom food via UPDATE",
      upd.rowCount === 0,
      `rowCount=${upd.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userB, (client) =>
      client.query(
        `insert into public.foods (created_by, name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g)
         values ($1, 'spoofed', 100, 'g', 0, 0, 0, 0)`,
        [userA],
      ),
    ),
    'User B cannot create a food claiming created_by = User A',
    RLS_ERROR,
  );

  await expectThrows(
    asUser(userA, (client) =>
      client.query(
        `insert into public.foods (created_by, name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g)
         values ($1, 'Bad Food', -5, 'g', 100, 10, 10, 2)`,
        [userA],
      ),
    ),
    'A non-positive serving size is rejected by the check constraint',
    /check constraint/i,
  );

  await asUser(userB, async (client) => {
    expectRowCount(
      await client.query('select * from public.food_logs where id = $1', [userAFoodLog.id]),
      0,
      "User B cannot select User A's food log",
    );
  });

  await asUser(userB, async (client) => {
    const upd = await client.query('update public.food_logs set quantity = 99 where id = $1', [
      userAFoodLog.id,
    ]);
    record(
      "User B cannot modify User A's food log via UPDATE",
      upd.rowCount === 0,
      `rowCount=${upd.rowCount}`,
    );
  });

  await asUser(userB, async (client) => {
    const del = await client.query('delete from public.food_logs where id = $1', [userAFoodLog.id]);
    record(
      "User B cannot delete User A's food log via DELETE",
      del.rowCount === 0,
      `rowCount=${del.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userB, (client) =>
      client.query(
        `insert into public.food_logs (user_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g)
         values ($1, 'spoofed', 1, 'serving', 1, 0, 0, 0, 0)`,
        [userA],
      ),
    ),
    'User B cannot create a food log claiming user_id = User A',
    RLS_ERROR,
  );

  await asUser(userB, async (client) => {
    expectRowCount(
      await client.query('select * from public.nutrition_goals where user_id = $1', [userA]),
      0,
      "User B cannot select User A's nutrition goals",
    );
  });

  await asUser(userB, async (client) => {
    const upd = await client.query(
      'update public.nutrition_goals set calories = 1 where user_id = $1',
      [userA],
    );
    record(
      "User B cannot modify User A's nutrition goals via UPDATE",
      upd.rowCount === 0,
      `rowCount=${upd.rowCount}`,
    );
  });

  await asUser(userB, async (client) => {
    const del = await client.query('delete from public.nutrition_goals where user_id = $1', [
      userA,
    ]);
    record(
      "User B cannot delete User A's nutrition goals via DELETE",
      del.rowCount === 0,
      `rowCount=${del.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userB, (client) =>
      client.query('insert into public.nutrition_goals (user_id, calories) values ($1, 999)', [
        userA,
      ]),
    ),
    'User B cannot create nutrition goals claiming user_id = User A',
    RLS_ERROR,
  );

  // userA's goals row is already committed (via asUserCommitted above), so
  // this correctly surfaces an immediate unique-constraint error rather
  // than blocking on another session's uncommitted work.
  await expectThrows(
    asUser(userA, (client) =>
      client.query('insert into public.nutrition_goals (user_id, calories) values ($1, 1500)', [
        userA,
      ]),
    ),
    'A user cannot have two nutrition_goals rows (unique per user)',
    /duplicate key|unique/i,
  );

  console.log('\nRunning default food database tests...\n');

  await asUser(userA, async (client) => {
    const seeded = await client.query(
      'select count(*)::int as count from public.foods where created_by is null and is_active = true',
    );
    record(
      'The default food catalog is seeded with more than a handful of foods',
      seeded.rows[0].count > 20,
      `count=${seeded.rows[0].count}`,
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query(
      "select calories, protein_g, carbs_g, fat_g from public.foods where created_by is null and name = 'Chicken Breast (cooked)'",
    );
    expectRowCount(res, 1, 'A known default food (Chicken Breast) exists exactly once');
    const row = res.rows[0];
    record(
      'Chicken Breast (cooked) has the expected (non-fabricated, real) nutritional values',
      row &&
        Number(row.calories) === 165 &&
        Number(row.protein_g) === 31 &&
        Number(row.carbs_g) === 0 &&
        Number(row.fat_g) === 3.6,
      JSON.stringify(row),
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query(
      "select serving_size, serving_unit from public.foods where created_by is null and name = 'Banana'",
    );
    const row = res.rows[0];
    record(
      "Banana carries its own explicit serving amount/unit ('1 medium'), not an assumed gram value",
      Boolean(row) && Number(row.serving_size) === 1 && row.serving_unit === 'medium',
      JSON.stringify(row),
    );
  });

  // 20261126100000_builtin_serving_weights: a built-in's serving says what it weighs, from USDA,
  // and nothing else about it changes.
  await asUser(userA, async (client) => {
    const res = await client.query(
      `select name, serving_size, serving_unit, serving_label, calories, protein_g
         from public.foods
        where created_by is null and name in ('Egg White, Large', 'Butter', 'Avocado', 'Chicken Breast (cooked)')
        order by name`,
    );
    const byName = Object.fromEntries(res.rows.map((r) => [r.name, r]));
    const egg = byName['Egg White, Large'];
    record(
      "Egg White, Large's serving says its USDA weight (1 large · 33 g), its figures unchanged",
      Boolean(egg) &&
        egg.serving_label === '1 large · 33 g' &&
        Number(egg.serving_size) === 1 &&
        egg.serving_unit === 'large' &&
        Number(egg.calories) === 17 &&
        Number(egg.protein_g) === 3.6,
      JSON.stringify(egg),
    );
    record(
      'A decimal weight is kept as USDA gives it (Butter: 1 tbsp · 14.2 g)',
      byName.Butter?.serving_label === '1 tbsp · 14.2 g',
      JSON.stringify(byName.Butter),
    );
    record(
      'A built-in with no closely matching USDA weight, or a weighed serving, is left without wording',
      byName.Avocado?.serving_label === null &&
        byName['Chicken Breast (cooked)']?.serving_label === null,
      JSON.stringify([byName.Avocado, byName['Chicken Breast (cooked)']]),
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query(
      'select name from public.foods where created_by is null and is_active = true and name ilike $1 order by name',
      ['%chick%'],
    );
    record(
      'Partial, case-insensitive name search matches default foods (%chick% finds Chicken ...)',
      res.rows.length >= 2 && res.rows.every((r) => r.name.toLowerCase().includes('chick')),
      JSON.stringify(res.rows.map((r) => r.name)),
    );
  });

  // Duplicate-safe seeding: re-inserting an existing built-in food (same
  // name+brand) must not create a second row -- this is exactly what
  // foods_builtin_name_brand_unique plus "on conflict ... do nothing" in
  // the seed migration guarantees, and it's what makes it safe to re-run
  // the seed insert (e.g. against a misapplied/rerun migration).
  const beforeCount = (
    await admin.query(
      "select count(*)::int as count from public.foods where created_by is null and lower(name) = lower('Chicken Breast (cooked)')",
    )
  ).rows[0].count;

  await admin.query(
    `insert into public.foods (name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g)
     values ('Chicken Breast (cooked)', 100, 'g', 165, 31, 0, 3.6)
     on conflict (lower(name), lower(coalesce(brand, ''))) where created_by is null do nothing`,
  );

  const afterCount = (
    await admin.query(
      "select count(*)::int as count from public.foods where created_by is null and lower(name) = lower('Chicken Breast (cooked)')",
    )
  ).rows[0].count;

  record(
    'Re-running the built-in seed insert does not create a duplicate row',
    beforeCount === 1 && afterCount === 1,
    `before=${beforeCount}, after=${afterCount}`,
  );

  // Brand search: two default foods sharing a name but from different
  // brands must both be findable and kept distinct, not merged/deduped.
  // Name is deliberately distinct from the 'Protein Bar' fixture created
  // earlier in this file (built for the food_logs source-food tests above)
  // so this check's row counts aren't polluted by that unrelated fixture.
  await admin.query(
    `insert into public.foods (name, brand, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g)
     values
       ('Trail Mix Bar (Test Fixture)', 'Acme', 1, 'bar', 200, 20, 20, 7),
       ('Trail Mix Bar (Test Fixture)', 'Zenith', 1, 'bar', 210, 18, 22, 8)
     on conflict (lower(name), lower(coalesce(brand, ''))) where created_by is null do nothing`,
  );

  await asUser(userA, async (client) => {
    const res = await client.query(
      'select brand from public.foods where created_by is null and brand ilike $1',
      ['%acme%'],
    );
    record(
      'Partial, case-insensitive brand search finds the right branded default food',
      res.rows.length === 1 && res.rows[0].brand === 'Acme',
      JSON.stringify(res.rows),
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query(
      "select brand from public.foods where created_by is null and name = 'Trail Mix Bar (Test Fixture)' order by brand",
    );
    record(
      'Two default foods sharing a name are kept distinct by brand',
      res.rows.map((r) => r.brand).join(',') === 'Acme,Zenith',
      JSON.stringify(res.rows),
    );
  });

  console.log('\nRunning profile picture (avatar storage) tests...\n');

  record(
    'The avatars bucket is public (avatars are readable without a signed URL)',
    (await admin.query("select public from storage.buckets where id = 'avatars'")).rows[0]
      ?.public === true,
  );

  const userAAvatarPath = `${userA}/avatar.jpg`;

  await asUser(userA, async (client) => {
    const res = await client.query(
      "insert into storage.objects (bucket_id, name, owner) values ('avatars', $1, $2)",
      [userAAvatarPath, userA],
    );
    record(
      'A user can upload their own avatar (insert under their own user-id folder)',
      res.rowCount === 1,
      `rowCount=${res.rowCount}`,
    );
  });

  await expectThrows(
    asUser(userB, (client) =>
      client.query(
        "insert into storage.objects (bucket_id, name, owner) values ('avatars', $1, $2)",
        [userAAvatarPath, userA],
      ),
    ),
    "User B cannot upload into User A's avatar folder",
    RLS_ERROR,
  );

  await asUserCommitted(userA, (client) =>
    client.query(
      "insert into storage.objects (bucket_id, name, owner) values ('avatars', $1, $2) on conflict do nothing",
      [userAAvatarPath, userA],
    ),
  );

  await asUser(userB, async (client) => {
    const res = await client.query(
      "select * from storage.objects where bucket_id = 'avatars' and name = $1",
      [userAAvatarPath],
    );
    record(
      "Any authenticated user can read (view) User A's avatar object -- public read by design",
      res.rowCount === 1,
      `rowCount=${res.rowCount}`,
    );
  });

  await asUser(userB, async (client) => {
    const upd = await client.query(
      "update storage.objects set name = 'hacked/avatar.jpg' where bucket_id = 'avatars' and name = $1",
      [userAAvatarPath],
    );
    record(
      "User B cannot overwrite User A's avatar via UPDATE",
      upd.rowCount === 0,
      `rowCount=${upd.rowCount}`,
    );
  });

  await asUser(userB, async (client) => {
    const del = await client.query(
      "delete from storage.objects where bucket_id = 'avatars' and name = $1",
      [userAAvatarPath],
    );
    record(
      "User B cannot delete User A's avatar via DELETE",
      del.rowCount === 0,
      `rowCount=${del.rowCount}`,
    );
  });

  await asUser(userA, async (client) => {
    const upd = await client.query(
      "update storage.objects set name = $1 where bucket_id = 'avatars' and name = $1",
      [userAAvatarPath],
    );
    record(
      'A user can update (replace/change) their own avatar',
      upd.rowCount === 1,
      `rowCount=${upd.rowCount}`,
    );
  });

  await asUser(userA, async (client) => {
    const del = await client.query(
      "delete from storage.objects where bucket_id = 'avatars' and name = $1",
      [userAAvatarPath],
    );
    record(
      'A user can remove (delete) their own avatar',
      del.rowCount === 1,
      `rowCount=${del.rowCount}`,
    );
  });

  await asUser(userA, async (client) => {
    const res = await client.query('select avatar_url from public.users where id = $1', [userA]);
    record(
      'public.users.avatar_url exists and defaults to null (no picture set)',
      res.rows.length === 1 && res.rows[0].avatar_url === null,
      JSON.stringify(res.rows[0]),
    );
  });

  await asUserCommitted(userA, (client) =>
    client.query(
      "update public.users set avatar_url = 'https://example.test/a.jpg' where id = $1",
      [userA],
    ),
  );

  await asUser(userB, async (client) => {
    const res = await client.query('select avatar_url from public.users where id = $1', [userA]);
    expectRowCount(
      res,
      0,
      "User B cannot select User A's avatar_url (same users-table RLS as every other profile field)",
    );
  });

  console.log('\nRunning external food provider (cached branded foods) tests...\n');

  // A dedicated connection, isolated from `admin`'s own transaction state
  // (which toggles between autocommit and explicit begin/commit blocks
  // throughout this file) -- this section commits real rows and expects a
  // real constraint violation, so it shouldn't have to reason about
  // whatever state `admin` happens to be left in by earlier sections.
  const foodsAdmin = connect();
  await foodsAdmin.connect();

  await foodsAdmin.query(
    `insert into public.foods (name, brand, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g, provider, provider_food_id, barcode)
     values ('Oreo Original', 'Oreo', 34, 'g', 160, 1.6, 25, 7, 'open_food_facts', '0066721016123', '0066721016123')`,
  );
  // A different name/brand (so this can't also collide with the unrelated
  // foods_builtin_name_brand_unique constraint) but the SAME provider +
  // provider_food_id -- isolates testing foods_provider_food_unique
  // specifically.
  await expectThrows(
    foodsAdmin.query(
      `insert into public.foods (name, brand, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g, provider, provider_food_id, barcode)
       values ('Oreo Original (Relisted)', 'Oreo', 34, 'g', 160, 1.6, 25, 7, 'open_food_facts', '0066721016123', '0066721016123')`,
    ),
    'Caching the same external product twice (same provider + provider_food_id) violates the dedup-safe unique index',
    /duplicate key|unique/i,
  );

  // foodsAdmin has no open transaction (each statement above autocommitted
  // individually), so the expected failure above didn't poison anything --
  // this upsert runs as a normal next statement, no rollback/savepoint needed.
  await foodsAdmin.query(
    `insert into public.foods (name, brand, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g, provider, provider_food_id, barcode)
     values ('Oreo Original', 'Oreo', 34, 'g', 165, 1.7, 25, 7, 'open_food_facts', '0066721016123', '0066721016123')
     on conflict (provider, provider_food_id) do update set calories = excluded.calories`,
  ); // matches the plain (non-partial) foods_provider_food_unique index
  const refreshed = await foodsAdmin.query(
    "select count(*)::int as count, max(calories) as calories from public.foods where provider = 'open_food_facts' and provider_food_id = '0066721016123'",
  );
  record(
    'Re-searching the same external product upserts (refreshes) the cached row rather than duplicating it',
    refreshed.rows[0].count === 1 && Number(refreshed.rows[0].calories) === 165,
    JSON.stringify(refreshed.rows[0]),
  );

  await asUser(userA, async (client) => {
    const res = await client.query(
      "select barcode, provider from public.foods where barcode = '0066721016123'",
    );
    record(
      'A cached external food is readable by any authenticated user (built-in, created_by is null)',
      res.rows.length === 1 && res.rows[0].provider === 'open_food_facts',
      JSON.stringify(res.rows),
    );
  });

  await foodsAdmin.end();

  // ---- trainer mode (workouts only) ----
  // Trainer T has an active Trainer entitlement; TE's is expired and TN has
  // none. C is an active client of all three; CP is pending with T; CO has no
  // link to anyone. Every check runs against committed rows.
  const T = randomUUID();
  const TE = randomUUID();
  const TN = randomUUID();
  const C = randomUUID();
  const CP = randomUUID();
  const CO = randomUUID();
  await admin.query(
    'insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6),($7,$8),($9,$10),($11,$12)',
    [
      T,
      'trainer@test.local',
      TE,
      'expired-trainer@test.local',
      TN,
      'noplan-trainer@test.local',
      C,
      'trainer-client@test.local',
      CP,
      'pending-client@test.local',
      CO,
      'unlinked-client@test.local',
    ],
  );
  await admin.query(
    `insert into public.subscriptions (user_id, revenuecat_customer_id, status, entitlement_id, current_period_ends_at)
     values ($1, 'rc-trainer', 'active', 'trainer', now() + interval '30 days'),
            ($2, 'rc-trainer-expired', 'expired', 'trainer', now() - interval '1 day')`,
    [T, TE],
  );
  await admin.query(
    `insert into public.trainer_clients (trainer_id, client_id, status) values
       ($1, $2, 'active'), ($3, $2, 'active'), ($4, $2, 'active'), ($1, $5, 'pending')`,
    [T, C, TE, TN, CP],
  );

  const trainerCustom = randomUUID();
  const otherUsersCustom = randomUUID();
  const retiredCustom = randomUUID();
  await admin.query(
    `insert into public.exercises (id, created_by, name, muscle_group, movement_type, photo_url) values
       ($1, $2, 'Gym B Chest Machine', 'chest', 'bilateral', 'https://example.test/gym-b.jpg'),
       ($3, $4, 'Other Users Machine', 'chest', 'bilateral', null),
       ($5, $2, 'Retired Machine', 'chest', 'bilateral', null)`,
    [trainerCustom, T, otherUsersCustom, CO, retiredCustom],
  );
  await admin.query(
    "update public.exercises set gym = 'Gym B', feel_notes = 'Lighter than the one downtown', attachment = 'Wide bar', load_type = 'double_stack', pulley = 'lighter', equipment = 'machine', grip = 'Neutral grip', setup_details = 'Seat height: 4' where id = $1",
    [trainerCustom],
  );
  await admin.query('update public.exercises set is_active = false where id = $1', [retiredCustom]);

  const logPayload = (exerciseId, sets) =>
    JSON.stringify({
      name: 'Trainer session',
      performedAt: '2026-10-01T09:00:00Z',
      completedAt: '2026-10-01T10:00:00Z',
      exercises: [{ exerciseId, sets }],
    });
  const twoSets = [
    { setIndex: 1, weightKg: 100, reps: 5 },
    { setIndex: 2, weightKg: 97.5, reps: 5 },
  ];
  const logFor = (trainer, client, payload) =>
    admin.query('select public.trainer_log_workout($1, $2, $3::jsonb) as id', [
      trainer,
      client,
      payload,
    ]);

  // Logging, as the API calls it.
  const logged = await logFor(T, C, logPayload(trainerCustom, twoSets));
  const workoutId = logged.rows[0].id;
  const workoutRow = (
    await admin.query('select user_id, logged_by from public.workouts where id = $1', [workoutId])
  ).rows[0];
  record(
    'A trainer-logged workout belongs to the client and is attributed to the trainer',
    workoutRow.user_id === C && workoutRow.logged_by === T,
    JSON.stringify(workoutRow),
  );

  const clientCopy = await admin.query(
    "select id, created_by, photo_url, gym, feel_notes, attachment, load_type, pulley, equipment, grip, setup_details from public.exercises where created_by = $1 and name = 'Gym B Chest Machine'",
    [C],
  );
  const workoutExerciseRows = (
    await admin.query('select exercise_id from public.workout_exercises where workout_id = $1', [
      workoutId,
    ])
  ).rows;
  record(
    "A trainer's custom exercise is copied into the client's library and used by the workout",
    clientCopy.rows.length === 1 &&
      workoutExerciseRows.length === 1 &&
      workoutExerciseRows[0].exercise_id === clientCopy.rows[0].id &&
      clientCopy.rows[0].photo_url === 'https://example.test/gym-b.jpg',
    JSON.stringify({ copies: clientCopy.rows.length, used: workoutExerciseRows }),
  );
  record(
    "The client's copy keeps what sets the machine apart: its gym, how it feels, its equipment, grip, handle, how it's loaded, its pulley and its setup notes",
    clientCopy.rows[0].gym === 'Gym B' &&
      clientCopy.rows[0].feel_notes === 'Lighter than the one downtown' &&
      clientCopy.rows[0].attachment === 'Wide bar' &&
      clientCopy.rows[0].load_type === 'double_stack' &&
      clientCopy.rows[0].pulley === 'lighter' &&
      clientCopy.rows[0].equipment === 'machine' &&
      clientCopy.rows[0].grip === 'Neutral grip' &&
      clientCopy.rows[0].setup_details === 'Seat height: 4',
    JSON.stringify(clientCopy.rows[0]),
  );

  await logFor(T, C, logPayload(trainerCustom, twoSets));
  const copyCount = await admin.query(
    "select count(*)::int as count from public.exercises where created_by = $1 and name = 'Gym B Chest Machine'",
    [C],
  );
  record(
    'Logging the same trainer exercise again reuses the client copy rather than duplicating it',
    copyCount.rows[0].count === 1,
    JSON.stringify(copyCount.rows[0]),
  );

  // Same name, same gym, another grip: another machine -- the client's own is left alone.
  const trainerCloseGrip = randomUUID();
  const clientsCloseGrip = randomUUID();
  await admin.query(
    `insert into public.exercises (id, created_by, name, muscle_group, movement_type, gym, attachment) values
       ($1, $2, 'Grip Check Row', 'back', 'bilateral', 'Gym B', 'Wide grip'),
       ($3, $4, 'Grip Check Row', 'back', 'bilateral', 'Gym B', 'Close grip')`,
    [trainerCloseGrip, T, clientsCloseGrip, C],
  );
  const gripLogged = await logFor(T, C, logPayload(trainerCloseGrip, twoSets));
  const gripUsed = (
    await admin.query(
      `select e.id, e.attachment from public.workout_exercises we
       join public.exercises e on e.id = we.exercise_id where we.workout_id = $1`,
      [gripLogged.rows[0].id],
    )
  ).rows;
  record(
    "A client's same-named machine with another grip is never used for the trainer's",
    gripUsed.length === 1 &&
      gripUsed[0].id !== clientsCloseGrip &&
      gripUsed[0].attachment === 'Wide grip',
    JSON.stringify(gripUsed),
  );

  // Same name, gym and grip, but plates instead of a stack: another machine too.
  const trainerPlates = randomUUID();
  const clientsStack = randomUUID();
  await admin.query(
    `insert into public.exercises (id, created_by, name, muscle_group, movement_type, gym, attachment, load_type) values
       ($1, $2, 'Load Check Row', 'back', 'bilateral', 'Gym B', 'Wide grip', 'plate_loaded'),
       ($3, $4, 'Load Check Row', 'back', 'bilateral', 'Gym B', 'Wide grip', 'single_stack')`,
    [trainerPlates, T, clientsStack, C],
  );
  const loadLogged = await logFor(T, C, logPayload(trainerPlates, twoSets));
  const loadUsed = (
    await admin.query(
      `select e.id, e.load_type from public.workout_exercises we
       join public.exercises e on e.id = we.exercise_id where we.workout_id = $1`,
      [loadLogged.rows[0].id],
    )
  ).rows;
  record(
    "A client's same machine on a weight stack is never used for the trainer's plate-loaded one",
    loadUsed.length === 1 &&
      loadUsed[0].id !== clientsStack &&
      loadUsed[0].load_type === 'plate_loaded',
    JSON.stringify(loadUsed),
  );

  const attributedSets = await admin.query(
    `select count(*)::int as count, bool_and(s.logged_by = $2) as all_attributed
     from public.sets s join public.workout_exercises we on we.id = s.workout_exercise_id
     where we.workout_id = $1`,
    [workoutId, T],
  );
  record(
    'Every set a trainer logs is attributed to the trainer',
    attributedSets.rows[0].count === 2 && attributedSets.rows[0].all_attributed === true,
    JSON.stringify(attributedSets.rows[0]),
  );

  const prs = await admin.query(
    'select count(*)::int as count from public.rep_prs where user_id = $1',
    [C],
  );
  record(
    'The PR trigger chain runs for trainer-logged sets (client PRs are recomputed)',
    prs.rows[0].count > 0,
    JSON.stringify(prs.rows[0]),
  );

  const benchPressId = (
    await admin.query("select id from public.exercises where name = 'Barbell Bench Press'")
  ).rows[0].id;
  const builtIn = await logFor(T, C, logPayload(benchPressId, twoSets));
  const builtInRef = await admin.query(
    'select exercise_id from public.workout_exercises where workout_id = $1',
    [builtIn.rows[0].id],
  );
  record(
    'A built-in exercise is referenced directly, not copied',
    builtInRef.rows[0].exercise_id === benchPressId,
  );

  await expectThrows(
    logFor(T, CP, logPayload(trainerCustom, twoSets)),
    'Logging is refused while the client link is still pending',
    /not an active client/,
  );
  await expectThrows(
    logFor(T, CO, logPayload(trainerCustom, twoSets)),
    'Logging is refused for a client with no link to the trainer',
    /not an active client/,
  );
  await expectThrows(
    logFor(TE, C, logPayload(trainerCustom, twoSets)),
    'Logging is refused when the trainer entitlement has expired',
    /entitlement is not active/,
  );
  await expectThrows(
    logFor(TN, C, logPayload(trainerCustom, twoSets)),
    'Logging is refused when the trainer has no entitlement at all',
    /entitlement is not active/,
  );
  await expectThrows(
    logFor(T, C, logPayload(otherUsersCustom, twoSets)),
    "Logging is refused for another user's custom exercise",
    /not in this trainer's library/,
  );
  await expectThrows(
    logFor(T, C, logPayload(retiredCustom, twoSets)),
    'Logging is refused for a deactivated exercise',
    /not available/,
  );

  await expectThrows(
    asUser(T, (client) =>
      client.query('select public.trainer_log_workout($1, $2, $3::jsonb)', [
        T,
        C,
        logPayload(trainerCustom, twoSets),
      ]),
    ),
    'The logging function is not callable by an authenticated user directly (service role only)',
    /permission denied/,
  );

  const clientSeesOwn = await asUser(C, (client) =>
    client.query('select logged_by from public.workouts where id = $1', [workoutId]),
  );
  record(
    'The client sees the workout their trainer logged, with the trainer attributed',
    clientSeesOwn.rows.length === 1 && clientSeesOwn.rows[0].logged_by === T,
    JSON.stringify(clientSeesOwn.rows),
  );

  const trainerSeesClient = await asUser(T, (client) =>
    client.query('select id from public.workouts where user_id = $1', [C]),
  );
  record(
    'An active trainer sees the client workouts',
    trainerSeesClient.rows.length >= 1,
    `${trainerSeesClient.rows.length} rows`,
  );

  const trainerSeesCopy = await asUser(T, (client) =>
    client.query('select id from public.exercises where id = $1', [clientCopy.rows[0].id]),
  );
  record(
    "An active trainer can read the client's custom exercises shown in their history",
    trainerSeesCopy.rows.length === 1,
  );

  const trainerSeesPrs = await asUser(T, (client) =>
    client.query('select id from public.rep_prs where user_id = $1', [C]),
  );
  record(
    'An active trainer can read the client PRs',
    trainerSeesPrs.rows.length > 0,
    `${trainerSeesPrs.rows.length} rows`,
  );

  const trainerSeesProfile = await asUser(T, (client) =>
    client.query('select id from public.users where id = $1', [C]),
  );
  record(
    "An active trainer can read the client's profile (body measurements)",
    trainerSeesProfile.rows.length === 1,
  );

  const pendingHidden = await asUser(T, (client) =>
    client.query('select id from public.workouts where user_id = $1', [CP]),
  );
  record(
    'A trainer cannot read a pending client',
    pendingHidden.rows.length === 0,
    `${pendingHidden.rows.length} rows`,
  );
  const unlinkedHidden = await asUser(T, (client) =>
    client.query('select id from public.workouts where user_id = $1', [CO]),
  );
  record('A trainer cannot read a client with no link', unlinkedHidden.rows.length === 0);
  const noPlanHidden = await asUser(TN, (client) =>
    client.query('select id from public.workouts where user_id = $1', [C]),
  );
  record(
    'A trainer without the entitlement cannot read client workouts',
    noPlanHidden.rows.length === 0,
  );

  const clientSeesLink = await asUser(C, (client) =>
    client.query('select id from public.trainer_clients where client_id = $1', [C]),
  );
  record('A client can see their trainer links', clientSeesLink.rows.length >= 1);
  const otherSeesLink = await asUser(CO, (client) =>
    client.query('select id from public.trainer_clients where client_id = $1', [C]),
  );
  record(
    'Another user cannot see a link between a trainer and a client',
    otherSeesLink.rows.length === 0,
  );

  // Every trainer write to a client's workouts is recorded in trainer_actions
  // (20261018120000_record_trainer_writes.sql). A workout the client logged
  // themselves, so the edits below are a trainer changing the client's own data.
  const clientOwnWorkout = (
    await admin.query(
      "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Client own session', '2026-10-02T09:00:00Z', '2026-10-02T10:00:00Z') returning id",
      [C],
    )
  ).rows[0].id;
  const clientOwnExercise = (
    await admin.query(
      'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
      [clientOwnWorkout, squat],
    )
  ).rows[0].id;
  const clientOwnSet = (
    await admin.query(
      "insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 80, 8, '2026-10-02T09:30:00Z') returning id",
      [clientOwnExercise],
    )
  ).rows[0].id;
  const actionsFor = (client, targetId) =>
    client.query(
      'select trainer_id, client_id, action, target_table, details from public.trainer_actions where target_id = $1 order by created_at',
      [targetId],
    );

  const trainerEdit = await asUser(T, async (client) => {
    await client.query('update public.sets set weight_kg = 85 where id = $1', [clientOwnSet]);
    return actionsFor(client, clientOwnSet);
  });
  const editRow = trainerEdit.rows[0];
  record(
    "A trainer editing a client's own set is recorded, with the field's before and after",
    trainerEdit.rows.length === 1 &&
      editRow.action === 'set.edited' &&
      editRow.trainer_id === T &&
      editRow.client_id === C &&
      editRow.details.workout_id === clientOwnWorkout &&
      Number(editRow.details.changes.weight_kg.from) === 80 &&
      Number(editRow.details.changes.weight_kg.to) === 85 &&
      !('reps' in editRow.details.changes),
    JSON.stringify(trainerEdit.rows),
  );

  const trainerAdds = await asUser(T, async (client) => {
    const added = await client.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 2, 80, 8, now()) returning id',
      [clientOwnExercise],
    );
    return actionsFor(client, added.rows[0].id);
  });
  record(
    "A trainer adding a set to a client's workout is recorded with its values",
    trainerAdds.rows.length === 1 &&
      trainerAdds.rows[0].action === 'set.added' &&
      Number(trainerAdds.rows[0].details.values.weight_kg) === 80,
    JSON.stringify(trainerAdds.rows),
  );

  const trainerDeletes = await asUser(T, async (client) => {
    await client.query('update public.workouts set deleted_at = now() where id = $1', [
      clientOwnWorkout,
    ]);
    return actionsFor(client, clientOwnWorkout);
  });
  record(
    "A trainer deleting a client's workout is recorded as workout.deleted",
    trainerDeletes.rows.length === 1 && trainerDeletes.rows[0].action === 'workout.deleted',
    JSON.stringify(trainerDeletes.rows),
  );

  const trainerNoOp = await asUser(T, async (client) => {
    await client.query('update public.sets set weight_kg = weight_kg where id = $1', [
      clientOwnSet,
    ]);
    return actionsFor(client, clientOwnSet);
  });
  record(
    'A trainer write that changes nothing a person would see records nothing',
    trainerNoOp.rows.length === 0,
    JSON.stringify(trainerNoOp.rows),
  );

  const clientOwnEdit = await asUser(C, async (client) => {
    await client.query('update public.sets set reps = 9 where id = $1', [clientOwnSet]);
    return client.query('select id from public.trainer_actions where target_id = $1', [
      clientOwnSet,
    ]);
  });
  record(
    "A client's edit of their own set records no trainer action",
    clientOwnEdit.rows.length === 0,
    JSON.stringify(clientOwnEdit.rows),
  );

  const serviceRoleEdit = await (async () => {
    await admin.query('begin');
    try {
      await admin.query('update public.sets set reps = 10 where id = $1', [clientOwnSet]);
      return await admin.query('select id from public.trainer_actions where target_id = $1', [
        clientOwnSet,
      ]);
    } finally {
      await admin.query('rollback');
    }
  })();
  record(
    'A write that does not come from a signed-in trainer (the API, an admin) records nothing',
    serviceRoleEdit.rows.length === 0,
    JSON.stringify(serviceRoleEdit.rows),
  );

  // The record is the client's to read: a committed trainer edit shows up for them.
  await asUserCommitted(T, (client) =>
    client.query('update public.sets set reps = 7 where id = $1', [clientOwnSet]),
  );
  const clientSeesAudit = await asUser(C, (client) => actionsFor(client, clientOwnSet));
  record(
    "The client can read the record of their trainer's edit",
    clientSeesAudit.rows.length === 1 &&
      clientSeesAudit.rows[0].action === 'set.edited' &&
      clientSeesAudit.rows[0].trainer_id === T,
    JSON.stringify(clientSeesAudit.rows),
  );

  // A trainer logs their client's cardio (20270110100000_trainer_logs_client_cardio.sql): the live
  // workout a trainer runs for a client is the live workout itself, Cardio page and all. Added,
  // changed and removed under their RLS -- always the client's row -- and each recorded; nobody
  // else can, nor a trainer without the entitlement, and the client's own cardio records nothing.
  {
    const cardioWorkout = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Run with my trainer', now() - interval '1 hour', now()) returning id",
        [C],
      )
    ).rows[0].id;
    const insertCardio = (client, activity, seconds) =>
      client.query(
        'insert into public.workout_cardio (workout_id, activity, duration_seconds, distance_m) values ($1, $2, $3, 3000) returning id, user_id',
        [cardioWorkout, activity, seconds],
      );
    const added = (await asUserCommitted(T, (client) => insertCardio(client, 'treadmill', 1200)))
      .rows[0];
    record(
      "An active trainer can add cardio to their client's workout, and it is the client's",
      added.user_id === C,
    );
    const afterAdd = await asUser(C, (client) => actionsFor(client, added.id));
    record(
      "A trainer adding a client's cardio is recorded as cardio.added, with its figures",
      afterAdd.rows.length === 1 &&
        afterAdd.rows[0].action === 'cardio.added' &&
        afterAdd.rows[0].trainer_id === T &&
        afterAdd.rows[0].target_table === 'workout_cardio' &&
        afterAdd.rows[0].details.workout_id === cardioWorkout &&
        Number(afterAdd.rows[0].details.values.duration_seconds) === 1200 &&
        afterAdd.rows[0].details.values.activity === 'treadmill',
      JSON.stringify(afterAdd.rows),
    );

    const edited = await asUserCommitted(T, (client) =>
      client.query('update public.workout_cardio set duration_seconds = 1500 where id = $1', [
        added.id,
      ]),
    );
    const afterEdit = await asUser(C, (client) => actionsFor(client, added.id));
    const editRecord = afterEdit.rows[1];
    record(
      "A trainer changing a client's cardio is recorded as cardio.edited, with only what changed",
      edited.rowCount === 1 &&
        afterEdit.rows.length === 2 &&
        editRecord.action === 'cardio.edited' &&
        Number(editRecord.details.changes.duration_seconds.from) === 1200 &&
        Number(editRecord.details.changes.duration_seconds.to) === 1500 &&
        !('distance_m' in editRecord.details.changes),
      JSON.stringify(afterEdit.rows),
    );

    await expectThrows(
      asUser(CO, (client) => insertCardio(client, 'walking', 600)),
      "Someone who isn't their trainer can't add a client's cardio",
      /row-level security/,
    );
    await expectThrows(
      asUser(TN, (client) => insertCardio(client, 'walking', 600)),
      "A trainer without the entitlement can't add a client's cardio",
      /row-level security/,
    );
    const strangerRemoves = await asUser(CO, (client) =>
      client.query('delete from public.workout_cardio where id = $1', [added.id]),
    );
    record("Someone who isn't their trainer can't remove a client's cardio", strangerRemoves.rowCount === 0);

    const removed = await asUserCommitted(T, (client) =>
      client.query('delete from public.workout_cardio where id = $1', [added.id]),
    );
    const afterRemove = await asUser(C, (client) => actionsFor(client, added.id));
    const removeRecord = afterRemove.rows[afterRemove.rows.length - 1];
    record(
      "A trainer removing a client's cardio is recorded as cardio.removed, with what it was",
      removed.rowCount === 1 &&
        removeRecord.action === 'cardio.removed' &&
        Number(removeRecord.details.values.duration_seconds) === 1500,
      JSON.stringify(afterRemove.rows),
    );

    const clientsOwn = (await asUserCommitted(C, (client) => insertCardio(client, 'walking', 900)))
      .rows[0];
    const clientsOwnRecords = await asUser(C, (client) => actionsFor(client, clientsOwn.id));
    record("A client's own cardio records no trainer action", clientsOwnRecords.rows.length === 0);
  }

  // Lapsed entitlement stops access, and restoring it brings access back.
  await admin.query(
    "update public.subscriptions set current_period_ends_at = now() - interval '1 day' where user_id = $1",
    [T],
  );
  const lapsed = await asUser(T, (client) =>
    client.query('select id from public.workouts where user_id = $1', [C]),
  );
  record(
    'A lapsed Trainer entitlement stops the trainer reading client workouts',
    lapsed.rows.length === 0,
  );
  await admin.query(
    "update public.subscriptions set current_period_ends_at = now() + interval '30 days' where user_id = $1",
    [T],
  );

  // An ended link stops access, and the client keeps their data.
  await admin.query(
    "update public.trainer_clients set status = 'ended', ended_at = now() where trainer_id = $1 and client_id = $2",
    [T, C],
  );
  const ended = await asUser(T, (client) =>
    client.query('select id from public.workouts where user_id = $1', [C]),
  );
  record('An ended link stops the trainer reading the client workouts', ended.rows.length === 0);
  const clientKeeps = await asUser(C, (client) =>
    client.query('select id from public.workouts where user_id = $1', [C]),
  );
  record('An ended link leaves the client data intact', clientKeeps.rows.length >= 1);
  await admin.query(
    "update public.trainer_clients set status = 'active', ended_at = null where trainer_id = $1 and client_id = $2",
    [T, C],
  );

  // Direct writes (the database backstop for the API path).
  const directInsert = await asUser(T, (client) =>
    client.query(
      "insert into public.workouts (user_id, name, performed_at) values ($1, 'Direct entry', now()) returning logged_by",
      [C],
    ),
  );
  record(
    'An active trainer can insert a workout for a client directly, attributed to the trainer',
    directInsert.rows[0].logged_by === T,
    JSON.stringify(directInsert.rows[0]),
  );
  await expectThrows(
    asUser(T, (client) =>
      client.query(
        "insert into public.workouts (user_id, name, performed_at) values ($1, 'Not allowed', now())",
        [CO],
      ),
    ),
    'A trainer cannot insert a workout for an unlinked user',
    RLS_ERROR,
  );

  const spoofed = await asUser(C, (client) =>
    client.query(
      "insert into public.workouts (user_id, name, performed_at, logged_by) values ($1, 'Self entry', now(), $2) returning logged_by",
      [C, T],
    ),
  );
  record(
    'A client cannot claim a workout was logged by their trainer',
    spoofed.rows[0].logged_by === null,
    JSON.stringify(spoofed.rows[0]),
  );
  const frozen = await asUser(C, (client) =>
    client.query('update public.workouts set logged_by = null where id = $1 returning logged_by', [
      workoutId,
    ]),
  );
  record(
    'A client cannot change the attribution on a trainer-logged workout',
    frozen.rows[0].logged_by === T,
    JSON.stringify(frozen.rows[0]),
  );

  await expectThrows(
    asUser(C, (client) =>
      client.query('insert into public.trainer_clients (trainer_id, client_id) values ($1, $2)', [
        CO,
        C,
      ]),
    ),
    'A client cannot create their own trainer link',
    /permission denied|row-level security/i,
  );
  // Invites: a trainer sees only their own, and nobody can write them directly.
  await admin.query(
    "insert into public.trainer_invites (trainer_id, email, display_name) values ($1, 'invitee@test.local', 'Invitee')",
    [T],
  );
  const ownInvites = await asUser(T, (client) =>
    client.query('select id from public.trainer_invites where trainer_id = $1', [T]),
  );
  record(
    'A trainer can see their own invites',
    ownInvites.rows.length >= 1,
    `${ownInvites.rows.length} rows`,
  );
  const inviteeCannotSee = await asUser(C, (client) =>
    client.query("select id from public.trainer_invites where email = 'invitee@test.local'"),
  );
  record(
    'An invited address cannot see the invite before it is claimed',
    inviteeCannotSee.rows.length === 0,
  );
  await expectThrows(
    asUser(T, (client) =>
      client.query(
        "insert into public.trainer_invites (trainer_id, email) values ($1, 'direct@test.local')",
        [T],
      ),
    ),
    'A trainer cannot write invites directly (the API owns the rules)',
    /permission denied|row-level security/i,
  );
  await expectThrows(
    admin.query(
      "insert into public.trainer_invites (trainer_id, email) values ($1, 'invitee@test.local')",
      [T],
    ),
    'Only one pending invite exists per trainer and email',
    /duplicate key|unique/i,
  );
  await expectThrows(
    asUser(T, (client) => client.query('select public.find_auth_user_id_by_email($1)', ['x@y.z'])),
    'The old email lookup function is gone',
    /does not exist|permission denied/,
  );

  const auditId = randomUUID();
  await admin.query(
    "insert into public.trainer_actions (id, trainer_id, client_id, action) values ($1, $2, $3, 'test')",
    [auditId, T, C],
  );
  await expectThrows(
    admin.query("update public.trainer_actions set action = 'changed' where id = $1", [auditId]),
    'Trainer audit rows cannot be updated',
    /append-only/,
  );
  await expectThrows(
    admin.query('delete from public.trainer_actions where id = $1', [auditId]),
    'Trainer audit rows cannot be deleted',
    /append-only/,
  );

  // ---- trainer-tracked clients without an account ----
  // A placeholder account stands in for a client who has no Progresso account.
  // Claiming moves its history onto the client's own account.
  const placeholder = randomUUID();
  const placeholderOpen = randomUUID();
  const trackedClaimant = randomUUID();
  await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6)', [
    placeholder,
    'placeholder-1@placeholders.invalid',
    placeholderOpen,
    'placeholder-2@placeholders.invalid',
    trackedClaimant,
    'tracked-claimant@test.local',
  ]);
  const trackPlaceholder = async (id, codeHash) => {
    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status, source) values ($1, $2, 'active', 'managed')",
      [T, id],
    );
    await admin.query(
      "insert into public.trainer_placeholder_clients (trainer_id, placeholder_user_id, code_hash, code_expires_at) values ($1, $2, $3, now() + interval '30 days')",
      [T, id, codeHash],
    );
  };
  await trackPlaceholder(placeholder, 'code-hash-1');
  await trackPlaceholder(placeholderOpen, 'code-hash-2');

  // Logged the same way the API logs it.
  const trackedLog = await logFor(T, placeholder, logPayload(trainerCustom, twoSets));
  const trackedWorkoutId = trackedLog.rows[0].id;

  // Rep ranges the trainer set for the tracked client: on their copy of a custom
  // exercise, and on a built-in one. And the profile the trainer entered for them,
  // beside the claimant's own -- which has no height or weight yet.
  await admin.query(
    `update public.users set display_name = 'Tracked Name', birthday = '1990-01-01',
       height_value = 180, height_unit = 'cm', weight_value = 80, weight_unit = 'kg'
     where id = $1`,
    [placeholder],
  );
  await admin.query(
    `update public.users set display_name = 'Own Name', birthday = '2000-05-05',
       height_value = null, weight_value = null
     where id = $1`,
    [trackedClaimant],
  );
  const placeholderCopy = await admin.query(
    'select id from public.exercises where created_by = $1 limit 1',
    [placeholder],
  );
  const builtInForClaim = await admin.query(
    'select id from public.exercises where created_by is null limit 1',
  );
  await admin.query(
    `insert into public.exercise_progression_settings (user_id, exercise_id, rep_range_min, rep_range_max)
     values ($1, $2, 6, 8), ($1, $3, 10, 15)`,
    [placeholder, placeholderCopy.rows[0].id, builtInForClaim.rows[0].id],
  );

  const claimed = await admin.query('select public.claim_placeholder_history($1, $2) as moved', [
    placeholder,
    trackedClaimant,
  ]);
  record(
    'Claiming moves the tracked workouts onto the client account',
    claimed.rows[0].moved === 1,
    JSON.stringify(claimed.rows[0]),
  );

  const moved = await admin.query('select user_id, logged_by from public.workouts where id = $1', [
    trackedWorkoutId,
  ]);
  record(
    'The moved workout belongs to the client and keeps its trainer attribution',
    moved.rows[0].user_id === trackedClaimant && moved.rows[0].logged_by === T,
    JSON.stringify(moved.rows[0]),
  );

  const placeholderLeft = await admin.query(
    `select
       (select count(*)::int from public.workouts where user_id = $1) as workouts,
       (select count(*)::int from public.exercises where created_by = $1) as exercises,
       (select count(*)::int from public.rep_prs where user_id = $1) as prs,
       (select count(*)::int from public.workout_exercises where user_id = $1) as workout_exercises`,
    [placeholder],
  );
  record(
    'Nothing is left on the placeholder account after the claim',
    Object.values(placeholderLeft.rows[0]).every((count) => count === 0),
    JSON.stringify(placeholderLeft.rows[0]),
  );

  const clientOwnsExercise = await admin.query(
    `select we.exercise_id, e.created_by, e.photo_url
     from public.workout_exercises we join public.exercises e on e.id = we.exercise_id
     where we.workout_id = $1`,
    [trackedWorkoutId],
  );
  record(
    "The client's history uses an exercise copy they own, with its photo",
    clientOwnsExercise.rows.length === 1 &&
      clientOwnsExercise.rows[0].created_by === trackedClaimant &&
      clientOwnsExercise.rows[0].photo_url === 'https://example.test/gym-b.jpg',
    JSON.stringify(clientOwnsExercise.rows),
  );

  const clientPrs = await admin.query(
    'select count(*)::int as count from public.rep_prs where user_id = $1',
    [trackedClaimant],
  );
  record('PRs are rebuilt for the client from the moved sets', clientPrs.rows[0].count > 0);

  const ranges = await admin.query(
    `select
       (select count(*)::int from public.exercise_progression_settings where user_id = $1) as client,
       (select count(*)::int from public.exercise_progression_settings where user_id = $2) as placeholder`,
    [trackedClaimant, placeholder],
  );
  record(
    "Only workouts move: the trainer's rep ranges for the tracked client stay behind",
    ranges.rows[0].client === 0 && ranges.rows[0].placeholder === 0,
    JSON.stringify(ranges.rows[0]),
  );

  const claimantProfile = await admin.query(
    `select display_name, birthday::text, height_value, weight_value
     from public.users where id = $1`,
    [trackedClaimant],
  );
  record(
    "The client's profile stays exactly as they made it -- not even a blank is filled",
    claimantProfile.rows[0].display_name === 'Own Name' &&
      claimantProfile.rows[0].birthday === '2000-05-05' &&
      claimantProfile.rows[0].height_value === null &&
      claimantProfile.rows[0].weight_value === null,
    JSON.stringify(claimantProfile.rows[0]),
  );

  const links = await admin.query(
    'select client_id, status, source from public.trainer_clients where trainer_id = $1 and client_id in ($2, $3)',
    [T, trackedClaimant, placeholder],
  );
  record(
    'The trainer link moves to the client active and linked: entering the code keeps the trainer',
    links.rows.length === 1 &&
      links.rows[0].client_id === trackedClaimant &&
      links.rows[0].status === 'active' &&
      links.rows[0].source === 'linked',
    JSON.stringify(links.rows),
  );

  await expectThrows(
    admin.query('select public.claim_placeholder_history($1, $2)', [placeholder, trackedClaimant]),
    'A placeholder can only be claimed once',
    /no unclaimed placeholder/,
  );

  // Merging: the client already has the same exercise, so the history uses it.
  const mergeClaimant = randomUUID();
  const mergePlaceholder = randomUUID();
  await admin.query(
    "insert into auth.users (id, email) values ($1, 'merge-claimant@test.local'), ($2, 'placeholder-3@placeholders.invalid')",
    [mergeClaimant, mergePlaceholder],
  );
  const ownCopy = randomUUID();
  const ownOtherGrip = randomUUID();
  await admin.query(
    // The same machine as the trainer's -- different setup notes, which never split one -- and one
    // held with another grip.
    `insert into public.exercises (id, created_by, name, muscle_group, movement_type, gym, attachment, photo_url, load_type, pulley, equipment, grip, setup_details) values
       ($1, $2, 'Gym B Chest Machine', 'chest', 'bilateral', 'Gym B', 'Wide bar', 'https://example.test/gym-b.jpg', 'double_stack', 'lighter', 'machine', 'Neutral grip', 'Seat height: 5'),
       ($3, $2, 'Gym B Chest Machine', 'chest', 'bilateral', 'Gym B', 'Wide bar', 'https://example.test/gym-b.jpg', 'double_stack', 'lighter', 'machine', 'Close grip', null)`,
    [ownCopy, mergeClaimant, ownOtherGrip],
  );
  await trackPlaceholder(mergePlaceholder, 'code-hash-3');
  await logFor(T, mergePlaceholder, logPayload(trainerCustom, twoSets));
  await admin.query('select public.claim_placeholder_history($1, $2)', [
    mergePlaceholder,
    mergeClaimant,
  ]);
  const mergedUse = await admin.query(
    `select we.exercise_id from public.workout_exercises we
     join public.workouts w on w.id = we.workout_id where w.user_id = $1`,
    [mergeClaimant],
  );
  record(
    'When the client already has the same machine, the history uses their own copy (whatever its setup notes) -- not a same-named one with another grip',
    mergedUse.rows.length === 1 && mergedUse.rows[0].exercise_id === ownCopy,
    JSON.stringify(mergedUse.rows),
  );

  // An open workout on both sides blocks the claim until one is finished.
  await logFor(
    T,
    placeholderOpen,
    JSON.stringify({
      name: 'Open session',
      performedAt: '2026-10-02T09:00:00Z',
      exercises: [{ exerciseId: benchPressId, sets: twoSets }],
    }),
  );
  await admin.query(
    "insert into public.workouts (user_id, name, performed_at) values ($1, 'Their own session', now())",
    [trackedClaimant],
  );
  const openClaimant = randomUUID();
  await admin.query("insert into auth.users (id, email) values ($1, 'open-claimant@test.local')", [
    openClaimant,
  ]);
  await admin.query(
    "insert into public.workouts (user_id, name, performed_at) values ($1, 'Their own session', now())",
    [openClaimant],
  );
  await expectThrows(
    admin.query('select public.claim_placeholder_history($1, $2)', [placeholderOpen, openClaimant]),
    'A claim waits while both accounts have an open workout',
    /finish or cancel/,
  );

  // A tracked client in a group workout keeps their place in the group when they claim: the
  // place goes with the workout (it used to stay with the placeholder, and went when the API
  // deleted it).
  const groupClaimant = randomUUID();
  const groupPlaceholder = randomUUID();
  await admin.query(
    `insert into auth.users (id, email) values
       ($1, 'group-claimant@test.local'),
       ($2, 'placeholder-group@placeholders.invalid')`,
    [groupClaimant, groupPlaceholder],
  );
  await trackPlaceholder(groupPlaceholder, 'code-hash-group');
  const claimGroup = randomUUID();
  const sharedGroup = randomUUID();
  await admin.query(
    `insert into public.workout_groups (id, host_id, name, status, finished_at) values
       ($1, $3, 'Claimed group', 'finished', now()),
       ($2, $3, 'Shared group', 'finished', now())`,
    [claimGroup, sharedGroup, T],
  );
  await admin.query(
    `insert into public.workout_group_members (group_id, user_id, role, status, is_guest, added_by) values
       ($1, $3, 'host', 'joined', false, $3),
       ($1, $4, 'member', 'joined', false, $3),
       ($2, $3, 'host', 'joined', false, $3),
       ($2, $4, 'member', 'joined', false, $3),
       ($2, $5, 'member', 'invited', false, $3)`,
    [claimGroup, sharedGroup, T, groupPlaceholder, groupClaimant],
  );
  await admin.query(
    `insert into public.workouts (user_id, name, performed_at, completed_at, group_id) values
       ($1, 'Claimed group', now(), now(), $2),
       ($1, 'Shared group', now(), now(), $3)`,
    [groupPlaceholder, claimGroup, sharedGroup],
  );
  await admin.query('select public.claim_placeholder_history($1, $2)', [
    groupPlaceholder,
    groupClaimant,
  ]);
  const groupPlaces = await admin.query(
    `select group_id, user_id, status from public.workout_group_members
     where user_id = any($1::uuid[]) order by group_id, user_id`,
    [[groupPlaceholder, groupClaimant]],
  );
  const placeIn = (groupId) =>
    groupPlaces.rows
      .filter((row) => row.group_id === groupId)
      .map((row) => [row.user_id, row.status]);
  record(
    'Claiming keeps a tracked client in their group workout: the place moves to the client, joined',
    JSON.stringify(placeIn(claimGroup)) === JSON.stringify([[groupClaimant, 'joined']]),
    JSON.stringify(groupPlaces.rows),
  );
  record(
    'A group the client was already invited to keeps one place for them, joined, and none for the placeholder',
    JSON.stringify(placeIn(sharedGroup)) === JSON.stringify([[groupClaimant, 'joined']]),
    JSON.stringify(groupPlaces.rows),
  );
  // As the API does once a claim is done: nothing of the client's group places goes with it.
  await admin.query('delete from auth.users where id = $1', [groupPlaceholder]);
  const keptPlaces = await admin.query(
    "select count(*)::int as n from public.workout_group_members where user_id = $1 and status = 'joined'",
    [groupClaimant],
  );
  record(
    'Deleting the claimed placeholder leaves the client in both groups',
    keptPlaces.rows[0].n === 2,
    JSON.stringify(keptPlaces.rows[0]),
  );

  // Someone a claim took out before this: their group workout is theirs, their place gone. The
  // repair gives it back, joined -- and never brings back someone who left (their workout there
  // is deleted when they leave).
  const lostMember = randomUUID();
  const leaver = randomUUID();
  await admin.query(
    "insert into auth.users (id, email) values ($1, 'lost-member@test.local'), ($2, 'leaver@test.local')",
    [lostMember, leaver],
  );
  await admin.query(
    "insert into public.workout_group_members (group_id, user_id, role, status, is_guest, added_by) values ($1, $2, 'member', 'left', false, $3)",
    [claimGroup, leaver, T],
  );
  await admin.query(
    `insert into public.workouts (user_id, name, performed_at, completed_at, group_id, deleted_at) values
       ($1, 'Claimed group', now(), now(), $3, null),
       ($2, 'Claimed group', now(), now(), $3, now())`,
    [lostMember, leaver, claimGroup],
  );
  const restored = await admin.query('select public.restore_lost_group_places() as n');
  const afterRestore = await admin.query(
    `select user_id, role, status from public.workout_group_members
     where group_id = $1 and user_id = any($2::uuid[]) order by user_id`,
    [claimGroup, [lostMember, leaver]],
  );
  const statusOf = (id) => afterRestore.rows.find((row) => row.user_id === id)?.status;
  record(
    'The repair gives back a lost group place, joined, and leaves someone who left out',
    restored.rows[0].n === 1 && statusOf(lostMember) === 'joined' && statusOf(leaver) === 'left',
    JSON.stringify({ restored: restored.rows[0], rows: afterRestore.rows }),
  );
  const restoredAgain = await admin.query('select public.restore_lost_group_places() as n');
  record(
    'The repair changes nothing when run again',
    restoredAgain.rows[0].n === 0,
    JSON.stringify(restoredAgain.rows[0]),
  );

  const expectSucceeds = async (promise, name) => {
    try {
      await promise;
      record(name, true);
    } catch (err) {
      record(name, false, err instanceof Error ? err.message : String(err));
    }
  };

  // ---- live sessions and group workouts ----
  // A host, a joined member, a guest (no login), and an outsider with no link.
  const host = randomUUID();
  const member = randomUUID();
  const guest = randomUUID();
  const outsider = randomUUID();
  await admin.query(
    'insert into auth.users (id, email) values ($1, $2), ($3, $4), ($5, $6), ($7, $8)',
    [
      host,
      'group-host@test.local',
      member,
      'group-member@test.local',
      guest,
      'guest-1@placeholders.invalid',
      outsider,
      'group-outsider@test.local',
    ],
  );
  const group = randomUUID();
  await admin.query(
    "insert into public.workout_groups (id, host_id, name) values ($1, $2, 'Thursday legs')",
    [group, host],
  );
  await admin.query(
    `insert into public.workout_group_members (group_id, user_id, role, status, is_guest, added_by) values
       ($1, $2, 'host', 'joined', false, $2),
       ($1, $3, 'member', 'joined', false, $2),
       ($1, $4, 'member', 'joined', true, $2)`,
    [group, host, member, guest],
  );
  const hostWorkout = randomUUID();
  const guestWorkout = randomUUID();
  await admin.query(
    `insert into public.workouts (id, user_id, name, performed_at, group_id) values
       ($1, $2, 'Legs', now(), $3),
       ($4, $5, 'Legs', now(), $3)`,
    [hostWorkout, host, group, guestWorkout, guest],
  );

  // One live workout at a time: while a person has an open self workout, a trainer
  // session or a group session for them cannot also be open. Cancelling the live one
  // frees them to start the next.
  await admin.query(
    "insert into public.workouts (user_id, name, performed_at) values ($1, 'Own run', now())",
    [member],
  );
  await expectThrows(
    admin.query(
      "insert into public.workouts (user_id, name, performed_at, logged_by) values ($1, 'Trainer run', now(), $2)",
      [member, host],
    ),
    'A trainer cannot start a session for someone who already has a live workout',
    /duplicate key|unique/i,
  );
  await expectThrows(
    admin.query(
      "insert into public.workouts (user_id, name, performed_at, group_id) values ($1, 'Group legs', now(), $2)",
      [member, group],
    ),
    'A person cannot join a group workout while they have a live workout',
    /duplicate key|unique/i,
  );
  await admin.query(
    "update public.workouts set deleted_at = now() where user_id = $1 and name = 'Own run'",
    [member],
  );
  // A cancelled workout is never logged: it cannot be completed, by any path.
  await expectThrows(
    admin.query(
      "update public.workouts set completed_at = now() where user_id = $1 and name = 'Own run'",
      [member],
    ),
    'A cancelled workout cannot be completed',
    /cancelled workout/i,
  );
  await expectSucceeds(
    admin.query(
      "insert into public.workouts (user_id, name, performed_at, group_id) values ($1, 'Group legs', now(), $2)",
      [member, group],
    ),
    'Once the live workout is cancelled, the person can start a group workout',
  );

  // Any joined member with an account can add exercises and sets to a group workout,
  // including a guest's, and can edit them.
  await expectSucceeds(
    asUserCommitted(member, (client) =>
      client.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [hostWorkout, benchPressId],
      ),
    ),
    'A joined member can add an exercise to another member’s group workout',
  );
  const memberSet = await asUserCommitted(member, (client) =>
    client.query(
      `insert into public.sets (workout_exercise_id, set_index, weight_kg, reps)
       select we.id, 1, 100, 5 from public.workout_exercises we where we.workout_id = $1
       returning id`,
      [hostWorkout],
    ),
  );
  record(
    'A joined member can enter sets in another member’s group workout',
    memberSet.rows.length === 1,
  );

  // Warm-ups and drop sets in a group workout: anyone in the group adds a drop under another
  // member's set -- move_sets moving that member's waiting set down under the group's policies --
  // and marks their set a warm-up; the drop is theirs, and neither is ever their PR. Rolled back.
  const hostBench = (
    await admin.query(
      'select id from public.workout_exercises where workout_id = $1 and exercise_id = $2',
      [hostWorkout, benchPressId],
    )
  ).rows[0].id;
  const groupMarks = await asUser(member, async (client) => {
    const setId = memberSet.rows[0].id;
    await client.query('update public.sets set completed_at = now() where id = $1', [setId]);
    const waiting = (
      await client.query(
        'insert into public.sets (workout_exercise_id, set_index) values ($1, 2) returning id',
        [hostBench],
      )
    ).rows[0].id;
    await client.query('select public.move_sets($1)', [
      JSON.stringify([{ id: waiting, setIndex: 3 }]),
    ]);
    await client.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_drop) values ($1, 2, 80, 6, now(), true)',
      [hostBench],
    );
    const slots = (
      await client.query(
        'select set_index, is_drop, user_id from public.sets where workout_exercise_id = $1 and deleted_at is null order by set_index',
        [hostBench],
      )
    ).rows;
    // The host's records, read as the host.
    const hostPrs = async () => {
      await asClaims(client, host);
      const rows = (
        await client.query(
          'select reps, best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 order by reps',
          [host, benchPressId],
        )
      ).rows.map((row) => `${row.best_weight_kg}x${row.reps}`);
      await asClaims(client, member);
      return rows;
    };
    const withDrop = await hostPrs();
    await client.query('update public.sets set is_warmup = true where id = $1', [setId]);
    const warmup = (await client.query('select is_warmup from public.sets where id = $1', [setId]))
      .rows[0]?.is_warmup;
    const asWarmup = await hostPrs();
    return { slots, withDrop, warmup, asWarmup };
  });
  const groupSlots = groupMarks.slots
    .map((row) => `${row.set_index}${row.is_drop ? 'd' : ''}`)
    .join(' ');
  record(
    'In a group workout, a member adds a drop set under another member’s set, their waiting set moving down (move_sets under the group’s policies)',
    groupSlots === '1 2d 3' && groupMarks.slots.every((row) => row.user_id === host),
    groupSlots,
  );
  record(
    'A drop set a groupmate adds is never its owner’s PR: the host’s bench PRs stay 100kg x 5',
    groupMarks.withDrop.join(' ') === '100.00x5',
    groupMarks.withDrop.join(' '),
  );
  record(
    'A member marks another member’s set a warm-up, and it stops being their PR',
    groupMarks.warmup === true && groupMarks.asWarmup.length === 0,
    `is_warmup=${groupMarks.warmup}, PRs: ${groupMarks.asWarmup.join(' ') || 'none'}`,
  );
  await expectThrows(
    asUser(outsider, (client) =>
      client.query('select public.move_sets($1)', [
        JSON.stringify([{ id: memberSet.rows[0].id, setIndex: 9 }]),
      ]),
    ),
    'Someone outside the group cannot move a member’s sets',
    /a set to move was not found/,
  );
  await expectThrows(
    asUser(outsider, (client) =>
      client.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_drop) values ($1, 2, 80, 6, now(), true)',
        [hostBench],
      ),
    ),
    'Someone outside the group cannot add a drop set to a member’s workout',
    RLS_ERROR,
  );
  const outsiderWarmup = await asUser(outsider, (client) =>
    client.query('update public.sets set is_warmup = true where id = $1 returning id', [
      memberSet.rows[0].id,
    ]),
  );
  record(
    'Someone outside the group cannot mark a member’s set a warm-up',
    outsiderWarmup.rows.length === 0,
  );
  await expectSucceeds(
    asUser(member, (client) =>
      client.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1)',
        [guestWorkout, benchPressId],
      ),
    ),
    'A joined member can add an exercise to a guest’s group workout',
  );

  // Outsiders see nothing of the group and cannot write to it.
  const outsiderRead = await asUser(outsider, (client) =>
    client.query('select id from public.workouts where id = $1', [hostWorkout]),
  );
  record('A non-member cannot read a group workout', outsiderRead.rows.length === 0);
  const outsiderGroup = await asUser(outsider, (client) =>
    client.query('select id from public.workout_groups where id = $1', [group]),
  );
  record('A non-member cannot read the group', outsiderGroup.rows.length === 0);
  await expectThrows(
    asUser(outsider, (client) =>
      client.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 2)',
        [hostWorkout, benchPressId],
      ),
    ),
    'A non-member cannot add to a group workout',
    RLS_ERROR,
  );

  // Leaving the group removes access at once.
  await admin.query(
    "update public.workout_group_members set status = 'left' where group_id = $1 and user_id = $2",
    [group, member],
  );
  const leftRead = await asUser(member, (client) =>
    client.query('select id from public.workouts where id = $1', [hostWorkout]),
  );
  record('Someone who has left the group loses access to its workouts', leftRead.rows.length === 0);
  await admin.query(
    "update public.workout_group_members set status = 'joined' where group_id = $1 and user_id = $2",
    [group, member],
  );

  // Exercises a member adds are visible to the group, and to no one else.
  const memberMachine = randomUUID();
  await admin.query(
    "insert into public.exercises (id, created_by, name, muscle_group, movement_type) values ($1, $2, 'Member Machine', 'chest', 'bilateral')",
    [memberMachine, member],
  );
  await asUserCommitted(member, (client) =>
    client.query(
      'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 3)',
      [hostWorkout, memberMachine],
    ),
  );
  const hostSeesExercise = await asUser(host, (client) =>
    client.query('select id from public.exercises where id = $1', [memberMachine]),
  );
  record(
    'A group member can read an exercise another member used in the group',
    hostSeesExercise.rows.length === 1,
  );
  const outsiderSeesExercise = await asUser(outsider, (client) =>
    client.query('select id from public.exercises where id = $1', [memberMachine]),
  );
  record(
    'An exercise used in a group is not visible outside it',
    outsiderSeesExercise.rows.length === 0,
  );

  // Finishing a group workout is an update the members may make.
  const finished = await asUser(member, (client) =>
    client.query('update public.workouts set completed_at = now() where id = $1 returning id', [
      guestWorkout,
    ]),
  );
  record('A joined member can finish a guest’s group workout', finished.rows.length === 1);

  // A trainer’s live session can use the client’s copy of the trainer’s exercise.
  const resolved = await admin.query('select public.resolve_client_exercise($1, $2, $3) as id', [
    T,
    C,
    trainerCustom,
  ]);
  record(
    'A trainer’s exercise resolves to the client’s copy for a live session',
    resolved.rows[0].id === clientCopy.rows[0].id,
    JSON.stringify(resolved.rows[0]),
  );
  await expectThrows(
    admin.query('select public.resolve_client_exercise($1, $2, $3)', [T, C, otherUsersCustom]),
    'A live session cannot use an exercise outside the trainer’s library',
    /not in this trainer/,
  );

  console.log('\nRunning blocking and reporting tests...\n');
  {
    const [blocker, blocked, bystander] = [randomUUID(), randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6)', [
      blocker,
      'blocker@test.local',
      blocked,
      'blocked@test.local',
      bystander,
      'bystander@test.local',
    ]);
    // Following each other, a pending trainer link request, and a group invite.
    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'accepted'), ($2, $1, 'pending'), ($1, $3, 'accepted')",
      [blocker, blocked, bystander],
    );
    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status, source) values ($1, $2, 'pending', 'linked')",
      [blocked, blocker],
    );
    const group = (
      await admin.query(
        "insert into public.workout_groups (host_id, name) values ($1, 'Blocked group') returning id",
        [blocked],
      )
    ).rows[0].id;
    await admin.query(
      "insert into public.workout_group_members (group_id, user_id, role, status, added_by) values ($1, $2, 'host', 'joined', $2), ($1, $3, 'member', 'invited', $2)",
      [group, blocked, blocker],
    );

    await admin.query('select public.block_user($1, $2)', [blocker, blocked]);
    // Twice is fine.
    await admin.query('select public.block_user($1, $2)', [blocker, blocked]);

    const count = async (sql, params) => (await admin.query(sql, params)).rows[0].n;
    record(
      'Blocking someone removes following each other, either way',
      (await count(
        'select count(*)::int as n from public.follows where (follower_id = $1 and followee_id = $2) or (follower_id = $2 and followee_id = $1)',
        [blocker, blocked],
      )) === 0,
    );
    record(
      'Blocking someone leaves your other follows alone',
      (await count(
        'select count(*)::int as n from public.follows where follower_id = $1 and followee_id = $2',
        [blocker, bystander],
      )) === 1,
    );
    record(
      'Blocking someone removes their group invite and trainer link request',
      (await count(
        "select count(*)::int as n from public.workout_group_members where user_id = $1 and status = 'invited'",
        [blocker],
      )) === 0 &&
        (await count(
          'select count(*)::int as n from public.trainer_clients where trainer_id = $1 and client_id = $2',
          [blocked, blocker],
        )) === 0,
    );
    await expectThrows(
      admin.query(
        "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'pending')",
        [blocked, blocker],
      ),
      'A blocked person cannot follow the person who blocked them',
      /blocked/,
    );
    await expectThrows(
      admin.query(
        "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'pending')",
        [blocker, blocked],
      ),
      'Nor can the blocker follow them while the block stands',
      /blocked/,
    );
    const blockedBetween = (
      await admin.query(
        'select public.is_blocked_between($1, $2) as a, public.is_blocked_between($2, $1) as b, public.is_blocked_between($1, $3) as c',
        [blocker, blocked, bystander],
      )
    ).rows[0];
    record(
      'A block counts in both directions, and only between those two',
      blockedBetween.a === true && blockedBetween.b === true && blockedBetween.c === false,
    );
    await expectThrows(
      admin.query('select public.block_user($1, $1)', [blocker]),
      'You cannot block yourself',
      /yourself/,
    );

    // Each person reads only their own block list, and nobody writes it directly.
    const ownList = await asUser(blocker, (c) =>
      c.query('select blocked_id from public.user_blocks'),
    );
    const theirView = await asUser(blocked, (c) =>
      c.query('select blocked_id from public.user_blocks'),
    );
    record(
      'You see your own block list, and the blocked person sees nothing of it',
      ownList.rowCount === 1 && theirView.rowCount === 0,
    );
    await expectThrows(
      asUser(blocked, (c) =>
        c.query('delete from public.user_blocks where blocked_id = $1 returning id', [blocked]),
      ).then((res) => {
        if (res.rowCount === 0) throw new Error('permission denied: no rows');
      }),
      'A blocked person cannot remove the block',
      /permission denied/,
    );

    await admin.query(
      "insert into public.user_reports (reporter_id, reported_user_id, reason, details) values ($1, $2, 'harassment', 'Sent abusive messages')",
      [blocker, blocked],
    );
    await expectThrows(
      asUser(blocker, (c) => c.query('select id from public.user_reports')),
      'Reports are not readable from the app, not even your own',
      /permission denied/,
    );
    await expectThrows(
      admin.query(
        "insert into public.user_reports (reporter_id, reported_user_id, reason) values ($1, $2, 'rude')",
        [blocker, blocked],
      ),
      'A report needs one of the listed reasons',
      /check constraint/,
    );
  }

  console.log('\nRunning account deletion tests...\n');
  {
    const [doomed, friend, guest] = [randomUUID(), randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6)', [
      doomed,
      `doomed-${doomed}@test.local`,
      friend,
      `friend-${friend}@test.local`,
      guest,
      `guest-${guest}@placeholders.invalid`,
    ]);
    const q = async (sql, params = []) => (await admin.query(sql, params)).rows;
    const n = async (sql, params = []) => (await q(sql, params))[0].n;

    // The person deleting their account: a custom exercise, a workout with a PR, a food and
    // a food log, a follow, a block and a push token.
    const doomedCurl = (
      await q(
        "insert into public.exercises (created_by, name, muscle_group) values ($1, 'Doomed Curl', 'biceps') returning id",
        [doomed],
      )
    )[0].id;
    const workout = async (userId, { groupId = null, done = true } = {}) =>
      (
        await q(
          'insert into public.workouts (user_id, name, performed_at, completed_at, group_id) values ($1, $2, $3, $4, $5) returning id',
          [userId, 'Arms', '2026-10-12T09:00:00Z', done ? '2026-10-12T10:00:00Z' : null, groupId],
        )
      )[0].id;
    const logged = async (workoutId, exerciseId, weight) => {
      const we = (
        await q(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [workoutId, exerciseId],
        )
      )[0].id;
      await q(
        "insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, $2, 8, '2026-10-12T09:30:00Z')",
        [we, weight],
      );
      return we;
    };
    await logged(await workout(doomed), doomedCurl, 30);
    const food = (
      await q(
        "insert into public.foods (created_by, name, calories, protein_g, carbs_g, fat_g) values ($1, 'Doomed Oats', 300, 10, 50, 5) returning id",
        [doomed],
      )
    )[0].id;
    await q(
      "insert into public.food_logs (user_id, food_id, food_name_snapshot, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g) values ($1, $2, 'Doomed Oats', 1, 'serving', 300, 10, 50, 5), ($3, $2, 'Doomed Oats', 1, 'serving', 300, 10, 50, 5)",
      [doomed, food, friend],
    );
    await q(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'accepted')",
      [friend, doomed],
    );
    await q(
      "insert into public.device_push_tokens (user_id, expo_push_token, platform) values ($1, 'ExponentPushToken[x]', 'ios')",
      [doomed],
    );

    // A live group they host: the friend has a workout in it using their custom exercise,
    // and a guest they added has one too.
    const group = (
      await q(
        "insert into public.workout_groups (host_id, name) values ($1, 'Arm day') returning id",
        [doomed],
      )
    )[0].id;
    await q(
      "insert into public.workout_group_members (group_id, user_id, role, status, is_guest, added_by) values ($1, $2, 'host', 'joined', false, $2), ($1, $3, 'member', 'joined', false, $2), ($1, $4, 'member', 'joined', true, $2)",
      [group, doomed, friend, guest],
    );
    await workout(doomed, { groupId: group, done: false });
    const friendGroupWorkout = await workout(friend, { groupId: group, done: false });
    const friendLogged = await logged(friendGroupWorkout, doomedCurl, 40);
    await logged(await workout(guest, { groupId: group, done: false }), doomedCurl, 20);

    // A copy of one of their exercises in the friend's library, still showing their photo.
    const copiedWithPhoto = (
      await q(
        'insert into public.exercises (created_by, name, muscle_group, photo_url) values ($1, $2, $3, $4) returning id',
        [
          friend,
          'Copied Row',
          'back',
          `https://example.supabase.co/storage/v1/object/public/equipment-photos/${doomed}/row.jpg`,
        ],
      )
    )[0].id;

    const accounts = (await q('select public.delete_account($1) as ids', [doomed]))[0].ids;
    record(
      'Deleting an account returns it and the guests it added, for the API to remove',
      accounts.length === 2 && accounts[0] === doomed && accounts[1] === guest,
    );
    await q('delete from auth.users where id = any($1::uuid[])', [accounts]);

    const leftovers = await n(
      `select (
         (select count(*) from public.workouts where user_id = any($1::uuid[])) +
         (select count(*) from public.workout_exercises where user_id = any($1::uuid[])) +
         (select count(*) from public.sets where user_id = any($1::uuid[])) +
         (select count(*) from public.rep_prs where user_id = any($1::uuid[])) +
         (select count(*) from public.exercises where created_by = any($1::uuid[])) +
         (select count(*) from public.foods where created_by = any($1::uuid[])) +
         (select count(*) from public.food_logs where user_id = any($1::uuid[])) +
         (select count(*) from public.follows where follower_id = any($1::uuid[]) or followee_id = any($1::uuid[])) +
         (select count(*) from public.device_push_tokens where user_id = any($1::uuid[])) +
         (select count(*) from public.users where id = any($1::uuid[])) +
         (select count(*) from public.workout_groups where host_id = any($1::uuid[]))
       )::int as n`,
      [accounts],
    );
    record('Nothing the deleted account or its guests owned is left', leftovers === 0);

    const moved = (
      await q(
        'select e.created_by, e.name, e.is_active, we.exercise_id from public.workout_exercises we join public.exercises e on e.id = we.exercise_id where we.id = $1',
        [friendLogged],
      )
    )[0];
    record(
      "A friend's workout that used the deleted person's custom exercise now uses their own copy",
      moved.created_by === friend && moved.name === 'Doomed Curl' && moved.is_active === true,
    );
    const friendPr = await q(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2',
      [friend, moved.exercise_id],
    );
    record(
      "The friend's PR on that exercise is rebuilt on their copy",
      friendPr.length === 1 && Number(friendPr[0].best_weight_kg) === 40,
    );
    const friendWorkouts = await q(
      'select id, group_id, completed_at from public.workouts where user_id = $1 order by created_at',
      [friend],
    );
    const groupOne = friendWorkouts.find((w) => w.id === friendGroupWorkout);
    record(
      "The friend's workout in the deleted host's live group is finished and kept as their own",
      groupOne?.group_id === null && groupOne?.completed_at !== null,
    );
    record(
      "A copy in someone else's library stops showing the deleted person's photo",
      (await q('select photo_url from public.exercises where id = $1', [copiedWithPhoto]))[0]
        .photo_url === null,
    );
    const friendLog = (
      await q('select food_id, food_name_snapshot from public.food_logs where user_id = $1', [
        friend,
      ])
    )[0];
    record(
      "The friend's food log of the deleted person's food keeps what was logged",
      friendLog.food_id === null && friendLog.food_name_snapshot === 'Doomed Oats',
    );

    // A trainer who tracked a client without an account deletes theirs.
    const [coach, tracked, recentlyOrphaned] = [randomUUID(), randomUUID(), randomUUID()];
    await q('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6)', [
      coach,
      `coach-${coach}@test.local`,
      tracked,
      `placeholder-${tracked}@placeholders.invalid`,
      recentlyOrphaned,
      `placeholder-${recentlyOrphaned}@placeholders.invalid`,
    ]);
    await q(
      "insert into public.trainer_placeholder_clients (trainer_id, placeholder_user_id, code_hash, code_expires_at) values ($1, $2, 'del-code-1', now() - interval '1 day'), ($1, $3, 'del-code-2', now() + interval '2 days')",
      [coach, tracked, recentlyOrphaned],
    );
    const trackedWorkout = await workout(tracked);
    await logged(trackedWorkout, benchPress, 60);

    const coachAccounts = (await q('select public.delete_account($1) as ids', [coach]))[0].ids;
    await q('delete from auth.users where id = any($1::uuid[])', [coachAccounts]);

    const claim = (
      await q(
        "select trainer_id, trainer_deleted_at, code_expires_at > now() + interval '29 days' as long_enough from public.trainer_placeholder_clients where placeholder_user_id = $1",
        [tracked],
      )
    )[0];
    record(
      "A trainer's tracked client stays claimable for 30 days after the trainer's account goes",
      claim?.trainer_id === null &&
        claim?.trainer_deleted_at !== null &&
        claim?.long_enough === true,
    );
    record(
      "and the tracked client's history is still there meanwhile",
      (await n('select count(*)::int as n from public.workouts where id = $1', [
        trackedWorkout,
      ])) === 1,
    );

    // 31 days on, nobody claimed it.
    await q(
      "update public.trainer_placeholder_clients set trainer_deleted_at = now() - interval '31 days' where placeholder_user_id = $1",
      [tracked],
    );
    const purged = (await q('select public.purge_unclaimed_tracked_clients() as n'))[0].n;
    record(
      'After 30 unclaimed days the tracked history and placeholder account are deleted',
      purged === 1 &&
        (await n('select count(*)::int as n from auth.users where id = $1', [tracked])) === 0 &&
        (await n('select count(*)::int as n from public.workouts where id = $1', [
          trackedWorkout,
        ])) === 0 &&
        (await n(
          'select count(*)::int as n from public.trainer_placeholder_clients where placeholder_user_id = $1',
          [tracked],
        )) === 0,
    );
    const claimant = randomUUID();
    await q('insert into auth.users (id, email) values ($1, $2)', [
      claimant,
      `claimant-${claimant}@test.local`,
    ]);
    await q('select public.claim_placeholder_history($1, $2)', [recentlyOrphaned, claimant]);
    record(
      'A tracked client can still claim their history after their trainer’s account is gone',
      (await n(
        'select count(*)::int as n from public.trainer_placeholder_clients where placeholder_user_id = $1 and claimed_by = $2',
        [recentlyOrphaned, claimant],
      )) === 1,
    );
    record(
      'A tracked client still inside its 30 days is kept',
      (await n('select count(*)::int as n from auth.users where id = $1', [recentlyOrphaned])) ===
        1,
    );

    await expectThrows(
      asUser(friend, (c) => c.query('select public.delete_account($1)', [friend])),
      'Nobody can call account deletion from the app, even on their own account',
      /permission denied/,
    );
  }

  console.log('\nRunning rep range tests...\n');
  {
    const lifter = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      lifter,
      `lifter-${lifter}@test.local`,
    ]);
    const profile = (
      await admin.query(
        'select rep_range_min, rep_range_max, progression_cues_enabled, training_comfort from public.users where id = $1',
        [lifter],
      )
    ).rows[0];
    record(
      'A new account starts at 8-12 with suggestions on and no comfort answer yet',
      profile.rep_range_min === 8 &&
        profile.rep_range_max === 12 &&
        profile.progression_cues_enabled === true &&
        profile.training_comfort === null,
    );

    await asUserCommitted(lifter, (c) =>
      c.query(
        "update public.users set rep_range_min = 5, rep_range_max = 10, training_comfort = 'follows_method' where id = $1",
        [lifter],
      ),
    );
    record(
      'You can set your own range and comfort answer',
      (
        await admin.query('select rep_range_min, rep_range_max from public.users where id = $1', [
          lifter,
        ])
      ).rows[0].rep_range_max === 10,
    );
    await expectThrows(
      admin.query('update public.users set rep_range_min = 11 where id = $1', [lifter]),
      "A range's bottom can't be above its top",
      /users_rep_range_check/,
    );
    await expectThrows(
      admin.query('update public.users set rep_range_min = 0 where id = $1', [lifter]),
      'A range starts at 1 rep or more',
      /users_rep_range_check/,
    );
    await expectThrows(
      admin.query("update public.users set training_comfort = 'expert' where id = $1", [lifter]),
      'The comfort answer is one of the four',
      /users_training_comfort_check/,
    );
  }

  console.log('\nRunning nutrition shortcut tests...\n');
  {
    const [cook, other] = [randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [
      cook,
      `cook-${cook}@test.local`,
      other,
      `other-${other}@test.local`,
    ]);
    const food = async (owner, name, extra = {}) =>
      (
        await admin.query(
          'insert into public.foods (created_by, name, calories, protein_g, carbs_g, fat_g, recipe_servings) values ($1, $2, 100, 10, 10, 2, $3) returning id',
          [owner, name, extra.recipeServings ?? null],
        )
      ).rows[0].id;
    const oats = await food(cook, 'Oats');
    const catalogMilk = await food(null, 'Milk');
    const othersFood = await food(other, 'Their Shake');

    // The amount as typed.
    await admin.query(
      "insert into public.food_logs (user_id, food_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g, entered_amount, entered_unit, serving_label) values ($1, $2, 'Oats', 1, 'serving', 0.67, 67, 7, 7, 1, 2, 'pieces', '3 cookies (34 g)')",
      [cook, oats],
    );
    record('A log keeps the amount and unit as typed', true);
    await expectThrows(
      admin.query(
        "insert into public.food_logs (user_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g, entered_amount) values ($1, 'Oats', 1, 'serving', 1, 100, 10, 10, 2, 2)",
        [cook],
      ),
      'An amount needs its unit',
      /food_logs_entered_together/,
    );
    await expectThrows(
      admin.query(
        "insert into public.food_logs (user_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g, entered_amount, entered_unit) values ($1, 'Oats', 1, 'serving', 1, 100, 10, 10, 2, 2, 'cups')",
        [cook],
      ),
      'A unit is one the app logs in',
      /check constraint/,
    );

    // Saved meals.
    const meal = await asUserCommitted(cook, async (c) => {
      const id = (
        await c.query(
          "insert into public.saved_meals (user_id, name) values ($1, 'Breakfast') returning id",
          [cook],
        )
      ).rows[0].id;
      await c.query(
        'insert into public.saved_meal_items (saved_meal_id, user_id, food_id, quantity) values ($1, $2, $3, 1), ($1, $2, $4, 2)',
        [id, cook, oats, catalogMilk],
      );
      return id;
    });
    record(
      'A saved meal holds your own foods and catalog foods, each item owned by the meal owner',
      (
        await admin.query(
          'select count(*)::int as n from public.saved_meal_items where saved_meal_id = $1 and user_id = $2',
          [meal, cook],
        )
      ).rows[0].n === 2,
    );
    const theirView = await asUser(other, (c) =>
      c.query(
        'select (select count(*) from public.saved_meals)::int as meals, (select count(*) from public.saved_meal_items)::int as items',
      ),
    );
    record(
      "Nobody else sees your saved meals or what's in them",
      theirView.rows[0].meals === 0 && theirView.rows[0].items === 0,
    );
    await expectThrows(
      asUser(other, (c) =>
        c.query(
          'insert into public.saved_meal_items (saved_meal_id, user_id, food_id, quantity) values ($1, $2, $3, 1)',
          [meal, other, catalogMilk],
        ),
      ),
      "Nobody can add to someone else's saved meal",
      /row-level security|policy/,
    );
    await expectThrows(
      asUser(cook, (c) =>
        c.query(
          'insert into public.saved_meal_items (saved_meal_id, user_id, food_id, quantity) values ($1, $2, $3, 1)',
          [meal, cook, othersFood],
        ),
      ),
      "A saved meal can't use someone else's food",
      /food not available/,
    );

    // Recipes.
    const shake = await food(cook, 'Protein Shake', { recipeServings: 2 });
    await asUserCommitted(cook, (c) =>
      c.query(
        'insert into public.recipe_ingredients (recipe_id, user_id, food_id, quantity) values ($1, $2, $3, 1), ($1, $2, $4, 2)',
        [shake, cook, oats, catalogMilk],
      ),
    );
    record(
      'A recipe is your own food with its ingredients',
      (
        await admin.query(
          'select count(*)::int as n from public.recipe_ingredients where recipe_id = $1 and user_id = $2',
          [shake, cook],
        )
      ).rows[0].n === 2,
    );
    await expectThrows(
      asUser(cook, (c) =>
        c.query(
          'insert into public.recipe_ingredients (recipe_id, user_id, food_id, quantity) values ($1, $2, $1, 1)',
          [shake, cook],
        ),
      ),
      "A recipe can't contain itself",
      /check constraint/,
    );
    await expectThrows(
      asUser(cook, (c) =>
        c.query(
          'insert into public.recipe_ingredients (recipe_id, user_id, food_id, quantity) values ($1, $2, $3, 1)',
          [oats, cook, catalogMilk],
        ),
      ),
      'Ingredients only go on a recipe, not on any food',
      /recipe not found/,
    );
    await expectThrows(
      asUser(cook, (c) =>
        c.query(
          'insert into public.recipe_ingredients (recipe_id, user_id, food_id, quantity) values ($1, $2, $3, 1)',
          [shake, cook, othersFood],
        ),
      ),
      "A recipe can't use someone else's food",
      /food not available/,
    );
    const ingredientsSeen = await asUser(other, (c) =>
      c.query('select count(*)::int as n from public.recipe_ingredients'),
    );
    record("Nobody else sees what's in your recipes", ingredientsSeen.rows[0].n === 0);

    // Deleting the account takes them too.
    const ids = (await admin.query('select public.delete_account($1) as ids', [cook])).rows[0].ids;
    await admin.query('delete from auth.users where id = any($1::uuid[])', [ids]);
    record(
      'Deleting an account removes its saved meals and recipes',
      (
        await admin.query(
          'select ((select count(*) from public.saved_meals where user_id = $1) + (select count(*) from public.saved_meal_items where user_id = $1) + (select count(*) from public.recipe_ingredients where user_id = $1))::int as n',
          [cook],
        )
      ).rows[0].n === 0,
    );
  }

  console.log('\nRunning training improvement tests...\n');
  {
    const [lifter, stranger] = [randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [
      lifter,
      `lifter-${lifter}@test.local`,
      stranger,
      `stranger-${stranger}@test.local`,
    ]);
    const builtIn = (
      await admin.query("select id from public.exercises where name = 'Barbell Back Squat'")
    ).rows[0].id;
    const strangersExercise = (
      await admin.query(
        "insert into public.exercises (created_by, name, muscle_group) values ($1, 'Their Curl', 'biceps') returning id",
        [stranger],
      )
    ).rows[0].id;

    // A removed set gives up its slot.
    const workout = (
      await admin.query(
        "insert into public.workouts (user_id, name, completed_at) values ($1, 'Legs', now()) returning id",
        [lifter],
      )
    ).rows[0].id;
    const we = (
      await admin.query(
        'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
        [workout, builtIn],
      )
    ).rows[0].id;
    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 100, 5, now()), ($1, 2, 100, 5, now())',
      [we],
    );
    await admin.query(
      'update public.sets set deleted_at = now() where workout_exercise_id = $1 and set_index = 2',
      [we],
    );
    await admin.query(
      'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 2, 105, 5, now())',
      [we],
    );
    record('A set can be added again in the slot a removed set left', true);
    await expectThrows(
      admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 2, 110, 5, now())',
        [we],
      ),
      'Two live sets still cannot share a slot',
      /duplicate key|unique/i,
    );
    const pr = await admin.query(
      'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 5',
      [lifter, builtIn],
    );
    record(
      "A removed set's weight never stays a PR",
      Number(pr.rows[0]?.best_weight_kg) === 105,
      `best: ${pr.rows[0]?.best_weight_kg}`,
    );

    // A rep range may be one number.
    await admin.query(
      'update public.users set rep_range_min = 5, rep_range_max = 5 where id = $1',
      [lifter],
    );
    record('A rep range can be a single number', true);
    await expectThrows(
      admin.query('update public.users set rep_range_min = 6, rep_range_max = 5 where id = $1', [
        lifter,
      ]),
      "A rep range's bottom can't be above its top",
      /users_rep_range_check/,
    );

    // Per-exercise progression settings.
    await asUserCommitted(lifter, (c) =>
      c.query(
        'insert into public.exercise_progression_settings (user_id, exercise_id, rep_range_min, rep_range_max, weight_increment_kg) values ($1, $2, 3, 5, 2.5)',
        [lifter, builtIn],
      ),
    );
    record('Someone can set their own range and increment for an exercise', true);
    await expectThrows(
      asUser(lifter, (c) =>
        c.query(
          'insert into public.exercise_progression_settings (user_id, exercise_id, rep_range_min, rep_range_max) values ($1, $2, 8, 12)',
          [lifter, strangersExercise],
        ),
      ),
      "Settings can't be kept for someone else's custom exercise",
      /exercise not available/,
    );
    await expectThrows(
      admin.query(
        'insert into public.exercise_progression_settings (user_id, exercise_id, rep_range_min) values ($1, $2, 8)',
        [stranger, builtIn],
      ),
      'A range needs both ends',
      /check constraint/,
    );
    const settingsSeen = await asUser(stranger, (c) =>
      c.query('select count(*)::int as n from public.exercise_progression_settings'),
    );
    record("Nobody else sees someone's exercise settings", settingsSeen.rows[0].n === 0);

    // A photo of your own machine for a built-in (20261203100000_builtin_exercise_photos.sql).
    await asUserCommitted(lifter, (c) =>
      c.query(
        "insert into public.exercise_user_photos (user_id, exercise_id, photo_url) values ($1, $2, 'https://example.com/mine.jpg')",
        [lifter, builtIn],
      ),
    );
    record('Someone can add a photo of their own machine to a built-in', true);
    await expectThrows(
      asUser(lifter, (c) =>
        c.query(
          "insert into public.exercise_user_photos (user_id, exercise_id, photo_url) values ($1, $2, 'https://example.com/x.jpg')",
          [lifter, strangersExercise],
        ),
      ),
      'Only a built-in takes a photo of your own',
      /only a built-in exercise/,
    );
    await expectThrows(
      asUser(stranger, (c) =>
        c.query(
          "insert into public.exercise_user_photos (user_id, exercise_id, photo_url) values ($1, $2, 'https://example.com/x.jpg')",
          [lifter, builtIn],
        ),
      ),
      'Nobody can add a photo as someone else',
      /row-level security/,
    );
    const photosSeen = await asUser(stranger, (c) =>
      c.query('select count(*)::int as n from public.exercise_user_photos'),
    );
    record("Nobody else sees someone's own machine photos", photosSeen.rows[0].n === 0);

    // Cardio in a workout (20261208100000_workout_cardio.sql): its own rows, always the workout
    // owner's, read by nobody else straight from the database.
    {
      const cardioWorkout = (
        await admin.query(
          "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Cardio Day', now() - interval '1 hour', now()) returning id",
          [lifter],
        )
      ).rows[0].id;
      const treadmill = await asUserCommitted(lifter, (c) =>
        c.query(
          `insert into public.workout_cardio (workout_id, user_id, activity, duration_seconds, distance_m, incline_percent, speed_kmh)
           values ($1, $2, 'treadmill', 1200, 2414, 3.5, 8) returning id, user_id`,
          [cardioWorkout, stranger],
        ),
      );
      record(
        "A cardio activity is always its workout's owner's, whatever user_id is sent",
        treadmill.rows[0].user_id === lifter,
      );
      await expectThrows(
        asUser(stranger, (c) =>
          c.query(
            "insert into public.workout_cardio (workout_id, activity, duration_seconds) values ($1, 'walking', 600)",
            [cardioWorkout],
          ),
        ),
        "Nobody can add cardio to someone else's workout",
        /row-level security/,
      );
      const strangerSees = await asUser(stranger, (c) =>
        c.query('select count(*)::int as n from public.workout_cardio where workout_id = $1', [
          cardioWorkout,
        ]),
      );
      record("Nobody else reads someone's cardio from the database", strangerSees.rows[0].n === 0);
      await expectThrows(
        asUser(lifter, (c) =>
          c.query(
            "insert into public.workout_cardio (workout_id, activity, duration_seconds) values ($1, 'walking', 0)",
            [cardioWorkout],
          ),
        ),
        'A cardio activity takes some time',
        /check constraint/,
      );
      const otherWorkout = (
        await admin.query(
          "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Other', now() - interval '3 hours', now() - interval '2 hours') returning id",
          [lifter],
        )
      ).rows[0].id;
      await expectThrows(
        asUser(lifter, (c) =>
          c.query('update public.workout_cardio set workout_id = $2 where id = $1', [
            treadmill.rows[0].id,
            otherWorkout,
          ]),
        ),
        'A cardio activity stays with its workout',
        /stays with its workout/,
      );
      const valid = await admin.query(
        "select workout_id from public.achievement_valid_workouts($1, 'UTC') where workout_id = $2",
        [lifter, cardioWorkout],
      );
      record(
        'A finished workout of cardio alone is a workout toward achievements',
        valid.rowCount === 1,
      );
      const empty = await admin.query(
        "select workout_id from public.achievement_valid_workouts($1, 'UTC') where workout_id = $2",
        [lifter, otherWorkout],
      );
      record('A finished workout with nothing in it still is not', empty.rowCount === 0);
      const removed = await asUserCommitted(lifter, (c) =>
        c.query('delete from public.workout_cardio where id = $1', [treadmill.rows[0].id]),
      );
      record('Its owner can remove a cardio activity', removed.rowCount === 1);

      // Each activity's own figures (20261211100000_cardio_metrics.sql): a machine's speed, a
      // climb's steps, a row's stroke rate, a swim's laps and pool, a note -- and calories typed
      // by an older app version, kept as they were.
      const metrics = await asUserCommitted(lifter, (c) =>
        c.query(
          `insert into public.workout_cardio
             (workout_id, activity, duration_seconds, distance_m, speed_setting, steps, stroke_rate,
              pool_length_m, laps, notes, calories)
           values
             ($1, 'treadmill', 1800, 4800, 6.5, null, null, null, null, null, null),
             ($1, 'stairmaster', 1200, null, null, 1500, null, null, null, null, null),
             ($1, 'rowing', 480, 2000, null, null, 28, null, null, null, null),
             ($1, 'swimming', 1800, 1000, null, null, null, 25, 40, null, null),
             ($1, 'other', 600, null, null, null, null, null, null, 'Double unders', null),
             ($1, 'walking', 1800, 3000, null, null, null, null, null, null, 210)
           returning id, activity, speed_setting, steps, stroke_rate, pool_length_m, laps, notes, calories`,
          [cardioWorkout],
        ),
      );
      const byActivity = Object.fromEntries(metrics.rows.map((row) => [row.activity, row]));
      record(
        "Each activity keeps its own figures -- a machine's speed, steps, stroke rate, laps and pool, a note",
        Number(byActivity.treadmill.speed_setting) === 6.5 &&
          byActivity.stairmaster.steps === 1500 &&
          byActivity.rowing.stroke_rate === 28 &&
          Number(byActivity.swimming.pool_length_m) === 25 &&
          byActivity.swimming.laps === 40 &&
          byActivity.other.notes === 'Double unders',
      );
      // Changing it as the app does now -- never sending calories -- leaves an older one's alone.
      await asUserCommitted(lifter, (c) =>
        c.query('update public.workout_cardio set duration_seconds = 2100 where id = $1', [
          byActivity.walking.id,
        ]),
      );
      const kept = await admin.query(
        'select calories, duration_seconds from public.workout_cardio where id = $1',
        [byActivity.walking.id],
      );
      record(
        "Calories an older app version typed stay with the activity when it's changed",
        kept.rows[0].calories === 210 && kept.rows[0].duration_seconds === 2100,
      );
      for (const [column, value, what] of [
        ['stroke_rate', 250, 'A stroke rate is strokes a minute, up to 100'],
        ['speed_setting', 0, "A machine's speed is more than nothing"],
        ['pool_length_m', 200, 'A pool is 5 to 100 metres long'],
        ['laps', 0, 'Laps are at least one'],
        ['steps', 0, 'Steps are at least one'],
        ['notes', '   ', 'A note is something, not blank space'],
      ]) {
        await expectThrows(
          asUser(lifter, (c) =>
            c.query(
              `insert into public.workout_cardio (workout_id, activity, duration_seconds, ${column}) values ($1, 'other', 600, $2)`,
              [cardioWorkout, value],
            ),
          ),
          what,
          /check constraint/,
        );
      }
      // Finish works out which side of the lifting each activity was on, as its owner.
      const settled = await asUserCommitted(lifter, async (c) => {
        await c.query('update public.workouts set strength_ended_at = now() where id = $1', [
          cardioWorkout,
        ]);
        return c.query(
          'update public.workout_cardio set after_strength = true where id = $1 returning after_strength',
          [byActivity.rowing.id],
        );
      });
      record(
        'Its owner marks which cardio came after the lifting, at Finish',
        settled.rows[0]?.after_strength === true,
      );
      await expectThrows(
        asUser(stranger, (c) =>
          c
            .query(
              'update public.workout_cardio set after_strength = false where id = $1 returning id',
              [byActivity.rowing.id],
            )
            .then((result) => {
              if (result.rowCount === 0) throw new Error('row-level security: nothing updated');
              return result;
            }),
        ),
        "Nobody else can change someone's cardio",
        /row-level security/,
      );
      await admin.query('delete from public.workouts where id = any($1)', [
        [cardioWorkout, otherWorkout],
      ]);
    }

    // The profile montage (20261205100000_profile_montage.sql): four at most, in the owner's order.
    {
      const montageRow = (who, name, kind = 'photo') =>
        asUserCommitted(who, (c) =>
          c.query(
            `insert into public.profile_montage_items (user_id, kind, storage_path, width, height, duration_seconds)
             values ($1, $2, $3, 1080, 1350, $4) returning id, position`,
            [who, kind, `${who}/${name}`, kind === 'video' ? 12.5 : null],
          ),
        );
      const positions = () =>
        asUser(lifter, (c) =>
          c.query(
            'select id, position from public.profile_montage_items where user_id = $1 order by position',
            [lifter],
          ),
        );
      const added = [];
      for (const [name, kind] of [
        ['a.jpg', 'photo'],
        ['b.mp4', 'video'],
        ['c.jpg', 'photo'],
        ['d.mov', 'video'],
      ]) {
        added.push((await montageRow(lifter, name, kind)).rows[0]);
      }
      record(
        'Each photo or video added to a montage goes at the end',
        added.map((row) => row.position).join() === '0,1,2,3',
      );
      await expectThrows(
        montageRow(lifter, 'e.jpg'),
        'A montage holds four at most',
        /four photos or videos at most/,
      );
      await expectThrows(
        asUser(stranger, (c) =>
          c.query(
            "insert into public.profile_montage_items (user_id, kind, storage_path) values ($1, 'photo', $2)",
            [stranger, `${lifter}/theirs.jpg`],
          ),
        ),
        "A montage can't point at a file in someone else's folder",
        /check constraint/,
      );
      await expectThrows(
        asUser(stranger, (c) =>
          c.query(
            "insert into public.profile_montage_items (user_id, kind, storage_path) values ($1, 'photo', $2)",
            [lifter, `${lifter}/sneaky.jpg`],
          ),
        ),
        'Nobody can add to someone else’s montage',
        RLS_ERROR,
      );
      const montageSeen = await asUser(stranger, (c) =>
        c.query('select count(*)::int as n from public.profile_montage_items'),
      );
      record(
        "Nobody else reads someone's montage straight from the database",
        montageSeen.rows[0].n === 0,
      );
      await expectThrows(
        asUser(lifter, (c) =>
          c.query(`update public.profile_montage_items set storage_path = $2 where user_id = $1`, [
            lifter,
            `${lifter}/swapped.jpg`,
          ]),
        ),
        'Only the order of a montage changes once added',
        /permission denied/,
      );

      // Framing a photo (20261206100000_profile_montage_framing.sql): its owner's, all three at once.
      const frame = (who, id, x, y, zoom) =>
        asUser(who, (c) =>
          c.query(
            'update public.profile_montage_items set frame_x = $2, frame_y = $3, frame_zoom = $4 where id = $1',
            [id, x, y, zoom],
          ),
        );
      record(
        'Someone can frame a photo of their own montage',
        (await frame(lifter, added[0].id, 0.3, 0.65, 1.5)).rowCount === 1,
      );
      await expectThrows(
        asUser(lifter, (c) =>
          c.query('update public.profile_montage_items set frame_x = 0.5 where id = $1', [
            added[2].id,
          ]),
        ),
        "A photo's framing is all of it or none",
        /check constraint/,
      );
      await expectThrows(
        frame(lifter, added[0].id, 0.5, 0.5, 6),
        'A photo is zoomed in four times at most',
        /check constraint/,
      );
      await expectThrows(
        frame(lifter, added[1].id, 0.5, 0.5, 1),
        "A montage's video isn't framed",
        /check constraint/,
      );
      record(
        "Nobody can frame someone else's montage",
        (await frame(stranger, added[0].id, 0.1, 0.1, 2)).rowCount === 0,
      );

      const reversed = [...added].reverse().map((row) => row.id);
      await asUserCommitted(lifter, (c) =>
        c.query('select public.reorder_profile_montage($1::uuid[])', [reversed]),
      );
      record(
        'A montage is put in a new order in one go',
        (await positions()).rows.map((row) => row.id).join() === reversed.join(),
      );
      await expectThrows(
        asUser(lifter, (c) =>
          c.query('select public.reorder_profile_montage($1::uuid[])', [reversed.slice(1)]),
        ),
        'A new order lists every one of them',
        /each of your montage/,
      );
      await expectThrows(
        asUser(lifter, (c) =>
          c.query('select public.reorder_profile_montage($1::uuid[])', [
            [reversed[0], reversed[0], reversed[1], reversed[2]],
          ]),
        ),
        'A new order lists each one once',
        /each of your montage/,
      );
      await expectThrows(
        asUser(stranger, (c) =>
          c.query('select public.reorder_profile_montage($1::uuid[])', [reversed]),
        ),
        "Nobody can reorder someone else's montage",
        /each of your montage/,
      );

      // Removing the second closes the gap, the rest in the same order.
      await asUserCommitted(lifter, (c) =>
        c.query('delete from public.profile_montage_items where id = $1', [reversed[1]]),
      );
      const left = (await positions()).rows;
      record(
        'Removing one from a montage closes the gap',
        left.map((row) => row.position).join() === '0,1,2' &&
          left.map((row) => row.id).join() === [reversed[0], reversed[2], reversed[3]].join(),
      );

      // The files: each person's own folder of a private bucket.
      await asUserCommitted(lifter, (c) =>
        c.query(
          "insert into storage.objects (bucket_id, name, owner) values ('profile-montage', $1, $2)",
          [`${lifter}/a.jpg`, lifter],
        ),
      );
      record('Someone can upload to their own montage folder', true);
      await expectThrows(
        asUser(stranger, (c) =>
          c.query(
            "insert into storage.objects (bucket_id, name, owner) values ('profile-montage', $1, $2)",
            [`${lifter}/planted.jpg`, stranger],
          ),
        ),
        "Nobody can upload into someone else's montage folder",
        RLS_ERROR,
      );
      const filesSeen = await asUser(stranger, (c) =>
        c.query(
          "select count(*)::int as n from storage.objects where bucket_id = 'profile-montage'",
        ),
      );
      record("Nobody else can read someone's montage files", filesSeen.rows[0].n === 0);
      const bucket = (
        await admin.query(
          "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'profile-montage'",
        )
      ).rows[0];
      record(
        'The montage bucket is private, 50 MB a file, photos and videos only',
        bucket.public === false &&
          Number(bucket.file_size_limit) === 52428800 &&
          bucket.allowed_mime_types.join() === 'image/jpeg,video/mp4,video/quicktime',
      );
    }

    // The one-off move of custom exercises onto their built-ins
    // (20261204100000_custom_exercises_to_builtins.sql): staged here with one of production's
    // ids, then the migration run again.
    {
      const mergedId = 'e53eded9-13e0-4887-ba3d-4f7248966c06'; // "Standing Calf Raises (BCC)"
      const keptId = randomUUID(); // a custom exercise not on the list
      await admin.query(
        "insert into public.exercises (id, created_by, name, muscle_group, photo_url) values ($1, $2, 'Standing Calf Raises (BCC)', 'calves', 'https://example.test/bcc-calf.jpg'), ($3, $2, 'Calf Raise (Single Stack)', 'calves', null)",
        [mergedId, lifter, keptId],
      );
      const calfWorkout = (
        await admin.query(
          "insert into public.workouts (user_id, name, completed_at) values ($1, 'Calves', now()) returning id",
          [lifter],
        )
      ).rows[0].id;
      const calfWe = (
        await admin.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [calfWorkout, mergedId],
        )
      ).rows[0].id;
      await admin.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 120, 12, now())',
        [calfWe],
      );
      const calfSplit = (
        await admin.query(
          "insert into public.workout_splits (user_id, name) values ($1, 'Legs') returning id",
          [lifter],
        )
      ).rows[0].id;
      const calfDay = (
        await admin.query(
          "insert into public.workout_split_days (workout_split_id, user_id, name, order_index) values ($1, $2, 'Calves', 1) returning id",
          [calfSplit, lifter],
        )
      ).rows[0].id;
      await admin.query(
        'insert into public.workout_split_day_exercises (workout_split_day_id, exercise_id, position, target_sets) values ($1, $2, 0, 3)',
        [calfDay, mergedId],
      );
      await admin.query(
        readFileSync(
          join(migrationsDir, '20261204100000_custom_exercises_to_builtins.sql'),
          'utf8',
        ),
      );
      const calfBuiltIn = (
        await admin.query("select id from public.exercises where slug = 'mc-standing-calf-raise'")
      ).rows[0].id;
      const moved = await admin.query(
        'select exercise_id from public.workout_exercises where id = $1',
        [calfWe],
      );
      record(
        'A custom exercise with a built-in twin hands its history to the built-in',
        moved.rows[0]?.exercise_id === calfBuiltIn,
      );
      const calfPr = await admin.query(
        'select best_weight_kg from public.rep_prs where user_id = $1 and exercise_id = $2 and reps = 12',
        [lifter, calfBuiltIn],
      );
      record(
        "Its records are the built-in's, worked out again from the moved sets",
        calfPr.rows[0]?.best_weight_kg === '120.00',
        JSON.stringify(calfPr.rows),
      );
      const planned = await admin.query(
        'select exercise_id from public.workout_split_day_exercises where workout_split_day_id = $1',
        [calfDay],
      );
      record(
        'Its split-day plan points at the built-in',
        planned.rows[0]?.exercise_id === calfBuiltIn,
      );
      const photo = await admin.query(
        'select photo_url from public.exercise_user_photos where user_id = $1 and exercise_id = $2',
        [lifter, calfBuiltIn],
      );
      record(
        "Its photo becomes its owner's photo of their machine for the built-in",
        photo.rows[0]?.photo_url === 'https://example.test/bcc-calf.jpg',
      );
      const left = await admin.query('select id from public.exercises where id = any($1::uuid[])', [
        [mergedId, keptId],
      ]);
      record(
        'The custom exercise is deleted; one not on the list stays as it is',
        left.rows.length === 1 && left.rows[0].id === keptId,
        JSON.stringify(left.rows),
      );
    }

    // A split day's plan.
    const day = await asUserCommitted(lifter, async (c) => {
      const split = (
        await c.query(
          "insert into public.workout_splits (user_id, name) values ($1, 'Upper/Lower') returning id",
          [lifter],
        )
      ).rows[0].id;
      return (
        await c.query(
          "insert into public.workout_split_days (workout_split_id, user_id, name, order_index) values ($1, $2, 'Legs', 1) returning id",
          [split, lifter],
        )
      ).rows[0].id;
    });
    const planned = await asUserCommitted(lifter, (c) =>
      c.query(
        'insert into public.workout_split_day_exercises (workout_split_day_id, user_id, exercise_id, position, target_sets) values ($1, $2, $3, 0, 4) returning user_id',
        [day, stranger, builtIn],
      ),
    );
    record(
      "A planned exercise always belongs to the day's owner",
      planned.rows[0].user_id === lifter,
    );
    await expectThrows(
      asUser(lifter, (c) =>
        c.query(
          'insert into public.workout_split_day_exercises (workout_split_day_id, user_id, exercise_id) values ($1, $2, $3)',
          [day, lifter, strangersExercise],
        ),
      ),
      "A day can't plan someone else's custom exercise",
      /exercise not available/,
    );
    await expectThrows(
      admin.query(
        'insert into public.workout_split_day_exercises (workout_split_day_id, user_id, exercise_id, target_sets) values ($1, $2, $3, 0)',
        [day, lifter, builtIn],
      ),
      'A planned exercise has at least one set',
      /check constraint/,
    );
    const planSeen = await asUser(stranger, (c) =>
      c.query('select count(*)::int as n from public.workout_split_day_exercises'),
    );
    record("Nobody else sees someone's split plan", planSeen.rows[0].n === 0);

    // Phases were removed (20261024100000_drop_training_phases.sql).
    record(
      'Phases are gone from the database',
      (await admin.query("select to_regclass('public.training_phases') is null as gone")).rows[0]
        .gone === true,
    );

    const ids = (await admin.query('select public.delete_account($1) as ids', [lifter])).rows[0]
      .ids;
    await admin.query('delete from auth.users where id = any($1::uuid[])', [ids]);
    record(
      'Deleting an account removes its plans and exercise settings',
      (
        await admin.query(
          'select ((select count(*) from public.workout_split_day_exercises where user_id = $1) + (select count(*) from public.exercise_progression_settings where user_id = $1))::int as n',
          [lifter],
        )
      ).rows[0].n === 0,
    );
  }

  console.log('\nRunning feedback board tests...\n');
  {
    const [sender, other] = [randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4)', [
      sender,
      `sender-${sender}@test.local`,
      other,
      `other-${other}@test.local`,
    ]);
    // Written as the API writes them: with the service role's own access.
    const send = async (userId, extra = {}) =>
      (
        await admin.query(
          `insert into public.feedback_submissions (user_id, category, title, description, screenshot_path)
           values ($1, $2, $3, $4, $5) returning id`,
          [
            userId,
            extra.category ?? 'bug',
            extra.title ?? 'Swipe skips a day',
            extra.description ?? 'Swiping left on Nutrition went two days ahead.',
            extra.screenshotPath ?? null,
          ],
        )
      ).rows[0].id;
    const mine = await send(sender, { screenshotPath: `${sender}/shot.png` });
    const theirs = await send(other, { category: 'feature', title: 'Dark mode widget' });

    record(
      'The feedback-screenshots bucket is private, 5 MB, JPEG or PNG',
      await admin
        .query(
          "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'feedback-screenshots'",
        )
        .then(
          ({ rows: [b] }) =>
            b &&
            b.public === false &&
            Number(b.file_size_limit) === 5242880 &&
            b.allowed_mime_types.join() === 'image/jpeg,image/png',
        ),
    );

    await asUser(sender, async (c) => {
      const res = await c.query('select id from public.feedback_submissions');
      record(
        "A person reads their own feedback, and nobody else's",
        res.rowCount === 1 && res.rows[0].id === mine,
        `rows=${JSON.stringify(res.rows)}`,
      );
    });
    await asUser(other, async (c) => {
      const res = await c.query('select id from public.feedback_submissions where id = $1', [mine]);
      expectRowCount(res, 0, "Someone else's feedback can't be read, even by its id");
    });

    await expectThrows(
      asUser(sender, (c) =>
        c.query(
          "insert into public.feedback_submissions (user_id, category, title, description) values ($1, 'bug', 'x', 'y')",
          [sender],
        ),
      ),
      'Feedback is never written from the app directly -- only through the API',
      /permission denied/,
    );
    await expectThrows(
      asUser(sender, (c) =>
        c.query("update public.feedback_submissions set status = 'completed' where id = $1", [
          mine,
        ]),
      ),
      "A person can't set their own feedback's status",
      /permission denied/,
    );
    await expectThrows(
      asUser(sender, (c) =>
        c.query('delete from public.feedback_submissions where id = $1', [mine]),
      ),
      "A person can't delete or withdraw their feedback once it's sent",
      /permission denied/,
    );
    await expectThrows(
      admin.query("update public.feedback_submissions set status = 'done' where id = $1", [mine]),
      'A status is one of the six',
      /check constraint/,
    );
    await expectThrows(
      send(sender, { screenshotPath: `${other}/shot.png` }),
      "A screenshot is always in the sender's own folder",
      /check constraint/,
    );
    await expectThrows(send(sender, { title: '   ' }), 'A title is needed', /check constraint/);

    await admin.query("update public.feedback_submissions set status = 'reviewing' where id = $1", [
      mine,
    ]);
    await admin.query("update public.feedback_submissions set status = 'reviewing' where id = $1", [
      mine,
    ]);
    await admin.query("update public.feedback_submissions set status = 'planned' where id = $1", [
      mine,
    ]);
    await asUser(sender, async (c) => {
      const res = await c.query(
        'select status from public.feedback_status_events where submission_id = $1 order by created_at, id',
        [mine],
      );
      const statuses = res.rows.map((r) => r.status);
      record(
        'Every status is kept as it happens -- sent, then each change, never a repeat',
        statuses.length === 3 &&
          statuses[0] === 'new' &&
          statuses.includes('reviewing') &&
          statuses.includes('planned'),
        JSON.stringify(statuses),
      );
      const changed = await c.query(
        'select status, status_changed_at > created_at as moved from public.feedback_submissions where id = $1',
        [mine],
      );
      record(
        'The status shows when it last changed',
        changed.rows[0].status === 'planned' && changed.rows[0].moved === true,
      );
    });
    await asUser(other, async (c) => {
      const res = await c.query(
        'select id from public.feedback_status_events where submission_id = $1',
        [mine],
      );
      expectRowCount(res, 0, "Someone else's status history can't be read");
    });
    await expectThrows(
      asUser(sender, (c) =>
        c.query(
          "insert into public.feedback_status_events (submission_id, status) values ($1, 'completed')",
          [mine],
        ),
      ),
      "A person can't add to their feedback's history",
      /permission denied/,
    );

    const adminId = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      adminId,
      `admin-${adminId}@test.local`,
    ]);
    await admin.query(
      'insert into public.feedback_notes (submission_id, author_id, body) values ($1, $2, $3)',
      [mine, adminId, 'Repro on iOS 18; likely the swipe threshold.'],
    );
    await expectThrows(
      asUser(sender, (c) => c.query('select body from public.feedback_notes')),
      'Internal notes are never readable from the app, not even on your own feedback',
      /permission denied/,
    );
    await expectThrows(
      asUser(adminId, (c) =>
        c.query('insert into public.feedback_notes (submission_id, body) values ($1, $2)', [
          mine,
          'x',
        ]),
      ),
      'Notes are only written through the API, by an admin',
      /permission denied/,
    );

    await admin.query(
      `insert into public.admin_actions (admin_id, action, target_table, target_id, details)
       values ($1, 'feedback.status_changed', 'feedback_submissions', $2, '{"from":"reviewing","to":"planned"}')`,
      [adminId, mine],
    );
    await expectThrows(
      asUser(adminId, (c) => c.query('select id from public.admin_actions')),
      'The admin log is never readable from the app',
      /permission denied/,
    );
    await expectThrows(
      admin.query("update public.admin_actions set action = 'nothing' where target_id = $1", [
        mine,
      ]),
      'The admin log is append-only, even for the service role',
      /append-only/,
    );
    await expectThrows(
      admin.query('delete from public.admin_actions where target_id = $1', [mine]),
      'Nothing is ever deleted from the admin log',
      /append-only/,
    );

    // Screenshots
    const senderShot = `${sender}/shot.png`;
    await asUser(sender, async (c) => {
      const res = await c.query(
        "insert into storage.objects (bucket_id, name, owner) values ('feedback-screenshots', $1, $2)",
        [`${sender}/new.png`, sender],
      );
      record('A person can upload a screenshot into their own folder', res.rowCount === 1);
    });
    await expectThrows(
      asUser(other, (c) =>
        c.query(
          "insert into storage.objects (bucket_id, name, owner) values ('feedback-screenshots', $1, $2)",
          [`${sender}/planted.png`, other],
        ),
      ),
      "Nobody can upload into someone else's screenshot folder",
      RLS_ERROR,
    );
    await admin.query(
      "insert into storage.objects (bucket_id, name, owner) values ('feedback-screenshots', $1, $2), ('feedback-screenshots', $3, $2)",
      [senderShot, sender, `${sender}/unsent.png`],
    );
    await asUser(sender, async (c) => {
      const res = await c.query(
        "select name from storage.objects where bucket_id = 'feedback-screenshots' and name = $1",
        [senderShot],
      );
      expectRowCount(res, 1, 'A person can see their own screenshot');
    });
    await asUser(other, async (c) => {
      const res = await c.query(
        "select name from storage.objects where bucket_id = 'feedback-screenshots' and name = $1",
        [senderShot],
      );
      expectRowCount(res, 0, "Someone else's screenshot can't be seen");
    });
    await asUser(sender, async (c) => {
      const sent = await c.query(
        "delete from storage.objects where bucket_id = 'feedback-screenshots' and name = $1",
        [senderShot],
      );
      const unsent = await c.query(
        "delete from storage.objects where bucket_id = 'feedback-screenshots' and name = $1",
        [`${sender}/unsent.png`],
      );
      record(
        "A person can take back a screenshot that wasn't sent, never one their feedback points at",
        sent.rowCount === 0 && unsent.rowCount === 1,
        `sent=${sent.rowCount} unsent=${unsent.rowCount}`,
      );
      const moved = await c.query(
        "update storage.objects set name = $2 where bucket_id = 'feedback-screenshots' and name = $1",
        [senderShot, `${sender}/renamed.png`],
      );
      record("A sent screenshot can't be replaced", moved.rowCount === 0);
    });

    // Account deletion: their feedback, its history and the notes on it go with them.
    await admin.query('delete from auth.users where id = $1', [sender]);
    const left = async (sql) => Number((await admin.query(sql, [mine])).rows[0].n);
    record(
      "Deleting an account deletes the person's feedback, its history and the notes on it",
      (await left('select count(*) as n from public.feedback_submissions where id = $1')) === 0 &&
        (await left(
          'select count(*) as n from public.feedback_status_events where submission_id = $1',
        )) === 0 &&
        (await left('select count(*) as n from public.feedback_notes where submission_id = $1')) ===
          0,
    );
    record(
      'The admin log keeps its record of what was done',
      (await left('select count(*) as n from public.admin_actions where target_id = $1')) === 1,
    );
    record(
      "Someone else's feedback is untouched by it",
      Number(
        (
          await admin.query('select count(*) as n from public.feedback_submissions where id = $1', [
            theirs,
          ])
        ).rows[0].n,
      ) === 1,
    );
    await admin.query('delete from auth.users where id = $1', [adminId]);
  }

  // ---- social: likes, comments, a person's heaviest lifts, finding friends by email ----
  {
    const lifter = randomUUID();
    const fan = randomUUID();
    const coach = randomUUID();
    const hidden = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'Lifter.Social@Example.com'), ($2, 'fan-social@test.local'),
         ($3, 'coach-social@test.local'), ($4, 'hidden-social@test.local')`,
      [lifter, fan, coach, hidden],
    );
    const bench = (
      await admin.query(
        "select id from public.exercises where created_by is null and measurement_type = 'weight_reps' order by name limit 2",
      )
    ).rows.map((r) => r.id);

    // A workout with sets of [weight, reps] on one exercise; options for who logged it and
    // whether it's deleted.
    const workoutWith = async (exerciseId, sets, { loggedBy = null, deleted = false } = {}) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, logged_by, deleted_at)
           values ($1, 'Social Check', now(), now(), $2, $3) returning id`,
          [lifter, loggedBy, deleted ? new Date().toISOString() : null],
        )
      ).rows[0].id;
      const we = (
        await admin.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [w, exerciseId],
        )
      ).rows[0].id;
      let index = 0;
      for (const [weight, reps] of sets) {
        index += 1;
        await admin.query(
          'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, $2, $3, $4, now())',
          [we, index, weight, reps],
        );
      }
      return w;
    };

    const shared = await workoutWith(bench[0], [
      [90, 8],
      [100, 5],
    ]);
    // A single: a true 1RM, the only kind of PR.
    await workoutWith(bench[1], [
      [60, 10],
      [70, 1],
    ]);
    // A trainer's logging and a deleted workout are never shown to followers.
    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status) values ($1, $2, 'active')",
      [coach, lifter],
    );
    await workoutWith(
      bench[0],
      [
        [120, 5],
        [125, 1],
      ],
      { loggedBy: coach },
    );
    await workoutWith(bench[0], [[150, 1]], { deleted: true });

    // A profile's totals: what followers see leaves out a trainer's logging; the person's own
    // count it. A deleted workout never counts.
    const totals = async (own) =>
      (await admin.query('select * from public.person_profile_totals($1, $2)', [lifter, own]))
        .rows[0];
    const followersSee = await totals(false);
    const ownSee = await totals(true);
    record(
      "A profile's total volume is every finished set's weight x reps, from the workouts that count",
      Number(followersSee.total_volume_kg) === 90 * 8 + 100 * 5 + 60 * 10 + 70 &&
        Number(ownSee.total_volume_kg) === 90 * 8 + 100 * 5 + 60 * 10 + 70 + 120 * 5 + 125,
      JSON.stringify({ followersSee, ownSee }),
    );
    record(
      "A profile counts the PRs held -- true 1RMs alone, never the best at another rep count -- from the workouts that count, and its busiest month's workouts",
      followersSee.pr_count === 1 &&
        ownSee.pr_count === 2 &&
        followersSee.best_month_workouts === 2 &&
        ownSee.best_month_workouts === 3,
      JSON.stringify({ followersSee, ownSee }),
    );
    await expectThrows(
      asUser(fan, (c) =>
        c.query('select * from public.person_profile_totals($1, false)', [lifter]),
      ),
      "A person cannot read someone's profile totals directly",
      /permission denied/i,
    );
    await expectThrows(
      admin.query("update public.users set bio = '' where id = $1", [lifter]),
      'A bio is left out rather than empty',
      /violates check constraint/i,
    );
    await expectThrows(
      admin.query('update public.users set bio = $2 where id = $1', [lifter, 'x'.repeat(81)]),
      'A bio is 80 characters at most',
      /violates check constraint/i,
    );
    await admin.query('update public.users set bio = $2 where id = $1', [lifter, 'x'.repeat(80)]);
    record('A bio of 80 characters is kept', true);
    await expectThrows(
      admin.query("update public.users set last_name = '' where id = $1", [lifter]),
      'A last name is left out rather than empty',
      /violates check constraint/i,
    );
    await expectThrows(
      admin.query('update public.users set last_name = $2 where id = $1', [lifter, 'x'.repeat(51)]),
      'A last name is 50 characters at most',
      /violates check constraint/i,
    );
    await admin.query("update public.users set last_name = 'Bains' where id = $1", [lifter]);
    record('A last name is kept beside the first', true);

    // Likes and comments are the API's alone.
    await admin.query('insert into public.workout_likes (workout_id, user_id) values ($1, $2)', [
      shared,
      fan,
    ]);
    const comment = (
      await admin.query(
        "insert into public.workout_comments (workout_id, user_id, body) values ($1, $2, 'Strong!') returning id",
        [shared, fan],
      )
    ).rows[0].id;
    await expectThrows(
      asUser(lifter, (c) => c.query('select * from public.workout_likes')),
      'A person cannot read likes directly -- only through the API',
      /permission denied/i,
    );
    await expectThrows(
      asUser(fan, (c) =>
        c.query(
          "insert into public.workout_comments (workout_id, user_id, body) values ($1, $2, 'x')",
          [shared, fan],
        ),
      ),
      'A person cannot write a comment directly -- only through the API',
      /permission denied/i,
    );
    await expectThrows(
      admin.query(
        "insert into public.workout_comments (workout_id, user_id, body) values ($1, $2, '   ')",
        [shared, fan],
      ),
      'A comment must say something',
      /violates check constraint/i,
    );

    // A report can be about a comment.
    await admin.query(
      "insert into public.user_reports (reporter_id, reported_user_id, workout_id, comment_id, reason) values ($1, $2, $3, $4, 'harassment')",
      [lifter, fan, shared, comment],
    );
    record('A report can name the comment it is about', true);

    // Finding friends by email: hashed as compared, and only people who let themselves be found.
    await admin.query('update public.users set findable_by_email = false where id = $1', [hidden]);
    const hash = (email) =>
      createHash('sha256').update(email.trim().toLowerCase(), 'utf8').digest('hex');
    const found = (
      await admin.query('select user_id from public.find_users_by_email_hashes($1::text[])', [
        [
          hash('lifter.social@example.com'),
          hash('hidden-social@test.local'),
          hash('nobody@test.local'),
        ],
      ])
    ).rows.map((r) => r.user_id);
    record(
      'Contacts find a person by their email, whatever its case -- never someone who turned it off',
      found.length === 1 && found[0] === lifter,
      JSON.stringify(found),
    );
    await expectThrows(
      asUser(fan, (c) =>
        c.query('select * from public.find_users_by_email_hashes($1::text[])', [[hash('x@y.z')]]),
      ),
      'A person cannot match emails directly -- only through the API',
      /permission denied/i,
    );
    // And by phone number: the E.164 form, hashed on the finder's phone.
    await admin.query("update public.users set phone_e164 = '+16045551234' where id = $1", [
      lifter,
    ]);
    await admin.query(
      "update public.users set phone_e164 = '+16045559876', findable_by_phone = false where id = $1",
      [hidden],
    );
    const phoneHash = (e164) => createHash('sha256').update(e164, 'utf8').digest('hex');
    const byPhone = (
      await admin.query('select user_id from public.find_users_by_phone_hashes($1::text[])', [
        [phoneHash('+16045551234'), phoneHash('+16045559876'), phoneHash('+447700900123')],
      ])
    ).rows.map((r) => r.user_id);
    record(
      'Contacts find a person by their phone number -- never someone who turned it off',
      byPhone.length === 1 && byPhone[0] === lifter,
      JSON.stringify(byPhone),
    );
    await expectThrows(
      asUser(fan, (c) =>
        c.query('select * from public.find_users_by_phone_hashes($1::text[])', [
          [phoneHash('+16045551234')],
        ]),
      ),
      'A person cannot match phone numbers directly -- only through the API',
      /permission denied/i,
    );
    await expectThrows(
      admin.query("update public.users set phone_e164 = '604-555-1234' where id = $1", [fan]),
      'A phone number is kept only in E.164 form',
      /violates check constraint/i,
    );
    // Not unique: an unconfirmed number never stops its real owner from using it.
    await admin.query("update public.users set phone_e164 = '+16045551234' where id = $1", [fan]);
    record('Two accounts can give the same phone number', true);
    await admin.query('update public.users set phone_e164 = null where id = $1', [fan]);
    const defaults = (
      await admin.query(
        'select notify_follows, notify_likes, notify_comments, findable_by_email, findable_by_phone from public.users where id = $1',
        [fan],
      )
    ).rows[0];
    record(
      'Social notifications and being findable are on unless turned off',
      defaults.notify_follows &&
        defaults.notify_likes &&
        defaults.notify_comments &&
        defaults.findable_by_email &&
        defaults.findable_by_phone,
      JSON.stringify(defaults),
    );

    // An account's likes and comments go with it.
    await admin.query('select public.delete_account($1)', [fan]);
    await admin.query('delete from auth.users where id = $1', [fan]);
    const left = (
      await admin.query(
        `select (select count(*) from public.workout_likes where user_id = $1)::int +
                (select count(*) from public.workout_comments where user_id = $1)::int as n`,
        [fan],
      )
    ).rows[0].n;
    record("A deleted account's likes and comments go with it", left === 0, String(left));
    await admin.query('select public.delete_account($1)', [lifter]);
    await admin.query('delete from auth.users where id = $1', [lifter]);
    const onDeleted = (
      await admin.query(
        'select count(*)::int as n from public.workout_comments where workout_id = $1',
        [shared],
      )
    ).rows[0].n;
    record("Likes and comments on a deleted account's workouts go with them", onDeleted === 0);
  }

  // ---- ranked achievements' figures, and a person's records on every exercise ----
  {
    const athlete = randomUUID();
    const pal = randomUUID();
    const trainer = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'athlete-ranks@test.local'), ($2, 'pal-ranks@test.local'),
         ($3, 'trainer-ranks@test.local')`,
      [athlete, pal, trainer],
    );
    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status) values ($1, $2, 'active')",
      [trainer, athlete],
    );
    const exercise = async (name, type) =>
      (
        await admin.query(
          'insert into public.exercises (name, muscle_group, created_by, measurement_type) values ($1, $2, $3, $4) returning id',
          [name, 'chest', athlete, type],
        )
      ).rows[0].id;
    const press = await exercise('Rank Press', 'weight_reps');
    const pushUp = await exercise('Rank Push-Up', 'bodyweight');
    const plank = await exercise('Rank Plank', 'timed');

    // A workout `minutes` long, `day` days before Nov 11, with sets of { weight, reps, seconds } on one
    // exercise; options for who logged it, whether it's deleted, and a group.
    const session = async (
      exerciseId,
      sets,
      { day = 0, minutes = 60, loggedBy = null, deleted = false, groupId = null } = {},
    ) => {
      // Wednesday Nov 11, 2026 and the days before it: Mon-Wed are one week, Sunday the last.
      const performed = new Date(Date.parse('2026-11-11T10:00:00Z') - day * 86400000);
      const completed = new Date(performed.getTime() + minutes * 60000);
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, logged_by, deleted_at, group_id)
           values ($1, 'Rank Check', $2, $3, $4, $5, $6) returning id`,
          [
            athlete,
            performed.toISOString(),
            completed.toISOString(),
            loggedBy,
            deleted ? new Date().toISOString() : null,
            groupId,
          ],
        )
      ).rows[0].id;
      const we = (
        await admin.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [w, exerciseId],
        )
      ).rows[0].id;
      let index = 0;
      for (const set of sets) {
        index += 1;
        await admin.query(
          'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, duration_seconds, completed_at) values ($1, $2, $3, $4, $5, now())',
          [we, index, set.weight ?? null, set.reps ?? null, set.seconds ?? null],
        );
      }
      return w;
    };

    const group = randomUUID();
    await admin.query(
      "insert into public.workout_groups (id, host_id, name, status, finished_at) values ($1, $2, 'Rank group', 'finished', now())",
      [group, athlete],
    );
    await admin.query(
      `insert into public.workout_group_members (group_id, user_id, role, status, is_guest, added_by)
       values ($1, $2, 'host', 'joined', false, $2)`,
      [group, athlete],
    );

    const heavy = await session(press, [
      { weight: 100, reps: 5 },
      { weight: 110, reps: 1 },
    ]);
    await session(press, [{ weight: 90, reps: 8 }], { day: 1, minutes: 45, groupId: group });
    // Left open overnight: counts six hours at most.
    await session(pushUp, [{ reps: 20 }, { reps: 25 }], { day: 2, minutes: 600 });
    await session(plank, [{ seconds: 90 }], { day: 3, minutes: 10 });
    // A trainer's logging only counts on their own; a deleted workout never.
    await session(press, [{ weight: 140, reps: 2 }], { day: 4, loggedBy: trainer });
    await session(press, [{ weight: 200, reps: 1 }], { day: 5, deleted: true });

    // Likes: one from a friend on a workout that counts, one they gave a friend.
    const palWorkout = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Pal day', now(), now()) returning id",
        [pal],
      )
    ).rows[0].id;
    await admin.query(
      'insert into public.workout_likes (workout_id, user_id) values ($1, $2), ($3, $4)',
      [heavy, pal, palWorkout, athlete],
    );

    const totals = async (own) =>
      (await admin.query('select * from public.person_profile_totals($1, $2)', [athlete, own]))
        .rows[0];
    const seen = await totals(false);
    const own = await totals(true);
    record(
      "A profile's achievement figures count every finished set from the workouts that count",
      seen.total_sets === 6 &&
        own.total_sets === 7 &&
        seen.total_reps === 5 + 1 + 8 + 20 + 25 &&
        own.total_reps === 5 + 1 + 8 + 20 + 25 + 2 &&
        seen.bodyweight_reps === 45 &&
        seen.timed_seconds === 90 &&
        seen.exercise_count === 3,
      JSON.stringify({ seen, own }),
    );
    record(
      'Time trained is each workout start to finish, six hours at most',
      seen.training_minutes === 60 + 45 + 360 + 10 &&
        own.training_minutes === 60 + 45 + 360 + 10 + 60,
      JSON.stringify(seen),
    );
    record(
      "A profile's biggest session and true 1RMs come from the workouts that count",
      // The group workout's 90 x 8 outweighs the heavier day's 100 x 5 and 110 x 1.
      Number(seen.best_session_volume_kg) === 90 * 8 &&
        Number(own.best_session_volume_kg) === 90 * 8 &&
        seen.one_rep_max_count === 1,
      JSON.stringify(seen),
    );
    record(
      'Group workouts, busy months and weeks, and likes received and given are counted',
      seen.group_workouts === 1 &&
        seen.committed_months === 0 &&
        seen.best_month_workouts === 4 &&
        seen.strong_weeks === 1 &&
        seen.likes_received === 1 &&
        seen.likes_given === 1,
      JSON.stringify(seen),
    );

    const bests = (
      await admin.query('select * from public.person_exercise_bests($1, false)', [athlete])
    ).rows;
    const bestOf = (id) => bests.find((row) => row.exercise_id === id);
    record(
      "Every exercise's best set: heaviest for weights, most reps for bodyweight, longest for timed",
      bests.length === 3 &&
        bests[0].exercise_id === press &&
        bestOf(press).workouts === 2 &&
        Number(bestOf(press).weight_kg) === 110 &&
        bestOf(press).reps === 1 &&
        bestOf(pushUp).weight_kg === null &&
        bestOf(pushUp).reps === 25 &&
        bestOf(plank).duration_seconds === 90 &&
        bestOf(plank).reps === null,
      JSON.stringify(bests),
    );
    const ownBests = (
      await admin.query('select * from public.person_exercise_bests($1, true)', [athlete])
    ).rows;
    record(
      "A trainer's logging counts towards a person's own bests only",
      Number(ownBests.find((row) => row.exercise_id === press).weight_kg) === 140,
      JSON.stringify(ownBests),
    );

    const history = (
      await admin.query('select * from public.person_exercise_history($1, $2, false, 10)', [
        athlete,
        press,
      ])
    ).rows;
    record(
      "An exercise's top set from each workout that counts, newest first",
      history.length === 2 &&
        history[0].workout_id === heavy &&
        Number(history[0].weight_kg) === 110 &&
        history[0].reps === 1 &&
        Number(history[1].weight_kg) === 90,
      JSON.stringify(history),
    );
    record(
      "An exercise's top sets stop at the number asked for",
      (
        await admin.query('select * from public.person_exercise_history($1, $2, true, 1)', [
          athlete,
          press,
        ])
      ).rows.length === 1,
    );

    const recordsOf = async (exerciseId, ownView) =>
      (
        await admin.query('select * from public.person_exercise_records($1, $2, $3)', [
          athlete,
          exerciseId,
          ownView,
        ])
      ).rows;
    const records = await recordsOf(press, false);
    const ownRecords = await recordsOf(press, true);
    record(
      'The records held on an exercise come from the workouts that count',
      records.some((row) => row.kind === 'max' && Number(row.weight_kg) === 110) &&
        records.some(
          (row) => row.kind === 'rep' && row.reps === 5 && Number(row.weight_kg) === 100,
        ) &&
        !records.some((row) => row.kind === 'rep' && row.reps === 2) &&
        ownRecords.some(
          (row) => row.kind === 'rep' && row.reps === 2 && Number(row.weight_kg) === 140,
        ),
      JSON.stringify({ records, ownRecords }),
    );
    const bodyRecords = await recordsOf(pushUp, false);
    record(
      "A bodyweight exercise's record is its most reps",
      bodyRecords.length === 1 && bodyRecords[0].kind === 'most_reps' && bodyRecords[0].reps === 25,
      JSON.stringify(bodyRecords),
    );
    for (const [name, call] of [
      ['bests', 'select * from public.person_exercise_bests($1, false)'],
      ['top sets', `select * from public.person_exercise_history($1, '${press}', false, 10)`],
      ['records', `select * from public.person_exercise_records($1, '${press}', false)`],
    ]) {
      await expectThrows(
        asUser(pal, (c) => c.query(call, [athlete])),
        `A person cannot read someone's exercise ${name} directly -- only through the API`,
        /permission denied/i,
      );
    }
  }

  // ---- a friend's exercise, used as it is ----
  {
    const maker = randomUUID();
    const follower = randomUUID();
    const stranger = randomUUID();
    const blocked = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6),($7,$8)', [
      maker,
      'shared-maker@test.local',
      follower,
      'shared-follower@test.local',
      stranger,
      'shared-stranger@test.local',
      blocked,
      'shared-blocked@test.local',
    ]);
    const shared = (
      await admin.query(
        `insert into public.exercises (created_by, name, muscle_group, movement_type, gym, attachment)
         values ($1, 'Friend Row', 'back', 'bilateral', 'Downtown', 'V-handle') returning id`,
        [maker],
      )
    ).rows[0].id;
    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'accepted'), ($3, $2, 'accepted')",
      [follower, maker, blocked],
    );
    await admin.query('insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)', [
      maker,
      blocked,
    ]);
    const sees = async (userId) =>
      (
        await asUser(userId, (c) =>
          c.query('select name from public.exercises where id = $1', [shared]),
        )
      ).rows[0]?.name ?? null;

    record(
      "Someone you follow's exercise can be read; a stranger's or a blocker's can't",
      (await sees(follower)) === 'Friend Row' &&
        (await sees(stranger)) === null &&
        (await sees(blocked)) === null,
    );

    // Logged as it is -- no copy -- and a rep range set on it.
    const loggedWorkout = await asUserCommitted(follower, async (c) => {
      const workout = (
        await c.query(
          "insert into public.workouts (user_id, name, performed_at) values ($1, 'Back', now()) returning id",
          [follower],
        )
      ).rows[0].id;
      const we = (
        await c.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [workout, shared],
        )
      ).rows[0].id;
      await c.query(
        'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 60, 8, now())',
        [we],
      );
      await c.query(
        'insert into public.exercise_progression_settings (user_id, exercise_id, rep_range_min, rep_range_max) values ($1, $2, 6, 10)',
        [follower, shared],
      );
      return workout;
    });
    const copies = (
      await admin.query(
        "select count(*)::int as n from public.exercises where created_by = $1 and name = 'Friend Row'",
        [follower],
      )
    ).rows[0].n;
    record("A friend's exercise is logged as it is -- no copy is made", copies === 0);
    const followerPr = (
      await admin.query(
        'select count(*)::int as n from public.rep_prs where user_id = $1 and exercise_id = $2',
        [follower, shared],
      )
    ).rows[0].n;
    record("Their records on a friend's exercise are their own", followerPr > 0);
    await expectThrows(
      asUser(stranger, (c) =>
        c.query(
          'insert into public.exercise_progression_settings (user_id, exercise_id, rep_range_min, rep_range_max) values ($1, $2, 6, 10)',
          [stranger, shared],
        ),
      ),
      "A rep range can't be set on an exercise of someone you don't follow",
      /exercise not available/,
    );

    // Only its maker changes it, and the change reaches everyone using it.
    const followerEdit = await asUser(follower, (c) =>
      c.query("update public.exercises set name = 'Mine Now' where id = $1", [shared]),
    );
    record("Only its maker changes a friend's exercise", followerEdit.rowCount === 0);
    await asUserCommitted(maker, (c) =>
      c.query(
        "update public.exercises set name = 'Friend Row (Wide)', attachment = 'Wide bar' where id = $1",
        [shared],
      ),
    );
    record(
      "Its maker's change reaches everyone using it",
      (await sees(follower)) === 'Friend Row (Wide)',
    );

    // Unfollowing keeps the history's names: what's been logged stays readable.
    await admin.query('delete from public.follows where follower_id = $1 and followee_id = $2', [
      follower,
      maker,
    ]);
    record(
      'An exercise you logged stays readable after an unfollow',
      (await sees(follower)) === 'Friend Row (Wide)',
    );

    // Its maker's account deleted: everyone using it moves onto a copy of their own.
    await admin.query('select public.delete_user_data($1)', [maker]);
    const moved = (
      await admin.query(
        `select e.created_by, e.name from public.workout_exercises we
         join public.exercises e on e.id = we.exercise_id where we.workout_id = $1`,
        [loggedWorkout],
      )
    ).rows[0];
    const movedRange = (
      await admin.query(
        `select e.created_by from public.exercise_progression_settings s
         join public.exercises e on e.id = s.exercise_id where s.user_id = $1`,
        [follower],
      )
    ).rows;
    record(
      "Deleting a maker's account moves a friend's workout and rep range onto their own copy",
      moved?.created_by === follower &&
        moved?.name === 'Friend Row (Wide)' &&
        movedRange.length === 1 &&
        movedRange[0].created_by === follower,
      JSON.stringify({ moved, movedRange }),
    );
  }

  // ---- a finished group workout keeps only what its owner did
  //      (20261212100000_group_workouts_keep_done_exercises.sql) ----
  {
    const lifter = randomUUID();
    const partner = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values ($1, 'keep-done-1@test.local'), ($2, 'keep-done-2@test.local')`,
      [lifter, partner],
    );
    const [press, row] = (
      await admin.query(
        "select id from public.exercises where created_by is null and measurement_type = 'weight_reps' order by name limit 2",
      )
    ).rows.map((r) => r.id);
    const group = randomUUID();
    await admin.query(
      "insert into public.workout_groups (id, host_id, name, status, finished_at) values ($1, $2, 'Keep group', 'finished', now())",
      [group, lifter],
    );
    // Exercises in a finished workout, each with sets that are finished (true) or left empty (false).
    const workoutWith = async (userId, groupId, exercises) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, group_id)
           values ($1, 'Keep Check', now() - interval '1 day', now() - interval '1 day', $2) returning id`,
          [userId, groupId],
        )
      ).rows[0].id;
      const ids = [];
      for (const [index, [exerciseId, sets]] of exercises.entries()) {
        const we = (
          await admin.query(
            'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, $3) returning id',
            [w, exerciseId, index + 1],
          )
        ).rows[0].id;
        for (const [setIndex, done] of sets.entries()) {
          await admin.query(
            done
              ? 'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, $2, 60, 8, now())'
              : 'insert into public.sets (workout_exercise_id, set_index) values ($1, $2)',
            [we, setIndex + 1],
          );
        }
        ids.push(we);
      }
      return ids;
    };
    // The lifter did the press (one set left empty beside a finished one) and not the row; the
    // partner did their own row and no press. A workout of their own keeps an empty exercise.
    const [lifterPress, lifterRow] = await workoutWith(lifter, group, [
      [press, [true, false]],
      [row, [false]],
    ]);
    const [partnerPress, partnerRow] = await workoutWith(partner, group, [
      [press, []],
      [row, [true]],
    ]);
    const [soloRow] = await workoutWith(lifter, null, [[row, []]]);

    const migration = readFileSync(
      join(migrationsDir, '20261212100000_group_workouts_keep_done_exercises.sql'),
      'utf8',
    );
    await admin.query(migration);
    const deletedAt = async () =>
      Object.fromEntries(
        (
          await admin.query(
            'select id, deleted_at from public.workout_exercises where id = any($1::uuid[])',
            [[lifterPress, lifterRow, partnerPress, partnerRow, soloRow]],
          )
        ).rows.map((r) => [r.id, r.deleted_at?.toISOString() ?? null]),
      );
    const after = await deletedAt();
    record(
      'A finished group workout loses each exercise its owner did nothing on, and keeps the rest',
      after[lifterPress] === null &&
        after[lifterRow] !== null &&
        after[partnerPress] !== null &&
        after[partnerRow] === null,
      JSON.stringify(after),
    );
    record("A workout that wasn't in a group is left as it was", after[soloRow] === null);
    await admin.query(migration);
    const again = await deletedAt();
    record(
      'Running the group clean-up again changes nothing',
      JSON.stringify(again) === JSON.stringify(after),
      JSON.stringify(again),
    );
    const sets = (
      await admin.query(
        'select count(*)::int as count from public.sets where workout_exercise_id = any($1::uuid[])',
        [[lifterRow, partnerPress]],
      )
    ).rows[0].count;
    record('The clean-up deletes no set: it only marks the exercise, as Remove does', sets === 1);
  }

  // ---- micronutrients (20261214100000, 20261214100100) ----
  {
    const eater = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'micro-eater@test.local')", [
      eater,
    ]);

    const counts = (
      await admin.query(
        `select (select count(*)::int from public.nutrient_definitions) as definitions,
                (select count(*)::int from public.nutrient_reference_values) as reference_values`,
      )
    ).rows[0];
    record(
      "Micronutrients: every tracked nutrient and Health Canada's values for each life stage are in",
      counts.definitions === 29 && counts.reference_values === 572,
      JSON.stringify(counts),
    );
    const iron = (
      await asUser(eater, (c) =>
        c.query(
          `select reference_type, reference_value, ul, value_notes from public.nutrient_reference_values
           where nutrient_id = 'iron' and life_stage = 'females' and age_label = '31–50 y'`,
        ),
      )
    ).rows[0];
    record(
      'Micronutrients: anyone signed in reads the reference values, with Health Canada’s notes',
      iron?.reference_type === 'RDA' &&
        Number(iron.reference_value) === 18 &&
        Number(iron.ul) === 45 &&
        iron.value_notes.some((n) => n.includes('1.8 times higher for vegetarians')),
      JSON.stringify(iron),
    );
    await expectThrows(
      asUser(eater, (c) =>
        c
          .query(
            "update public.nutrient_reference_values set reference_value = 1 where nutrient_id = 'iron'",
          )
          .then((res) => {
            if (res.rowCount === 0) throw new Error('row-level security: nothing updated');
          }),
      ),
      'Micronutrients: nobody changes a reference value from the app',
      RLS_ERROR,
    );
    const migration = readFileSync(
      join(migrationsDir, '20261214100100_nutrient_reference_values.sql'),
      'utf8',
    );
    await admin.query(migration);
    record(
      'Micronutrients: writing the reference values again changes nothing',
      (await admin.query('select count(*)::int as n from public.nutrient_reference_values')).rows[0]
        .n === 572,
    );

    // An amount is an object of nutrient ids to amounts of 0 or more: nothing else is stored.
    const ownFood = (micronutrients) =>
      asUser(eater, (c) =>
        c.query(
          `insert into public.foods (created_by, name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g, micronutrients)
           values ($1, 'Mine', 100, 'g', 100, 1, 1, 1, $2::jsonb) returning micronutrients`,
          [eater, JSON.stringify(micronutrients)],
        ),
      );
    record(
      'Micronutrients: a food keeps its amounts, a real 0 included',
      JSON.stringify((await ownFood({ iron: 2.5, calcium: 0 })).rows[0].micronutrients) ===
        JSON.stringify({ iron: 2.5, calcium: 0 }),
    );
    for (const [bad, why] of [
      [{ iron: -1 }, 'a negative amount'],
      [{ iron: 'lots' }, 'an amount that isn’t a number'],
      [{ 'Iron!': 1 }, 'a key that isn’t a nutrient id'],
      [[1, 2], 'a list instead of an object'],
    ]) {
      await expectThrows(
        ownFood(bad),
        `Micronutrients: ${why} is refused`,
        /check constraint|violates/i,
      );
    }

    // fill_usda_micronutrients: a reference food's amounts onto the foods that are still it.
    const fdcId = 990001;
    await admin.query(
      `insert into public.usda_food_reference
         (fdc_id, description, data_type, calories_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, micronutrients_per_100g, data_version)
       values ($1, 'Broccoli, raw', 'SR Legacy', 34, 2.82, 6.64, 0.37, '{"vitamin_c": 89.2, "iron": 0.73, "calcium": 47}', 'SR Legacy 2018-04')`,
      [fdcId],
    );
    const usdaFood = async ({
      createdBy = null,
      serving = 100,
      calories = 34,
      recipe = null,
      micro = null,
      provider = null,
    }) =>
      (
        await admin.query(
          `insert into public.foods
             (created_by, name, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g, recipe_servings, micronutrients,
              provider, provider_food_id, nutrition_confidence, nutrition_source_kind, nutrition_source_id)
           values ($1, 'Broccoli, raw', $2, 'g', $3, $4, $5, $6, $7, $8::jsonb, $9, $10, 'verified', 'usda_fdc', $11)
           returning id`,
          [
            createdBy,
            serving,
            calories,
            (2.82 * serving) / 100,
            (6.64 * serving) / 100,
            (0.37 * serving) / 100,
            recipe,
            micro ? JSON.stringify(micro) : null,
            provider,
            provider ? String(fdcId) : null,
            String(fdcId),
          ],
        )
      ).rows[0].id;
    const cached = await usdaFood({ provider: 'usda_fdc' });
    const copy = await usdaFood({ createdBy: eater });
    const bigger = await usdaFood({ createdBy: eater, serving: 150, calories: 51 });
    const edited = await usdaFood({ createdBy: eater, calories: 60 });
    const recipe = await usdaFood({ createdBy: eater, recipe: 2 });
    const already = await usdaFood({ createdBy: eater, micro: { iron: 9 } });
    const logged = (
      await admin.query(
        `insert into public.food_logs (user_id, food_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g)
         values ($1, $2, 'Broccoli, raw', 100, 'g', 1, 34, 2.82, 6.64, 0.37) returning id`,
        [eater, copy],
      )
    ).rows[0].id;

    const filled = (await admin.query('select public.fill_usda_micronutrients() as n')).rows[0].n;
    const microOf = async (id) =>
      (await admin.query('select micronutrients from public.foods where id = $1', [id])).rows[0]
        .micronutrients;
    record(
      'Micronutrients: a cached USDA food and an unchanged copy get its amounts, scaled to their serving',
      JSON.stringify(await microOf(cached)) ===
        JSON.stringify({ iron: 0.73, calcium: 47, vitamin_c: 89.2 }) &&
        JSON.stringify(await microOf(copy)) ===
          JSON.stringify({ iron: 0.73, calcium: 47, vitamin_c: 89.2 }) &&
        Number((await microOf(bigger)).vitamin_c) === 133.8,
      JSON.stringify({ filled, cached: await microOf(cached), bigger: await microOf(bigger) }),
    );
    record(
      'Micronutrients: a food changed since, a recipe, or one already holding amounts is left alone',
      (await microOf(edited)) === null &&
        (await microOf(recipe)) === null &&
        JSON.stringify(await microOf(already)) === JSON.stringify({ iron: 9 }),
    );
    record(
      'Micronutrients: no log is ever filled in -- a log keeps what it was logged with',
      (await admin.query('select micronutrients from public.food_logs where id = $1', [logged]))
        .rows[0].micronutrients === null,
    );
    record(
      'Micronutrients: filling them again changes nothing',
      (await admin.query('select public.fill_usda_micronutrients() as n')).rows[0].n === 0,
    );
    await expectThrows(
      asUser(eater, (c) => c.query('select public.fill_usda_micronutrients()')),
      'Micronutrients: the app cannot run the fill itself',
      /permission denied/i,
    );
  }

  // ---- previous exercises by muscle group (20261213100000) ----
  {
    const client = randomUUID();
    const trainer = randomUUID();
    const stranger = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'previous-client@test.local'), ($2, 'previous-trainer@test.local'),
         ($3, 'previous-stranger@test.local')`,
      [client, trainer, stranger],
    );
    const builtIn = async (muscle, count) =>
      (
        await admin.query(
          "select id from public.exercises where created_by is null and is_active and muscle_group = $1 and measurement_type = 'weight_reps' order by name limit $2",
          [muscle, count],
        )
      ).rows.map((r) => r.id);
    const [bench, incline, fly] = await builtIn('chest', 3);
    const [pushdown] = await builtIn('triceps', 1);
    const [curl] = await builtIn('biceps', 1);

    // A workout `daysAgo` with exercises, each with sets: 'w' working, 'u' warm-up, 'e' empty.
    const workout = async (
      daysAgo,
      exercises,
      { loggedBy = null, live = false, deleted = false } = {},
    ) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, logged_by, deleted_at)
           values ($1, 'Previous Check', now() - make_interval(days => $2), $3, $4, $5) returning id`,
          [
            client,
            daysAgo,
            live ? null : new Date(Date.now() - daysAgo * 86400000 + 3600000).toISOString(),
            loggedBy,
            deleted ? new Date().toISOString() : null,
          ],
        )
      ).rows[0].id;
      for (const [index, [exerciseId, sets]] of exercises.entries()) {
        const we = (
          await admin.query(
            'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, $3) returning id',
            [w, exerciseId, index + 1],
          )
        ).rows[0].id;
        for (const [setIndex, kind] of [...sets].entries()) {
          await admin.query(
            kind === 'e'
              ? 'insert into public.sets (workout_exercise_id, set_index) values ($1, $2)'
              : 'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_warmup) values ($1, $2, $3, 8, now(), $4)',
            kind === 'e'
              ? [we, setIndex + 1]
              : [we, setIndex + 1, 40 + setIndex * 10, kind === 'u'],
          );
        }
      }
      return w;
    };

    // Ten days ago: chest and triceps, the trainer logging. Six: chest on their own. Three: biceps,
    // with a chest exercise that was only warmed up and one left empty. Live today: chest. A
    // cancelled one yesterday: chest.
    const trainerDay = await workout(
      10,
      [
        [bench, 'ww'],
        [pushdown, 'uww'],
      ],
      { loggedBy: trainer },
    );
    const ownChest = await workout(6, [
      [incline, 'www'],
      [fly, 'w'],
    ]);
    const armsDay = await workout(3, [
      [curl, 'ww'],
      [bench, 'u'],
      [fly, 'e'],
    ]);
    const liveChest = await workout(0, [[bench, 'w']], { live: true });
    const cancelledChest = await workout(1, [[bench, 'w']], { deleted: true });

    const previous = (userId, asWho, sessions = 3) =>
      asUser(asWho, (c) =>
        c.query('select * from public.previous_exercises_by_muscle_group($1, $2)', [
          userId,
          sessions,
        ]),
      );
    const rows = (await previous(client, client)).rows;
    const workoutsOf = (muscle) => [
      ...new Set(rows.filter((r) => r.muscle_group === muscle).map((r) => r.workout_id)),
    ];
    record(
      "Previous exercises: each muscle group's finished workouts, newest first",
      JSON.stringify(workoutsOf('chest')) === JSON.stringify([ownChest, trainerDay]) &&
        JSON.stringify(workoutsOf('biceps')) === JSON.stringify([armsDay]) &&
        JSON.stringify(workoutsOf('triceps')) === JSON.stringify([trainerDay]),
      JSON.stringify(rows.map((r) => [r.muscle_group, r.workout_id, r.exercise_id])),
    );
    record(
      'Previous exercises: a live or cancelled workout is never the last time',
      !rows.some((r) => r.workout_id === liveChest || r.workout_id === cancelledChest),
    );
    record(
      'Previous exercises: an exercise only warmed up or left empty was not done',
      !rows.some((r) => r.workout_id === armsDay && r.muscle_group === 'chest'),
    );
    const trainerPushdown = rows.find(
      (r) => r.workout_id === trainerDay && r.exercise_id === pushdown,
    );
    record(
      "Previous exercises: a trainer's logging is the client's own history, with who logged it, and only its working sets",
      trainerPushdown?.logged_by === trainer &&
        trainerPushdown.sets.length === 2 &&
        trainerPushdown.sets.every((s) => s.completed_at !== null && Number(s.weight_kg) >= 50),
      JSON.stringify(trainerPushdown),
    );
    const ownChestRows = rows.filter((r) => r.workout_id === ownChest);
    record(
      'Previous exercises: each exercise by its own id, in the order it was done',
      JSON.stringify(ownChestRows.map((r) => r.exercise_id)) === JSON.stringify([incline, fly]),
    );
    const latestOnly = (await previous(client, client, 1)).rows;
    record(
      'Previous exercises: asked for one session, each muscle group gives only its latest',
      latestOnly.filter((r) => r.muscle_group === 'chest').every((r) => r.workout_id === ownChest),
    );
    record(
      "Previous exercises: someone else asking for a person's history gets nothing",
      (await previous(client, stranger)).rows.length === 0,
    );
    await expectThrows(
      (async () => {
        const c = connect();
        await c.connect();
        try {
          await c.query('set role anon');
          await c.query('select * from public.previous_exercises_by_muscle_group($1)', [client]);
        } finally {
          await c.end();
        }
      })(),
      'Previous exercises: signed out, it cannot be called at all',
      /permission denied/i,
    );
  }

  // ---- cardio achievements (20261209100000_cardio_achievements.sql) ----
  {
    const runner = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'ca-runner@test.local')", [
      runner,
    ]);
    const press = (
      await admin.query(
        "insert into public.exercises (name, muscle_group, created_by, measurement_type) values ('CA Press', 'chest', $1, 'weight_reps') returning id",
        [runner],
      )
    ).rows[0].id;
    // A finished (or open) workout at `at` with cardio of { activity, seconds, metres }, lifting too.
    const session = async (at, cardio, { lift = false, completed = true } = {}) => {
      const w = (
        await admin.query(
          "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'CA', $2, $3) returning id",
          [runner, at, completed ? at : null],
        )
      ).rows[0].id;
      if (lift) {
        const we = (
          await admin.query(
            'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
            [w, press],
          )
        ).rows[0].id;
        await admin.query(
          'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, 1, 60, 8, $2)',
          [we, at],
        );
      }
      for (const c of cardio) {
        await admin.query(
          'insert into public.workout_cardio (workout_id, activity, duration_seconds, distance_m) values ($1, $2, $3, $4)',
          [w, c.activity, c.seconds, c.metres ?? null],
        );
      }
      return w;
    };
    await session('2026-01-05T10:00:00Z', [
      { activity: 'outdoor_run', seconds: 1800, metres: 5000 },
    ]);
    // A day's treadmill typed in by mistake counts 4 hours and 100 km at most.
    await session(
      '2026-01-07T10:00:00Z',
      [{ activity: 'treadmill', seconds: 86400, metres: 400000 }],
      { lift: true },
    );
    await session('2026-01-09T10:00:00Z', [
      { activity: 'cycling', seconds: 600 },
      { activity: 'rowing', seconds: 600, metres: 2000 },
      { activity: 'swimming', seconds: 1200, metres: 1000 },
    ]);
    // An unfinished workout's cardio counts toward nothing.
    await session('2026-01-10T10:00:00Z', [{ activity: 'walking', seconds: 3600, metres: 5000 }], {
      completed: false,
    });
    const m = (await admin.query("select public.achievement_metrics($1, 'UTC') as m", [runner]))
      .rows[0].m;
    record(
      'Cardio achievements count finished workouts with cardio, their time and distance (each activity up to 4 h and 100 km), its kinds and workouts with lifting too',
      m.cardio_workouts === 3 &&
        m.cardio_minutes === 30 + 240 + 10 + 10 + 20 &&
        Number(m.cardio_distance_km) === 5 + 100 + 2 + 1 &&
        m.cardio_kinds === 5 &&
        m.hybrid_workouts === 1 &&
        m.workouts === 3,
      JSON.stringify(m),
    );
    const awarded = await asUserCommitted(runner, async (c) =>
      (await c.query("select * from public.award_my_achievements('UTC')")).rows.map(
        (r) => `${r.achievement_id}@${r.level}`,
      ),
    );
    const cardioAwards = awarded
      .filter((id) =>
        /^(heart-starter|hybrid-athlete|cross-trainer|engine-room|long-haul|mile-marker)@/.test(id),
      )
      .sort();
    record(
      'A cardio athlete is awarded Heart Starter, Hybrid Athlete, Cross Trainer and their Long Haul and Mile Marker levels',
      JSON.stringify(cardioAwards) ===
        JSON.stringify([
          'cross-trainer@1',
          'heart-starter@1',
          'hybrid-athlete@1',
          'long-haul@1',
          'long-haul@2',
          'mile-marker@1',
          'mile-marker@2',
        ]),
      JSON.stringify(cardioAwards),
    );
  }

  // ---- achievement levels: awarding, idempotency, muscles, time zones, integrity ----
  {
    const ath = randomUUID();
    const friend = randomUUID();
    const lurker = randomUUID();
    const other = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'lv-athlete@test.local'), ($2, 'lv-friend@test.local'),
         ($3, 'lv-lurker@test.local'), ($4, 'lv-other@test.local')`,
      [ath, friend, lurker, other],
    );
    const exercise = async (owner, name, muscle, type = 'weight_reps') =>
      (
        await admin.query(
          'insert into public.exercises (name, muscle_group, created_by, measurement_type) values ($1, $2, $3, $4) returning id',
          [name, muscle, owner, type],
        )
      ).rows[0].id;
    const curl = await exercise(ath, 'LV Curl', 'biceps');
    const squat = await exercise(ath, 'LV Squat', 'quadriceps');
    const crunch = await exercise(ath, 'LV Crunch', 'core', 'bodyweight');
    const plank = await exercise(ath, 'LV Plank', 'core', 'timed');

    // A workout at `at` (ISO) with sets of { weight, reps, seconds, done } on one exercise.
    const workout = async (
      owner,
      exerciseId,
      at,
      sets,
      { completed = true, deleted = false } = {},
    ) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, deleted_at)
           values ($1, 'LV Check', $2, $3, $4) returning id`,
          [owner, at, completed ? at : null, deleted ? at : null],
        )
      ).rows[0].id;
      const we = (
        await admin.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [w, exerciseId],
        )
      ).rows[0].id;
      let index = 0;
      for (const set of sets) {
        index += 1;
        await admin.query(
          'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, duration_seconds, completed_at) values ($1, $2, $3, $4, $5, $6)',
          [
            we,
            index,
            set.weight ?? null,
            set.reps ?? null,
            set.seconds ?? null,
            set.done === false ? null : at,
          ],
        );
      }
      return w;
    };
    const award = (user, zone = 'UTC') =>
      asUserCommitted(
        user,
        async (c) => (await c.query('select * from public.award_my_achievements($1)', [zone])).rows,
      );
    const ids = (rows) => rows.map((r) => `${r.achievement_id}@${r.level}`).sort();
    const points = async (user) =>
      (await admin.query('select * from public.achievement_summary($1)', [user])).rows[0];
    const metricsOf = async (user, zone = 'UTC') =>
      (await admin.query('select public.achievement_metrics($1, $2) as m', [user, zone])).rows[0].m;
    const progressOf = async (user, id) =>
      (
        await admin.query(
          'select value, level from public.achievement_progress where user_id = $1 and achievement_id = $2',
          [user, id],
        )
      ).rows[0];

    // The catalogue: every achievement once, its levels each harder and worth more.
    const definitions = (
      await admin.query('select id, kind, visibility, category from public.achievement_definitions')
    ).rows;
    const levels = (
      await admin.query(
        'select achievement_id, level, goal, ap from public.achievement_levels order by achievement_id, level',
      )
    ).rows;
    const ladder = (id) => levels.filter((l) => l.achievement_id === id);
    record(
      'The catalogue holds 38 achievements and 203 levels, 58,230 AP in all',
      definitions.length === 38 &&
        levels.length === 203 &&
        levels.reduce((sum, l) => sum + l.ap, 0) === 58230,
      `${definitions.length} / ${levels.length}`,
    );
    record(
      "Every level's goal is higher, and its AP more, than the level before",
      definitions.every((d) =>
        ladder(d.id).every(
          (l, n, all) =>
            l.level === n + 1 &&
            (n === 0 || (Number(l.goal) > Number(all[n - 1].goal) && l.ap > all[n - 1].ap)),
        ),
      ),
    );
    record(
      'A single-unlock achievement has one level; nutrition ones are private',
      definitions.filter((d) => d.kind === 'single').every((d) => ladder(d.id).length === 1) &&
        definitions
          .filter((d) => d.category === 'nutrition')
          .every((d) => d.visibility === 'private'),
    );
    record(
      "Guns Blazin' starts at 1,000 lb and tops out at 2,500,000 lb on biceps",
      Math.round(Number(ladder('guns-blazin')[0].goal) / 0.45359237) === 1000 &&
        Math.round(Number(ladder('guns-blazin').at(-1).goal) / 0.45359237) === 2500000 &&
        ladder('guns-blazin').length === 8,
    );

    record('Nothing is awarded before anything is done', (await award(ath)).length === 0);

    // An unfinished workout, a deleted one and one with no finished set are no workout at all.
    await workout(ath, curl, '2026-09-01T10:00:00Z', [{ weight: 15, reps: 10 }], {
      completed: false,
    });
    await workout(ath, curl, '2026-09-01T11:00:00Z', [{ weight: 15, reps: 10 }], { deleted: true });
    await workout(ath, curl, '2026-09-01T12:00:00Z', [{ weight: 15, reps: 10, done: false }]);
    record(
      'An unfinished, deleted or empty workout earns nothing',
      !ids(await award(ath)).includes('first-steps@1'),
    );

    // The first real workout: 3 x 10 curls at 20 kg -- 600 kg (1,323 lb) on biceps.
    await workout(ath, curl, '2026-09-01T13:00:00Z', [
      { weight: 20, reps: 10 },
      { weight: 20, reps: 10 },
      { weight: 20, reps: 10 },
    ]);
    const first = ids(await award(ath));
    record(
      "A first workout unlocks several at once -- biceps work counts toward Guns Blazin' alone",
      first.includes('first-steps@1') &&
        // A PR is a true 1RM: sets of ten set none.
        !first.includes('first-pr@1') &&
        first.includes('guns-blazin@1') &&
        first.includes('tonnage@1') &&
        !first.some((id) => id.startsWith('pecs-appeal') || id.startsWith('quad-squad')),
      JSON.stringify(first),
    );
    const afterFirst = await metricsOf(ath);
    record(
      "A set's weight counts once, to its exercise's own muscle group",
      Number(afterFirst.muscle_volume_kg_biceps) === 600 &&
        afterFirst.muscle_volume_kg_chest === undefined &&
        Number(afterFirst.volume_kg) === 600,
      JSON.stringify(afterFirst),
    );
    record('Running it again awards nothing twice', (await award(ath)).length === 0);
    const summary = await points(ath);
    record(
      "Lifetime AP is the sum of a person's awards",
      summary.points === 25 + 20 + 10 && summary.awards === 3,
      JSON.stringify(summary),
    );
    // A single is a true 1RM: the first one earns First 1 Rep Max.
    await workout(ath, curl, '2026-09-02T13:00:00Z', [{ weight: 25, reps: 1 }]);
    record(
      'A true 1RM is a 1 Rep Max: the first single earns First 1 Rep Max',
      ids(await award(ath)).includes('first-pr@1'),
    );
    // A PR is a top set now: the achievements that count true 1RMs are named for them
    // (20270106100000), their ids and rules unchanged.
    const maxNames = (
      await admin.query(
        "select id, title, goal_label from public.achievement_definitions where id in ('first-pr', 'record-breaker') order by id",
      )
    ).rows;
    record(
      'The achievements counting true 1RMs are named for 1 rep maxes',
      maxNames.length === 2 &&
        maxNames[0].title === 'First 1 Rep Max' &&
        maxNames.every((row) => row.goal_label === '1 rep maxes held'),
      JSON.stringify(maxNames),
    );

    // One big leg day reaches Quad Squad's first two levels: both awarded, each once.
    await workout(
      ath,
      squat,
      '2026-09-08T13:00:00Z',
      Array.from({ length: 10 }, () => ({ weight: 200, reps: 10 })),
    );
    const legs = await award(ath);
    const quad = legs.filter((r) => r.achievement_id === 'quad-squad');
    record(
      'Reaching several levels at once awards each of them, once',
      quad.length === 2 &&
        quad[0].level === 1 &&
        quad[1].level === 2 &&
        quad[0].ap + quad[1].ap === 60,
      JSON.stringify(quad),
    );
    record(
      'Where each achievement stands is kept: its figure and level',
      Number((await progressOf(ath, 'quad-squad')).value) === 20000 &&
        (await progressOf(ath, 'quad-squad')).level === 2 &&
        (await progressOf(ath, 'guns-blazin')).level === 1 &&
        (await progressOf(ath, 'pecs-appeal')).level === 0,
    );

    // Core counts finished sets of any kind -- bodyweight and timed too, with no made-up weight.
    await workout(ath, crunch, '2026-09-15T13:00:00Z', [{ reps: 20 }, { reps: 20 }, { reps: 20 }]);
    await workout(ath, plank, '2026-09-22T13:00:00Z', [{ seconds: 60 }, { seconds: 45 }]);
    const core = await metricsOf(ath);
    record(
      'Core is counted in sets of any kind, never given a weight',
      core.core_sets === 5 && core.muscle_volume_kg_core === undefined && core.weeks_trained === 4,
      JSON.stringify({ core: core.core_sets, weeks: core.weeks_trained }),
    );
    record(
      'Training in four different weeks is Steady Grind level 1 -- never in a row',
      ids(await award(ath)).includes('steady-grind@1'),
    );

    // Weeks and days are the person's own: Sunday 7pm and Monday 12:30am in Tokyo are two
    // weeks there, one in UTC; food at 11:30pm and 12:30am Tokyo is two days there.
    const zoned = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'lv-zone@test.local')", [
      zoned,
    ]);
    const zonedCurl = await exercise(zoned, 'Zone Curl', 'biceps');
    await workout(zoned, zonedCurl, '2026-09-13T10:00:00Z', [{ weight: 10, reps: 10 }]);
    await workout(zoned, zonedCurl, '2026-09-13T15:30:00Z', [{ weight: 10, reps: 10 }]);
    for (const at of ['2026-11-10T14:30:00Z', '2026-11-10T15:30:00Z']) {
      await admin.query(
        `insert into public.food_logs (user_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g, logged_at)
         values ($1, 'Zone Oats', 100, 'g', 1, 300, 10, 50, 5, $2)`,
        [zoned, at],
      );
    }
    const tokyo = await metricsOf(zoned, 'Asia/Tokyo');
    const utc = await metricsOf(zoned, 'UTC');
    record(
      'Weeks and days are counted where the person lives',
      tokyo.weeks_trained === 2 &&
        utc.weeks_trained === 1 &&
        tokyo.food_days === 2 &&
        utc.food_days === 1 &&
        tokyo.unique_foods === 1,
      JSON.stringify({ tokyo, utc }),
    );
    await award(zoned, 'Asia/Tokyo');
    record(
      "A person's time zone is kept for them",
      (await admin.query('select time_zone from public.users where id = $1', [zoned])).rows[0]
        .time_zone === 'Asia/Tokyo',
    );

    // Two runs at once never award a level twice.
    await workout(
      ath,
      curl,
      '2026-09-29T13:00:00Z',
      Array.from({ length: 10 }, () => ({ weight: 40, reps: 12 })),
    );
    const [runA, runB] = await Promise.all([award(ath), award(ath)]);
    const together = [...runA, ...runB].filter(
      (r) => r.achievement_id === 'guns-blazin' && r.level === 2,
    );
    record('Two runs at once award a level once', together.length === 1, JSON.stringify(together));

    // Social: friends follow each other; likes count only from people who train, at most 10 each.
    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'accepted'), ($2, $1, 'accepted'), ($3, $1, 'accepted')",
      [ath, friend, lurker],
    );
    const friendCurl = await exercise(friend, 'Friend Curl', 'biceps');
    await workout(friend, friendCurl, '2026-09-01T10:00:00Z', [{ weight: 10, reps: 10 }]);
    const athWorkouts = (
      await admin.query(
        "select id from public.workouts where user_id = $1 and name = 'LV Check' and completed_at is not null and deleted_at is null",
        [ath],
      )
    ).rows.map((r) => r.id);
    for (const w of athWorkouts) {
      await admin.query(
        'insert into public.workout_likes (workout_id, user_id) values ($1, $2), ($1, $3)',
        [w, friend, lurker],
      );
    }
    const social = await metricsOf(ath);
    record(
      'Friends follow each other; likes count only from people who train, at most 10 each',
      social.friends === 1 && social.likes_received === Math.min(10, athWorkouts.length),
      JSON.stringify({
        friends: social.friends,
        likes: social.likes_received,
        workouts: athWorkouts.length,
      }),
    );
    record(
      'A mutual follow is a First Connection',
      ids(await award(ath)).includes('first-connection@1'),
    );

    // Achievements follow what's logged: delete every workout and the levels they earned are
    // taken back, their AP with them -- a social one (First Connection) stays. Put them back and
    // they're earned again.
    const before = await points(ath);
    const live = (
      await admin.query(
        'update public.workouts set deleted_at = now() where user_id = $1 and deleted_at is null returning id',
        [ath],
      )
    ).rows.map((r) => r.id);
    await award(ath);
    const afterDelete = await points(ath);
    const noLevel = await progressOf(ath, 'quad-squad');
    record(
      'Deleting workouts takes back the levels they earned and their AP; a social one stays',
      afterDelete.points === 25 &&
        afterDelete.awards === 1 &&
        before.points > 25 &&
        noLevel.level === 0 &&
        Number(noLevel.value) === 0,
      JSON.stringify({ before, afterDelete, noLevel }),
    );
    const audit = (await admin.query('select * from public.audit_achievements($1)', [ath])).rows;
    record(
      'The audit lists every level held, each still reached, and totals the AP',
      audit.length === 1 &&
        audit[0].achievement_id === 'first-connection' &&
        audit[0].still_reached === true &&
        audit[0].running_points === 25,
      JSON.stringify(audit),
    );
    await admin.query('update public.workouts set deleted_at = null where id = any($1)', [live]);
    await award(ath);
    const restored = await points(ath);
    record(
      'Restored, the workouts earn their levels again',
      restored.points === before.points && restored.awards === before.awards,
      JSON.stringify({ before, restored }),
    );

    // A set corrected (logged at the wrong weight) takes back what the wrong weight earned.
    await admin.query(
      'create temporary table ath_weights as select id, weight_kg from public.sets where user_id = $1 and weight_kg is not null',
      [ath],
    );
    const tonnageBefore = await progressOf(ath, 'tonnage');
    await admin.query(
      'update public.sets set weight_kg = 1 where user_id = $1 and weight_kg is not null',
      [ath],
    );
    await award(ath);
    const tonnageAfter = await progressOf(ath, 'tonnage');
    record(
      'Correcting sets to a lower weight takes back the volume levels they no longer reach',
      tonnageBefore.level > 0 && tonnageAfter.level < tonnageBefore.level,
      JSON.stringify({ tonnageBefore, tonnageAfter }),
    );
    await admin.query(
      'update public.sets s set weight_kg = w.weight_kg from ath_weights w where s.id = w.id',
    );
    await admin.query('drop table ath_weights');
    await award(ath);
    record('Put right again, they come back', (await points(ath)).points === before.points);

    // Integrity: awards are never changed, and never written or removed from the app.
    await expectThrows(
      admin.query('update public.achievement_awards set ap = 9999 where user_id = $1', [ath]),
      'An award is never changed',
      /never changed/i,
    );
    await expectThrows(
      asUser(ath, (c) =>
        c.query(
          "insert into public.achievement_awards (user_id, achievement_id, level, ap) values ($1, 'iron-regular', 8, 1750)",
          [ath],
        ),
      ),
      'Nobody awards themselves from the app',
      /permission denied/i,
    );
    await expectThrows(
      asUser(ath, (c) =>
        c.query('delete from public.achievement_awards where user_id = $1', [ath]),
      ),
      'Nobody removes an award from the app',
      /permission denied/i,
    );
    await expectThrows(
      asUser(ath, (c) =>
        c.query('update public.achievement_progress set level = 8 where user_id = $1', [ath]),
      ),
      'Nobody changes their own progress from the app',
      /permission denied/i,
    );
    await expectThrows(
      asUser(ath, (c) => c.query("select * from public.award_achievements($1, 'UTC')", [other])),
      "Nobody runs someone else's awarding",
      /permission denied/i,
    );
    await expectThrows(
      asUser(ath, (c) => c.query("select public.achievement_metrics($1, 'UTC')", [other])),
      "Nobody reads someone else's figures",
      /permission denied/i,
    );
    await expectThrows(
      (async () => {
        const c = connect();
        await c.connect();
        try {
          await c.query('begin');
          await c.query('set local role anon');
          return await c.query("select * from public.award_my_achievements('UTC')");
        } finally {
          await c.query('rollback').catch(() => {});
          await c.end();
        }
      })(),
      'Signed out, nothing is awarded',
      /permission denied/i,
    );
    const seen = async (user, table) =>
      (await asUser(user, (c) => c.query(`select count(*)::int as n from public.${table}`))).rows[0]
        .n;
    record(
      'A person reads only their own awards and progress',
      (await seen(other, 'achievement_awards')) === 0 &&
        (await seen(other, 'achievement_progress')) === 0 &&
        (await seen(ath, 'achievement_awards')) === before.awards &&
        (await seen(ath, 'achievement_progress')) === 38,
    );
    record(
      'Anyone signed in reads the catalogue and its levels',
      (await seen(other, 'achievement_definitions')) === 38 &&
        (await seen(other, 'achievement_levels')) === 203,
    );

    // Everyone is awarded, whether or not their own app has asked -- never a tracked client's
    // placeholder, which nobody is behind.
    const away = randomUUID();
    const coach = randomUUID();
    const placeholder = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'lv-away@test.local'), ($2, 'lv-coach@test.local'), ($3, 'lv-placeholder@test.local')`,
      [away, coach, placeholder],
    );
    await admin.query(
      `insert into public.trainer_placeholder_clients (trainer_id, placeholder_user_id, code_hash, code_expires_at)
       values ($1, $2, 'lv-hash', now() + interval '7 days')`,
      [coach, placeholder],
    );
    const awayCurl = await exercise(away, 'Away Curl', 'biceps');
    const trackedCurl = await exercise(placeholder, 'Tracked Curl', 'biceps');
    await workout(away, awayCurl, '2026-10-01T10:00:00Z', [{ weight: 20, reps: 10 }]);
    await workout(placeholder, trackedCurl, '2026-10-01T10:00:00Z', [{ weight: 20, reps: 10 }]);
    const people = (await admin.query('select public.award_everyone() as n')).rows[0].n;
    const awardedTo = async (user) =>
      (
        await admin.query(
          'select achievement_id from public.achievement_awards where user_id = $1',
          [user],
        )
      ).rows.map((r) => r.achievement_id);
    record(
      "Everyone is awarded what they've reached, even without opening the app -- never a tracked client's placeholder",
      people > 0 &&
        (await awardedTo(away)).includes('first-steps') &&
        (await awardedTo(placeholder)).length === 0,
      JSON.stringify({ people, away: await awardedTo(away) }),
    );
    await expectThrows(
      asUser(away, (c) => c.query('select public.award_everyone()')),
      "Nobody runs everyone's awarding from the app",
      /permission denied/i,
    );

    // The latest award a person has been shown: only ever forward, never past now, their own.
    const seenAt = async (user) =>
      (await admin.query('select achievements_seen_at from public.users where id = $1', [user]))
        .rows[0].achievements_seen_at;
    await asUserCommitted(away, (c) =>
      c.query("select public.mark_achievements_seen('2026-11-01T10:00:00Z')"),
    );
    await asUserCommitted(away, (c) =>
      c.query("select public.mark_achievements_seen('2026-10-01T10:00:00Z')"),
    );
    const firstSeen = await seenAt(away);
    await asUserCommitted(away, (c) =>
      c.query("select public.mark_achievements_seen('2999-01-01T00:00:00Z')"),
    );
    const farSeen = await seenAt(away);
    record(
      'What a person has been shown only moves forward, and never past now',
      new Date(firstSeen).toISOString() === '2026-11-01T10:00:00.000Z' &&
        new Date(farSeen).getTime() <= Date.now() &&
        (await seenAt(other)) === null,
      JSON.stringify({ firstSeen, farSeen }),
    );

    // Nutrition achievements come only with Nutrition in the membership.
    const lean = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'lv-lean@test.local')", [
      lean,
    ]);
    await admin.query("update public.users set membership_tier = 'workouts' where id = $1", [lean]);
    await admin.query(
      `insert into public.food_logs (user_id, food_name_snapshot, serving_size, serving_unit, quantity, calories, protein_g, carbs_g, fat_g, logged_at)
       values ($1, 'Lean Oats', 100, 'g', 1, 300, 10, 50, 5, now())`,
      [lean],
    );
    const leanWithout = ids(await award(lean));
    await admin.query(
      "update public.users set membership_tier = 'workouts_nutrition' where id = $1",
      [lean],
    );
    const leanWith = ids(await award(lean));
    record(
      'Without Nutrition in the membership, nutrition achievements are never awarded -- with it, they are',
      !leanWithout.includes('first-bite@1') &&
        Number((await progressOf(lean, 'first-bite')).value) === 1 &&
        leanWith.includes('first-bite@1'),
      JSON.stringify({ leanWithout, leanWith }),
    );

    // An account's awards and progress go with it.
    await admin.query('delete from auth.users where id = $1', [zoned]);
    record(
      "A deleted account's awards and progress go with it",
      (
        await admin.query(
          'select count(*)::int as n from public.achievement_awards where user_id = $1',
          [zoned],
        )
      ).rows[0].n === 0 &&
        (
          await admin.query(
            'select count(*)::int as n from public.achievement_progress where user_id = $1',
            [zoned],
          )
        ).rows[0].n === 0,
    );
  }

  // ---- rule changes never take AP (20261228100000) ----
  {
    const keeper = randomUUID();
    const corrected = randomUUID();
    const returner = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'rc-keeper@test.local'), ($2, 'rc-corrected@test.local'),
         ($3, 'rc-returner@test.local')`,
      [keeper, corrected, returner],
    );
    const exercise = async (owner, name) =>
      (
        await admin.query(
          "insert into public.exercises (name, muscle_group, created_by, measurement_type) values ($1, 'chest', $2, 'weight_reps') returning id",
          [name, owner],
        )
      ).rows[0].id;
    // A finished workout at `at` (ISO) with sets of [weight, reps] on one exercise; its set ids.
    const workout = async (owner, exerciseId, at, sets) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at)
           values ($1, 'RC Check', $2, $2) returning id`,
          [owner, at],
        )
      ).rows[0].id;
      const we = (
        await admin.query(
          'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, 1) returning id',
          [w, exerciseId],
        )
      ).rows[0].id;
      const setIds = [];
      for (const [index, [weight, reps]] of sets.entries()) {
        setIds.push(
          (
            await admin.query(
              'insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at) values ($1, $2, $3, $4, $5) returning id',
              [we, index + 1, weight, reps, at],
            )
          ).rows[0].id,
        );
      }
      return { id: w, setIds };
    };
    const award = (user) =>
      asUserCommitted(
        user,
        async (c) => (await c.query("select * from public.award_my_achievements('UTC')")).rows,
      );
    const held = async (user) =>
      (
        await admin.query(
          `select achievement_id || '@' || level as id, awarded_at from public.achievement_awards
           where user_id = $1 and achievement_id in ('first-pr', 'record-breaker')
           order by achievement_id, level`,
          [user],
        )
      ).rows;
    const changedAt = (
      await admin.query(
        "select changed_at from public.achievement_rule_changes where achievement_id = 'first-pr'",
      )
    ).rows[0]?.changed_at;
    record(
      'The 1RM-only PR rule is a rule change for First PR and Record Breaker, from the old PR count',
      changedAt !== undefined &&
        (
          await admin.query(
            "select array_agg(achievement_id order by achievement_id) as ids, bool_and(old_metric = 'prs_with_rep_records') as old from public.achievement_rule_changes",
          )
        ).rows[0].old === true,
    );

    // Earned under the old rule: a set of five was a PR then, though no single is now.
    const press = await exercise(keeper, 'RC Press');
    const kept = await workout(keeper, press, '2026-11-01T10:00:00Z', [[100, 5]]);
    await admin.query(
      `insert into public.achievement_awards (user_id, achievement_id, level, ap, awarded_at)
       values ($1, 'first-pr', 1, 20, $2::timestamptz - interval '1 day')`,
      [keeper, changedAt],
    );
    await award(keeper);
    record(
      'A level earned under the old PR rule stays while that rule still reaches it',
      (await held(keeper)).some((a) => a.id === 'first-pr@1'),
      JSON.stringify(await held(keeper)),
    );
    const audit = (await admin.query('select * from public.audit_achievements($1)', [keeper])).rows;
    record(
      "Support's audit says it's still reached",
      audit.some((a) => a.achievement_id === 'first-pr' && a.still_reached === true),
      JSON.stringify(audit),
    );
    // What's logged still decides: delete the workout behind it, and it goes.
    await admin.query('update public.workouts set deleted_at = now() where id = $1', [kept.id]);
    await award(keeper);
    record(
      'Deleting the workout behind it still takes it back, with its AP',
      !(await held(keeper)).some((a) => a.id === 'first-pr@1'),
      JSON.stringify(await held(keeper)),
    );

    // Earned under today's rule: a single, corrected to two reps, leaves no 1RM -- and a level
    // awarded since the change answers to today's rule alone.
    const bench = await exercise(corrected, 'RC Bench');
    const single = await workout(corrected, bench, '2026-11-02T10:00:00Z', [[120, 1]]);
    const firstAward = (await award(corrected)).map((r) => `${r.achievement_id}@${r.level}`);
    await admin.query('update public.sets set reps = 2 where id = $1', [single.setIds[0]]);
    await award(corrected);
    record(
      "A level earned under today's rule follows it: a single corrected to two takes First PR back",
      firstAward.includes('first-pr@1') &&
        !(await held(corrected)).some((a) => a.id === 'first-pr@1'),
      JSON.stringify(firstAward),
    );

    // Giving back what the change took: five rep records before the cut-off (Record Breaker's
    // first level, and First PR), five more after it, which don't count.
    const row = await exercise(returner, 'RC Row');
    const curl = await exercise(returner, 'RC Curl');
    await workout(returner, row, '2026-11-01T10:00:00Z', [
      [100, 5],
      [95, 6],
      [90, 7],
      [85, 8],
      [80, 9],
    ]);
    await workout(returner, curl, '2026-11-20T10:00:00Z', [
      [30, 5],
      [28, 6],
      [26, 7],
      [24, 8],
      [22, 9],
    ]);
    await admin.query(
      "update public.users set achievements_seen_at = '2026-11-05T00:00:00Z' where id = $1",
      [returner],
    );
    // In a transaction rolled back after, so no other block's people are given anything.
    await admin.query('begin');
    try {
      const restored = (
        await admin.query(
          "select public.restore_levels_lost_to_rule_changes('2026-11-10T00:00:00Z') as n",
        )
      ).rows[0].n;
      const back = await held(returner);
      record(
        'Levels a rule change took are given back: those the old rule reached before the cut-off',
        restored > 0 &&
          back.map((a) => a.id).join(',') === 'first-pr@1,record-breaker@1' &&
          back.every((a) => new Date(a.awarded_at) < new Date('2026-11-05T00:00:00Z')),
        JSON.stringify(back),
      );
      const again = (
        await admin.query(
          "select public.restore_levels_lost_to_rule_changes('2026-11-10T00:00:00Z') as n",
        )
      ).rows[0].n;
      record('Giving them back twice gives nothing more', again === 0);
      const progress = (
        await admin.query(
          "select level from public.achievement_progress where user_id = $1 and achievement_id = 'record-breaker'",
          [returner],
        )
      ).rows[0];
      record(
        'No progress row is made by it (the next award run writes one)',
        progress === undefined || progress.level >= 1,
        JSON.stringify(progress),
      );
    } finally {
      await admin.query('rollback');
    }
  }

  // ---- a person's workout figures for their Stats tab (20261229100000) ----
  {
    const lifter = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'tf-lifter@test.local')", [
      lifter,
    ]);
    const exercise = async (name, muscle, type) =>
      (
        await admin.query(
          'insert into public.exercises (name, muscle_group, created_by, measurement_type) values ($1, $2, $3, $4) returning id',
          [name, muscle, lifter, type],
        )
      ).rows[0].id;
    const press = await exercise('TF Press', 'chest', 'weight_reps');
    const crunch = await exercise('TF Crunch', 'core', 'bodyweight');
    const plank = await exercise('TF Plank', 'core', 'timed');
    const zone = 'America/Toronto';
    // This week's Monday in their zone, an hour in.
    const weekStart = (
      await admin.query(
        "select (date_trunc('week', now() at time zone $1) + interval '1 hour') at time zone $1 as at",
        [zone],
      )
    ).rows[0].at.toISOString();
    const plus = (iso, minutes) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();
    // A finished workout from `at` for `minutes`, its sets [exercise, weight, reps, seconds, mark].
    const workout = async (at, minutes, sets, { deleted = false } = {}) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, deleted_at)
           values ($1, 'TF', $2, $3, $4) returning id`,
          [lifter, at, plus(at, minutes), deleted ? at : null],
        )
      ).rows[0].id;
      for (const [index, [exerciseId, weight, reps, seconds, mark, doneAt]] of sets.entries()) {
        const we = (
          await admin.query(
            'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, $3) returning id',
            [w, exerciseId, index + 1],
          )
        ).rows[0].id;
        await admin.query(
          `insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, duration_seconds,
             completed_at, is_warmup, is_drop) values ($1, 1, $2, $3, $4, $5, $6, $7)`,
          [we, weight, reps, seconds, doneAt ?? at, mark === 'warmup', mark === 'drop'],
        );
      }
      return w;
    };
    // This week: a warm-up (counts for nothing), a set of five, a drop under it (volume only), a
    // crunch and a plank -- three sets, 100x5 + 80x8 = 1,140 kg, an hour.
    await workout(weekStart, 60, [
      [press, 100, 5, null, 'warmup'],
      [press, 100, 5, null],
      [press, 80, 8, null, 'drop'],
      [crunch, null, 20, null],
      [plank, null, null, 60],
    ]);
    // Weeks ago: three presses, 45 minutes.
    await workout('2026-10-01T10:00:00Z', 45, [
      [press, 90, 5, null],
      [press, 90, 5, null],
      [press, 90, 5, null],
    ]);
    // With cardio: two presses five minutes apart in a 48-minute workout, and an hour's treadmill.
    const withCardio = await workout('2026-10-05T10:00:00Z', 48, [
      [press, 90, 5, null, null, '2026-10-05T10:05:00Z'],
      [press, 90, 5, null, null, '2026-10-05T10:10:00Z'],
    ]);
    await admin.query(
      "insert into public.workout_cardio (workout_id, user_id, activity, duration_seconds) values ($1, $2, 'treadmill', 3600)",
      [withCardio, lifter],
    );
    // Deleted: nothing of it counts.
    await workout('2026-10-08T10:00:00Z', 30, [[press, 200, 5, null]], { deleted: true });

    const figures = (
      await admin.query('select public.person_training_figures($1, false, $2) as f', [lifter, zone])
    ).rows[0].f;
    record(
      "This week's workouts, sets (no warm-up or drop) and volume (the drop's in it), in their zone",
      figures.this_week_workouts === 1 &&
        figures.this_week_sets === 3 &&
        Number(figures.this_week_volume_kg) === 1140,
      JSON.stringify(figures),
    );
    record(
      'All-time sets, and start-to-finish minutes for the workouts without cardio',
      figures.total_sets === 8 && Number(figures.plain_minutes) === 105,
      JSON.stringify(figures),
    );
    const cardio = figures.cardio_workouts;
    record(
      "A workout with cardio is handed over whole for the API's time rule",
      cardio.length === 1 &&
        Number(cardio[0].cardio_seconds) === 3600 &&
        cardio[0].has_strength === true &&
        cardio[0].set_times.length === 2,
      JSON.stringify(cardio),
    );
    record(
      "Most-trained muscle groups: each set its exercise's own, the most first",
      figures.muscle_groups.map((m) => `${m.group}:${m.sets}`).join(',') === 'chest:6,core:2',
      JSON.stringify(figures.muscle_groups),
    );
    record(
      'Their busiest month, named, in their own zone -- a deleted workout never counts (20261231100000)',
      figures.best_month?.month === '2026-10' && figures.best_month?.workouts === 2,
      JSON.stringify(figures.best_month),
    );
    // A tie goes to the latest month: two in August, two in September.
    const tie = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'tf-tie@test.local')", [tie]);
    for (const at of [
      '2026-08-03T15:00:00Z',
      '2026-08-10T15:00:00Z',
      '2026-09-07T15:00:00Z',
      '2026-09-14T15:00:00Z',
    ]) {
      await admin.query(
        `insert into public.workouts (user_id, name, performed_at, completed_at)
         values ($1, 'TF Tie', $2, $2)`,
        [tie, at],
      );
    }
    const tied = (
      await admin.query('select public.person_training_figures($1, false, $2) as f', [tie, zone])
    ).rows[0].f.best_month;
    record(
      'A tie for busiest month goes to the latest',
      tied?.month === '2026-09' && tied?.workouts === 2,
      JSON.stringify(tied),
    );
    const none = (
      await admin.query('select public.person_training_figures($1, false, $2) as f', [
        randomUUID(),
        'Not/AZone',
      ])
    ).rows[0].f;
    record(
      'Someone with nothing logged has all zeros and no lists (an unknown zone reads as UTC)',
      none.this_week_workouts === 0 &&
        none.total_sets === 0 &&
        Number(none.plain_minutes) === 0 &&
        none.cardio_workouts.length === 0 &&
        none.muscle_groups.length === 0 &&
        none.best_month === null,
      JSON.stringify(none),
    );
    await expectThrows(
      asUser(lifter, (c) =>
        c.query('select public.person_training_figures($1, false, $2)', [lifter, zone]),
      ),
      "Nobody signed in reads anyone's figures straight from the database (the API checks first)",
      /permission denied/i,
    );
  }

  // ---- the trophy case: 1RMs typed in Edit Profile (20261230100000) ----
  {
    const owner = randomUUID();
    const stranger = randomUUID();
    await admin.query(
      "insert into auth.users (id, email) values ($1, 'tc-owner@test.local'), ($2, 'tc-stranger@test.local')",
      [owner, stranger],
    );
    const lifts = async (user) =>
      (
        await admin.query(
          'select lift, weight_kg::float as kg from public.profile_trophy_lifts where user_id = $1 order by lift',
          [user],
        )
      ).rows;

    await asUserCommitted(owner, (c) =>
      c.query(
        "insert into public.profile_trophy_lifts (user_id, lift, weight_kg) values ($1, 'bench', 140), ($1, 'deadlift', 250)",
        [owner],
      ),
    );
    record(
      'Someone types their own 1RMs, any of the three',
      JSON.stringify(await lifts(owner)) ===
        JSON.stringify([
          { lift: 'bench', kg: 140 },
          { lift: 'deadlift', kg: 250 },
        ]),
      JSON.stringify(await lifts(owner)),
    );
    const before = (
      await admin.query(
        "select updated_at from public.profile_trophy_lifts where user_id = $1 and lift = 'bench'",
        [owner],
      )
    ).rows[0].updated_at;
    await asUserCommitted(owner, (c) =>
      c.query(
        "update public.profile_trophy_lifts set weight_kg = 142.5, updated_at = '2000-01-01' where user_id = $1 and lift = 'bench'",
        [owner],
      ),
    );
    const bench = (
      await admin.query(
        "select weight_kg::float as kg, updated_at from public.profile_trophy_lifts where user_id = $1 and lift = 'bench'",
        [owner],
      )
    ).rows[0];
    record(
      'Changing one keeps when it was changed, by the database',
      bench.kg === 142.5 && bench.updated_at >= before,
      JSON.stringify(bench),
    );
    await asUserCommitted(owner, (c) =>
      c.query("delete from public.profile_trophy_lifts where user_id = $1 and lift = 'deadlift'", [
        owner,
      ]),
    );
    record(
      'Emptying one takes it off',
      (await lifts(owner)).map((l) => l.lift).join(',') === 'bench',
    );

    record(
      "Nobody else reads them straight from the database (the API shows them where it's allowed)",
      (
        await asUser(stranger, (c) =>
          c.query('select * from public.profile_trophy_lifts where user_id = $1', [owner]),
        )
      ).rows.length === 0,
    );
    await expectThrows(
      asUser(stranger, (c) =>
        c.query(
          "insert into public.profile_trophy_lifts (user_id, lift, weight_kg) values ($1, 'squat', 300)",
          [owner],
        ),
      ),
      'Nobody types into anyone else’s trophy case',
      RLS_ERROR,
    );
    await asUserCommitted(stranger, (c) =>
      c.query('update public.profile_trophy_lifts set weight_kg = 1 where user_id = $1', [owner]),
    );
    await asUserCommitted(stranger, (c) =>
      c.query('delete from public.profile_trophy_lifts where user_id = $1', [owner]),
    );
    record(
      'Nor changes or empties it',
      JSON.stringify(await lifts(owner)) === JSON.stringify([{ lift: 'bench', kg: 142.5 }]),
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query(
          "insert into public.profile_trophy_lifts (user_id, lift, weight_kg) values ($1, 'curl', 50)",
          [owner],
        ),
      ),
      'Only the squat, bench and deadlift',
      /check constraint/i,
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query(
          "insert into public.profile_trophy_lifts (user_id, lift, weight_kg) values ($1, 'squat', 0)",
          [owner],
        ),
      ),
      'A 1RM is more than nothing',
      /check constraint/i,
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query(
          "insert into public.profile_trophy_lifts (user_id, lift, weight_kg) values ($1, 'squat', 701)",
          [owner],
        ),
      ),
      'And never past 700 kg',
      /check constraint/i,
    );
    await expectThrows(
      (async () => {
        const c = connect();
        await c.connect();
        try {
          await c.query('begin');
          await c.query('set local role anon');
          await c.query('select * from public.profile_trophy_lifts');
        } finally {
          await c.query('rollback').catch(() => {});
          await c.end();
        }
      })(),
      'Signed out, nothing is read',
      /permission denied/i,
    );

    // Account deletion ends with the auth user going (the API, after delete_account).
    await admin.query('delete from auth.users where id = $1', [owner]);
    record('Deleting an account deletes its trophy case', (await lifts(owner)).length === 0);
  }

  // ---- the Creator badge (20270117100000) ----
  {
    const creator = randomUUID();
    const someone = randomUUID();
    const isCreator = async (user) =>
      (await admin.query('select creator from public.users where id = $1', [user])).rows[0]
        ?.creator;
    await admin.query("insert into auth.users (id, email) values ($1, 'cr-maker@test.local')", [
      creator,
    ]);
    await admin.query("insert into auth.users (id, email) values ($1, 'cr-someone@test.local')", [
      someone,
    ]);
    record('A new account is never the creator', (await isCreator(someone)) === false);

    await asUserCommitted(someone, (c) =>
      c.query('update public.users set creator = true, bio = $2 where id = $1', [
        someone,
        'Made it.',
      ]),
    );
    const own = (
      await admin.query('select creator, bio from public.users where id = $1', [someone])
    ).rows[0];
    record(
      'Nobody gives themselves the Creator badge -- the rest of their update still saves',
      own.creator === false && own.bio === 'Made it.',
      JSON.stringify(own),
    );

    // Only the server gives it, and the one who has it can't take it off by their own update.
    await admin.query('update public.users set creator = true where id = $1', [creator]);
    await asUserCommitted(creator, (c) =>
      c.query('update public.users set creator = false where id = $1', [creator]),
    );
    record('The server gives it, and it stays', (await isCreator(creator)) === true);
  }

  // ---- the Beta Tester badge (20270101100000) ----
  {
    const early = randomUUID();
    const late = randomUUID();
    const badge = async (user) =>
      (await admin.query('select beta_tester from public.users where id = $1', [user])).rows[0]
        ?.beta_tester;
    await admin.query("insert into auth.users (id, email) values ($1, 'bt-early@test.local')", [
      early,
    ]);
    record(
      'An account made while the beta is open is a beta tester',
      (await badge(early)) === true,
    );

    await asUserCommitted(early, (c) =>
      c.query('update public.users set beta_tester = false, bio = $2 where id = $1', [
        early,
        'Still here.',
      ]),
    );
    const own = (
      await admin.query('select beta_tester, bio from public.users where id = $1', [early])
    ).rows[0];
    record(
      'Nobody takes their own badge off -- the rest of their update still saves',
      own.beta_tester === true && own.bio === 'Still here.',
      JSON.stringify(own),
    );

    // Released: the switch goes off.
    await admin.query("update public.app_flags set enabled = false where key = 'beta_open'");
    try {
      await admin.query("insert into auth.users (id, email) values ($1, 'bt-late@test.local')", [
        late,
      ]);
      record('An account made after release never gets it', (await badge(late)) === false);
      await asUserCommitted(late, (c) =>
        c.query('update public.users set beta_tester = true where id = $1', [late]),
      );
      record('Nor can it give itself one', (await badge(late)) === false);
      record('Those who had it keep it', (await badge(early)) === true);
    } finally {
      await admin.query("update public.app_flags set enabled = true where key = 'beta_open'");
    }

    record(
      'The switch is the server’s alone',
      (
        await asUser(early, (c) =>
          c
            .query('select * from public.app_flags')
            .then(() => 'read')
            .catch((err) => err.message),
        )
      ).includes('permission denied'),
    );
  }

  // ---- the friends leaderboard's figures (20270102100000) ----
  {
    const viewer = randomUUID();
    const friend = randomUUID();
    const quiet = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values
         ($1, 'lb-viewer@test.local'), ($2, 'lb-friend@test.local'), ($3, 'lb-quiet@test.local')`,
      [viewer, friend, quiet],
    );
    await admin.query('update public.users set show_rank = false where id = $1', [quiet]);
    const zone = 'America/Toronto';
    const monthStart = (
      await admin.query("select date_trunc('month', now() at time zone $1) at time zone $1 as at", [
        zone,
      ])
    ).rows[0].at;
    const thisMonth = new Date(monthStart.getTime() + 60_000).toISOString();
    const lastMonth = new Date(monthStart.getTime() - 24 * 3600_000).toISOString();
    const exercise = async (owner, muscle) =>
      (
        await admin.query(
          "insert into public.exercises (name, muscle_group, created_by, measurement_type) values ('LB Lift', $1, $2, 'weight_reps') returning id",
          [muscle, owner],
        )
      ).rows[0].id;
    // A finished workout at `at`, its sets [exercise, weight, reps, mark].
    const workout = async (owner, at, sets, { deleted = false, loggedBy = null } = {}) => {
      const w = (
        await admin.query(
          `insert into public.workouts (user_id, name, performed_at, completed_at, deleted_at, logged_by)
           values ($1, 'LB', $2, $2, $3, $4) returning id`,
          [owner, at, deleted ? at : null, loggedBy],
        )
      ).rows[0].id;
      for (const [index, [exerciseId, weight, reps, mark]] of sets.entries()) {
        const we = (
          await admin.query(
            'insert into public.workout_exercises (workout_id, exercise_id, order_index) values ($1, $2, $3) returning id',
            [w, exerciseId, index + 1],
          )
        ).rows[0].id;
        await admin.query(
          `insert into public.sets (workout_exercise_id, set_index, weight_kg, reps, completed_at, is_warmup, is_drop)
           values ($1, 1, $2, $3, $4, $5, $6)`,
          [we, weight, reps, at, mark === 'warmup', mark === 'drop'],
        );
      }
    };
    const fChest = await exercise(friend, 'chest');
    const fLegs = await exercise(friend, 'quadriceps');
    const vChest = await exercise(viewer, 'chest');
    // The friend: this month a warm-up, a set, a drop and a squat; last month two sets.
    await workout(friend, thisMonth, [
      [fChest, 60, 10, 'warmup'],
      [fChest, 100, 5],
      [fChest, 80, 8, 'drop'],
      [fLegs, 140, 5],
    ]);
    await workout(friend, lastMonth, [
      [fChest, 90, 5],
      [fChest, 90, 5],
    ]);
    await workout(friend, thisMonth, [[fChest, 500, 5]], { deleted: true });
    // The viewer: one set this month.
    await workout(viewer, thisMonth, [[vChest, 60, 10]]);
    await admin.query(
      "insert into public.achievement_awards (user_id, achievement_id, level, ap) values ($1, 'first-steps', 1, 25)",
      [friend],
    );

    const board = async (metric, thisMonthOnly, muscle = null) =>
      Object.fromEntries(
        (
          await admin.query(
            'select user_id, value::float as value, shows_rank from public.leaderboard_figures($1, $2, $3, $4, $5, $6)',
            [[viewer, friend, quiet, friend], viewer, metric, thisMonthOnly, zone, muscle],
          )
        ).rows.map((r) => [r.user_id, r]),
      );
    const all = await board('sets', false);
    record(
      'Everyone handed over comes back once, with nothing logged as 0',
      Object.keys(all).length === 3 && all[quiet].value === 0,
      JSON.stringify(all),
    );
    record(
      'Sets: working sets only -- no warm-up, no drop, nothing deleted',
      all[friend].value === 4 && all[viewer].value === 1,
      JSON.stringify(all),
    );
    const month = await board('sets', true);
    record(
      "This month: the viewer's calendar month",
      month[friend].value === 2 && month[viewer].value === 1,
      JSON.stringify(month),
    );
    const volume = await board('volume', true);
    record(
      "Weight lifted: weight x reps, a drop's included, a warm-up's never",
      volume[friend].value === 100 * 5 + 80 * 8 + 140 * 5 && volume[viewer].value === 600,
      JSON.stringify(volume),
    );
    const workouts = await board('workouts', false);
    record(
      'Workouts: finished and not deleted',
      workouts[friend].value === 2 && workouts[viewer].value === 1,
      JSON.stringify(workouts),
    );
    const chest = await board('muscle', false, 'chest');
    const legs = await board('muscle', true, 'quadriceps');
    record(
      "One muscle group: its exercises' own working sets",
      chest[friend].value === 3 && chest[viewer].value === 1 && legs[friend].value === 1,
      JSON.stringify({ chest, legs }),
    );
    const ap = await board('ap', false);
    record(
      'Rank: lifetime AP, with whether each shows their rank',
      ap[friend].value === 25 &&
        ap[viewer].value === 0 &&
        ap[quiet].shows_rank === false &&
        ap[friend].shows_rank === true,
      JSON.stringify(ap),
    );
    // A trainer's logging for someone is theirs like any other (20270103100000).
    await workout(friend, thisMonth, [[fChest, 70, 6]], { loggedBy: quiet });
    const coachedWorkouts = await board('workouts', true);
    const coachedSets = await board('sets', true);
    record(
      "A trainer's logging for someone counts on their board like their own",
      coachedWorkouts[friend].value === 2 && coachedSets[friend].value === 3,
      JSON.stringify({ coachedWorkouts, coachedSets }),
    );
    // This month's start is worked out once a board, never once a workout (20270105100000): each
    // time zone lookup reads every zone Postgres knows, so a board of real training never loaded.
    const zoneCalls = async () => {
      await admin.query('select pg_stat_force_next_flush()');
      const res = await admin.query(
        "select coalesce(sum(calls), 0)::int as calls from pg_stat_user_functions where schemaname = 'public' and funcname = 'achievement_zone'",
      );
      return res.rows[0].calls;
    };
    await admin.query("set track_functions = 'all'");
    const callsBefore = await zoneCalls();
    await board('volume', true);
    const callsDuring = (await zoneCalls()) - callsBefore;
    await admin.query('reset track_functions');
    record(
      "This month's start is worked out once a board, not once a workout",
      callsDuring === 1,
      `achievement_zone called ${callsDuring} times`,
    );
    await expectThrows(
      asUser(viewer, (c) =>
        c.query('select * from public.leaderboard_figures($1, $2, $3, false, $4, null)', [
          [viewer],
          viewer,
          'sets',
          zone,
        ]),
      ),
      'Only the API reads the board (it decides who is on it)',
      /permission denied/i,
    );
  }

  // ---- rank rewards: the highest rank reached and a title (20270104100000) ----
  {
    const climber = randomUUID();
    const stranger = randomUUID();
    await admin.query(
      `insert into auth.users (id, email) values ($1, 'rr-climber@test.local'), ($2, 'rr-stranger@test.local')`,
      [climber, stranger],
    );
    const peak = async (user) =>
      (await admin.query('select peak_ap from public.rank_peaks where user_id = $1', [user]))
        .rows[0]?.peak_ap ?? null;
    const award = (achievement, level, ap) =>
      admin.query(
        'insert into public.achievement_awards (user_id, achievement_id, level, ap) values ($1, $2, $3, $4)',
        [climber, achievement, level, ap],
      );
    record('Nothing earned, no peak yet', (await peak(climber)) === null);
    await award('first-steps', 1, 25);
    await award('first-bite', 1, 25);
    record('An award raises the peak to their lifetime AP', (await peak(climber)) === 50);
    await admin.query(
      "delete from public.achievement_awards where user_id = $1 and achievement_id = 'first-bite'",
      [climber],
    );
    record('A level taken back never lowers it', (await peak(climber)) === 50);
    await award('first-bite', 1, 25);
    record('Only a new high raises it again', (await peak(climber)) === 50);

    const ownRows = await asUser(climber, (c) =>
      c.query('select user_id from public.rank_peaks').then((r) => r.rows),
    );
    record(
      'Each person reads only their own peak',
      ownRows.length === 1 && ownRows[0].user_id === climber,
      JSON.stringify(ownRows),
    );
    await expectThrows(
      asUser(climber, (c) =>
        c.query('update public.rank_peaks set peak_ap = 99999 where user_id = $1', [climber]),
      ),
      'Nobody raises their own peak',
      /permission denied/i,
    );

    const title = async (user) =>
      (await admin.query('select profile_title from public.users where id = $1', [user])).rows[0]
        ?.profile_title ?? null;
    await asUserCommitted(climber, (c) =>
      c.query("update public.users set profile_title = 'first-steps' where id = $1", [climber]),
    );
    record('An achievement earned can be their title', (await title(climber)) === 'first-steps');
    await expectThrows(
      asUser(climber, (c) =>
        c.query("update public.users set profile_title = 'iron-regular' where id = $1", [climber]),
      ),
      'Never one they have not earned',
      /achievement you have earned/i,
    );
    await expectThrows(
      asUser(climber, (c) =>
        c.query("update public.users set profile_title = 'first-bite' where id = $1", [climber]),
      ),
      'Nor a private (nutrition) one',
      /achievement you have earned/i,
    );
    await expectThrows(
      admin.query("update public.users set profile_title = 'first-steps' where id = $1", [
        stranger,
      ]),
      "Nor someone else's",
      /achievement you have earned/i,
    );
    await admin.query(
      "delete from public.achievement_awards where user_id = $1 and achievement_id = 'first-steps'",
      [climber],
    );
    record('Taken back, the title goes with it', (await title(climber)) === null);
    record('And the peak stays', (await peak(climber)) === 50);

    await admin.query('delete from auth.users where id = $1', [climber]);
    record('Deleting an account deletes its peak', (await peak(climber)) === null);
  }

  // ---- the built-in library (20261128100000, completed by 20261129100000) ----
  {
    const builtins = (
      await admin.query(
        `select id, name, slug, equipment, muscle_group::text as muscle, is_active,
                secondary_muscle_groups::text[] as secondary, movement_pattern, instructions,
                setup_steps, execution_steps, common_mistakes, search_aliases,
                attachment, grip, pulley_position, load_type
         from public.exercises where created_by is null`,
      )
    ).rows;
    const active = builtins.filter((r) => r.is_active);
    const count = (equipment) => active.filter((r) => r.equipment === equipment && r.slug).length;
    // What the catalogue (supabase/catalog) says the library is: every exercise but the retired.
    const catalogue = (
      await Promise.all(
        [
          'dumbbell',
          'barbell',
          'bodyweight',
          'cable',
          'machine',
          'smith',
          'kettlebell',
          'accessories',
        ].map(
          async (file) =>
            (await import(pathToFileURL(join(__dirname, '..', 'catalog', `${file}.mjs`)).href))
              .default,
        ),
      )
    ).flat();
    const expected = {};
    for (const ex of catalogue.filter((e) => !e.retired)) {
      expected[ex.equipment] = (expected[ex.equipment] ?? 0) + 1;
    }
    const counts = Object.fromEntries(Object.keys(expected).map((e) => [e, count(e)]));
    record(
      `The library has the catalogue's ${catalogue.filter((e) => !e.retired).length} built-ins, each active, by equipment`,
      JSON.stringify(counts) === JSON.stringify(expected) &&
        active.filter((r) => r.slug).length === catalogue.filter((e) => !e.retired).length,
      JSON.stringify({ counts, expected }),
    );
    const retiredSlugs = catalogue.filter((e) => e.retired).map((e) => e.slug);
    const retiredRows = builtins.filter((r) => retiredSlugs.includes(r.slug));
    record(
      'A retired built-in is hidden, never deleted: its row keeps its slug and guide for any workout that logged it',
      retiredRows.length === retiredSlugs.length &&
        retiredRows.every((r) => !r.is_active && r.instructions && r.execution_steps.length > 0),
      retiredSlugs.join(', '),
    );
    const unguided = active.filter(
      (r) =>
        !r.slug ||
        !r.instructions ||
        r.setup_steps.length === 0 ||
        r.execution_steps.length === 0 ||
        r.common_mistakes.length === 0 ||
        !r.movement_pattern,
    );
    record(
      'Every active built-in has a slug, a movement pattern and a full guide',
      unguided.length === 0,
      unguided.map((r) => r.name).join(', '),
    );
    record(
      'No built-in lists its own muscle group among the ones it also works',
      builtins.every((r) => !r.secondary.includes(r.muscle)),
    );
    const renamed = {
      Deadlift: 'Barbell Deadlift',
      'Bulgarian Split Squat': 'Dumbbell Bulgarian Split Squat',
      'Hip Thrust': 'Barbell Hip Thrust',
    };
    const byName = new Map(builtins.map((r) => [r.name, r]));
    record(
      'Built-ins renamed to say their equipment keep their old name as a search alias, and the old name is gone',
      Object.entries(renamed).every(
        ([old, now]) => !byName.has(old) && byName.get(now)?.search_aliases.includes(old),
      ),
    );
    const bulgarian = byName.get('Dumbbell Bulgarian Split Squat');
    record(
      'A renamed built-in keeps its muscle group and sides',
      bulgarian?.muscle === 'quadriceps' &&
        (
          await admin.query(
            'select movement_type::text, logging_style::text from public.exercises where id = $1',
            [bulgarian.id],
          )
        ).rows[0].logging_style === 'alternating',
    );
    // The machine and cable built-ins hidden when the library was free weights only are back, each
    // its own row still (so everything logged against it), named for its standard setup.
    const backAgain = {
      'Lat Pulldown': 'Lat Pulldown — Wide-Grip Straight Bar',
      'Seated Cable Row': 'Seated Cable Row — Close-Grip V-Handle',
      'Cable Triceps Pushdown': 'Cable Triceps Pushdown — Straight Bar',
      'Leg Press': 'Leg Press',
      'Cable Kickback': 'Cable Glute Kickback',
      'Leg Extension': 'Leg Extension',
    };
    record(
      'The machine and cable built-ins hidden before are back under their standard setup, the old name a search alias',
      Object.entries(backAgain).every(([old, now]) => {
        const row = byName.get(now);
        return (
          row?.is_active &&
          row.slug &&
          (old === now || (!byName.has(old) && row.search_aliases.includes(old)))
        );
      }),
    );
    const kickback = byName.get('Cable Glute Kickback');
    record(
      'A machine or cable built-in that was in use keeps its muscle group, weight and reps, and both sides together',
      kickback?.muscle === 'glutes' &&
        (
          await admin.query(
            'select measurement_type::text as m, movement_type::text as mv from public.exercises where id = $1',
            [kickback.id],
          )
        ).rows[0].mv === 'bilateral',
    );
    const vRow = byName.get('Seated Cable Row — Close-Grip V-Handle');
    const ropeRow = byName.get('Seated Cable Row — Rope Attachment');
    record(
      'Each cable attachment is its own built-in, saying what is clipped on, how it is held and where the pulley is',
      vRow?.equipment === 'cable' &&
        vRow.attachment === 'V-handle' &&
        vRow.pulley_position === 'low' &&
        ropeRow?.attachment === 'Rope' &&
        ropeRow.id !== vRow.id &&
        byName.get('Lat Pulldown — Wide-Grip Straight Bar')?.pulley_position === 'high',
    );
    record(
      'Machines say how they are loaded: a weight stack or plates',
      byName.get('Machine Chest Press')?.load_type === 'single_stack' &&
        byName.get('Plate-Loaded Chest Press')?.load_type === 'plate_loaded' &&
        byName.get('Smith Machine Squat')?.load_type === 'plate_loaded',
    );
    // Named simply where the drawing shows the detail, found again by slug, history and all.
    const slugOf = (name) => byName.get(name)?.slug;
    record(
      'Built-ins are named simply where the drawing shows the detail, each still its own row',
      slugOf('Leg Press') === 'pl-leg-press' &&
        slugOf('Pec Deck') === 'mc-pec-deck' &&
        slugOf('Dumbbell Curl') === 'db-curl' &&
        slugOf('Cable Face Pull') === 'cb-face-pull' &&
        slugOf('Seated Cable Row — Close-Grip V-Handle') === 'cb-seated-row-v-handle' &&
        ['45-Degree Leg Press', 'Pec Deck Machine', 'Standing Dumbbell Bicep Curl'].every(
          (n) => !byName.has(n),
        ) &&
        byName.get('Dumbbell Curl')?.search_aliases.includes('standing dumbbell bicep curl'),
    );
    record(
      'No two active built-ins share a name',
      new Set(active.map((r) => r.name.toLowerCase())).size === active.length,
    );
    // Applying the library migration again changes nothing: no row is added, renamed or rewritten.
    const snapshot = async () =>
      (
        await admin.query(
          `select md5(string_agg(row(id, name, slug, equipment, attachment, grip, pulley_position, load_type,
                                     search_aliases, is_active)::text, '|' order by id)) as h,
                  count(*)::int as n
           from public.exercises where created_by is null`,
        )
      ).rows[0];
    const before = await snapshot();
    await admin.query(readFileSync(join(migrationsDir, libraryMigration), 'utf8'));
    const after = await snapshot();
    record(
      'The library migration can run again without changing anything',
      before.h === after.h && before.n === after.n,
      JSON.stringify({ before, after }),
    );
    const guideAsUser = await asUser(userA, (c) =>
      c.query("select slug, execution_steps from public.exercises where slug = 'db-bench-press'"),
    );
    record(
      "Anyone signed in can read a built-in's guide",
      guideAsUser.rows.length === 1 && guideAsUser.rows[0].execution_steps.length > 0,
    );
    let slugRefused = false;
    try {
      await asUser(userA, (c) =>
        c.query(
          "insert into public.exercises (created_by, name, muscle_group, slug) values ($1, 'My Press', 'chest', 'my-press')",
          [userA],
        ),
      );
    } catch (err) {
      slugRefused = /exercises_slug_builtin_only/.test(String(err.message));
    }
    record("A person's own exercise can never take a slug", slugRefused);
    let patternRefused = false;
    try {
      await admin.query(
        "update public.exercises set movement_pattern = 'juggling' where slug = 'db-bench-press'",
      );
    } catch (err) {
      patternRefused = /exercises_movement_pattern_known/.test(String(err.message));
    }
    record('Only known movement patterns are accepted', patternRefused);
  }

  console.log('\nRunning public and private profile tests...\n');
  {
    const [owner, fan, early, later] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6),($7,$8)', [
      owner,
      'owner@test.local',
      fan,
      'fan@test.local',
      early,
      'early@test.local',
      later,
      'later@test.local',
    ]);
    const visibility = async (id) =>
      (await admin.query('select profile_visibility from public.users where id = $1', [id])).rows[0]
        .profile_visibility;
    const statusOf = async (follower, followee) =>
      (
        await admin.query(
          'select status from public.follows where follower_id = $1 and followee_id = $2',
          [follower, followee],
        )
      ).rows[0]?.status ?? null;
    record('A profile starts private', (await visibility(owner)) === 'private');

    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'pending')",
      [early, owner],
    );
    record(
      'Following a private profile waits for its owner',
      (await statusOf(early, owner)) === 'pending',
    );

    await admin.query("update public.users set profile_visibility = 'public' where id = $1", [
      owner,
    ]);
    record(
      'Going public accepts the requests waiting',
      (await statusOf(early, owner)) === 'accepted' &&
        (
          await admin.query(
            'select responded_at from public.follows where follower_id = $1 and followee_id = $2',
            [early, owner],
          )
        ).rows[0].responded_at !== null,
    );
    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'pending')",
      [fan, owner],
    );
    record(
      'Following a public profile is accepted at once',
      (await statusOf(fan, owner)) === 'accepted',
    );

    await admin.query("update public.users set profile_visibility = 'private' where id = $1", [
      owner,
    ]);
    record(
      'Going private again keeps everyone already following',
      (await statusOf(early, owner)) === 'accepted' && (await statusOf(fan, owner)) === 'accepted',
    );
    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'pending')",
      [later, owner],
    );
    record(
      'A new follower of a private profile waits again',
      (await statusOf(later, owner)) === 'pending',
    );
    // Someone else's change of mind never touches the requests they've sent.
    await admin.query(
      "insert into public.follows (follower_id, followee_id, status) values ($1, $2, 'pending')",
      [owner, later],
    );
    await admin.query("update public.users set profile_visibility = 'public' where id = $1", [
      owner,
    ]);
    record(
      "Going public accepts only requests to you, never the ones you've sent",
      (await statusOf(owner, later)) === 'pending' && (await statusOf(later, owner)) === 'accepted',
    );
    await expectThrows(
      admin.query("update public.users set profile_visibility = 'friends' where id = $1", [owner]),
      'A profile is only ever private or public',
      /users_profile_visibility_check/,
    );
  }

  console.log('\nRunning workout invitation tests...\n');
  {
    const [host, declined, cancelled, waiting] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6),($7,$8)', [
      host,
      'inv-host@test.local',
      declined,
      'inv-declined@test.local',
      cancelled,
      'inv-cancelled@test.local',
      waiting,
      'inv-waiting@test.local',
    ]);
    const group = (
      await admin.query(
        "insert into public.workout_groups (host_id, name) values ($1, 'Invite group') returning id",
        [host],
      )
    ).rows[0].id;
    await admin.query(
      `insert into public.workout_group_members (group_id, user_id, role, status, added_by, invited_at, responded_at)
       values ($1, $2, 'host', 'joined', $2, null, null),
              ($1, $3, 'member', 'declined', $2, now(), now()),
              ($1, $4, 'member', 'cancelled', $2, now(), now()),
              ($1, $5, 'member', 'invited', $2, now(), null)`,
      [group, host, declined, cancelled, waiting],
    );
    const hostsWorkout = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, group_id) values ($1, 'Invite group', now(), $2) returning id",
        [host, group],
      )
    ).rows[0].id;
    const sees = async (userId) =>
      (
        await asUser(userId, (c) =>
          c.query('select id from public.workouts where id = $1', [hostsWorkout]),
        )
      ).rows.length;
    record(
      'A declined or cancelled invite never counts as being in the group',
      (await sees(declined)) === 0 && (await sees(cancelled)) === 0 && (await sees(waiting)) === 0,
    );
    record('The host still reads their own group workout', (await sees(host)) === 1);
    await expectThrows(
      admin.query("update public.workout_group_members set status = 'maybe' where user_id = $1", [
        waiting,
      ]),
      'An invite is only ever invited, joined, left, declined or cancelled',
      /workout_group_members_status_check/,
    );
    record(
      'Workout invites are pushed unless turned off',
      (await admin.query('select notify_group_invites from public.users where id = $1', [waiting]))
        .rows[0].notify_group_invites === true,
    );
  }

  console.log('\nRunning home equipment tests...\n');
  {
    const person = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      person,
      'home@test.local',
    ]);
    const kept = async () =>
      (await admin.query('select home_equipment from public.users where id = $1', [person])).rows[0]
        .home_equipment;
    record('Home equipment starts unanswered', (await kept()).length === 0);
    await admin.query(
      "update public.users set home_equipment = array['adjustable_dumbbells', 'bench', 'pull_up_bar'] where id = $1",
      [person],
    );
    record('Several pieces of home equipment are kept', (await kept()).length === 3);
    await expectThrows(
      admin.query(
        "update public.users set home_equipment = array['bodyweight', 'dumbbells'] where id = $1",
        [person],
      ),
      'No Equipment is an answer on its own',
      /users_home_equipment_check/,
    );
    await expectThrows(
      admin.query("update public.users set home_equipment = array['treadmill'] where id = $1", [
        person,
      ]),
      'Only known home equipment is kept',
      /users_home_equipment_check/,
    );
  }

  console.log('\nRunning workout gym tests...\n');
  {
    const [lifter, coach, mate] = [randomUUID(), randomUUID(), randomUUID()];
    await admin.query('insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6)', [
      lifter,
      'gym-lifter@test.local',
      coach,
      'gym-coach@test.local',
      mate,
      'gym-mate@test.local',
    ]);
    // A trainer of the lifter, and someone in a group workout with them: both can read the
    // lifter's workout itself.
    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status, source) values ($1, $2, 'active', 'managed')",
      [coach, lifter],
    );
    const group = (
      await admin.query(
        "insert into public.workout_groups (host_id, name) values ($1, 'Gym group') returning id",
        [lifter],
      )
    ).rows[0].id;
    await admin.query(
      "insert into public.workout_group_members (group_id, user_id, role, status, added_by) values ($1, $2, 'host', 'joined', $2), ($1, $3, 'member', 'joined', $2)",
      [group, lifter, mate],
    );
    const workout = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, group_id) values ($1, 'Legs', now(), $2) returning id",
        [lifter, group],
      )
    ).rows[0].id;

    await asUserCommitted(lifter, (c) =>
      c.query(
        "insert into public.workout_gyms (workout_id, user_id, name, address, latitude, longitude) values ($1, $2, 'Fit4Less Downtown', '123 Main St', 49.28, -123.12)",
        [workout, lifter],
      ),
    );
    const sees = async (userId) =>
      (
        await asUser(userId, (c) =>
          c.query('select name from public.workout_gyms where workout_id = $1', [workout]),
        )
      ).rows.length;
    record("A workout's gym is its owner's to see", (await sees(lifter)) === 1);
    record(
      'Nobody else sees where someone trained -- not their trainer, nor anyone in the group',
      (await sees(coach)) === 0 && (await sees(mate)) === 0,
    );
    await expectThrows(
      asUser(coach, (c) =>
        c.query(
          "insert into public.workout_gyms (workout_id, user_id, name) values ($1, $2, 'Elsewhere')",
          [workout, coach],
        ),
      ),
      "Nobody puts a gym on someone else's workout",
      /row-level security/,
    );
    await expectThrows(
      asUser(lifter, (c) =>
        c.query('update public.workout_gyms set latitude = null where workout_id = $1', [workout]),
      ),
      "A gym's coordinates are both there or neither",
      /workout_gyms_coordinates_together/,
    );
    // Changing it later rewrites only that workout's gym.
    const second = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at) values ($1, 'Push', now(), now()) returning id",
        [lifter],
      )
    ).rows[0].id;
    await asUserCommitted(lifter, (c) =>
      c.query(
        "insert into public.workout_gyms (workout_id, user_id, name) values ($1, $2, 'Kits Iron')",
        [second, lifter],
      ),
    );
    const first = (
      await admin.query('select name from public.workout_gyms where workout_id = $1', [workout])
    ).rows[0].name;
    record("Another workout's gym never changes an earlier one's", first === 'Fit4Less Downtown');
  }

  // ---- health data (Phase 2 of the Health & Wearables brief) ----
  {
    const owner = randomUUID();
    const stranger = randomUUID();
    const coach = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2), ($3, $4), ($5, $6)', [
      owner,
      'health-owner@test.local',
      stranger,
      'health-stranger@test.local',
      coach,
      'health-coach@test.local',
    ]);
    // An active trainer of the owner: they still see none of the owner's health data.
    await admin.query(
      `insert into public.subscriptions (user_id, revenuecat_customer_id, status, entitlement_id, current_period_ends_at)
       values ($1, 'rc-health-coach', 'active', 'trainer', now() + interval '30 days')`,
      [coach],
    );
    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status) values ($1, $2, 'active')",
      [coach, owner],
    );

    const imp = (provider, trigger, metrics, extra = {}) =>
      admin.query(
        `select * from public.import_health_data($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::text[], $8::text[], $9::text[])`,
        [
          owner,
          provider,
          trigger,
          JSON.stringify(metrics),
          JSON.stringify(extra.cleared ?? []),
          JSON.stringify(extra.sleep ?? []),
          extra.clearedSleep ?? [],
          extra.devices ?? null,
          extra.granted ?? null,
        ],
      );
    const value = async (day, metric, source) =>
      (
        await admin.query(
          'select value from public.health_daily_metrics where user_id = $1 and day = $2 and metric = $3 and source = $4',
          [owner, day, metric, source],
        )
      ).rows[0]?.value ?? null;

    const definitions = await admin.query(
      'select metric from public.health_metric_definitions order by metric',
    );
    record('Health has its 17 metrics, each with one unit', definitions.rowCount === 17);

    // One sync: values in, a connection, a run.
    const first = await imp(
      'apple_health',
      'connect',
      [
        { day: '2026-11-20', metric: 'steps', value: 8412, device: 'iPhone', sample_count: 40 },
        { day: '2026-11-20', metric: 'resting_hr_bpm', value: 52, device: 'Apple Watch' },
        // A repeat of the same day and metric keeps the last.
        { day: '2026-11-21', metric: 'steps', value: 1000 },
        { day: '2026-11-21', metric: 'steps', value: 9100 },
      ],
      { devices: ['iPhone', 'Apple Watch'], granted: ['steps', 'resting_hr'] },
    );
    record(
      'A sync upserts its values and records a run',
      first.rows[0].rows_upserted === 3 &&
        (await value('2026-11-21', 'steps', 'apple_health')) === '9100',
    );
    const connection = (
      await admin.query(
        "select status, devices, granted, last_synced_at from public.health_connections where user_id = $1 and provider = 'apple_health'",
        [owner],
      )
    ).rows[0];
    record(
      'A sync connects its provider, with what is behind it',
      connection.status === 'connected' &&
        connection.devices.join() === 'iPhone,Apple Watch' &&
        connection.last_synced_at !== null,
    );

    // The same sync again: nothing doubles.
    await imp('apple_health', 'app_open', [{ day: '2026-11-20', metric: 'steps', value: 8500 }]);
    const stepsRows = await admin.query(
      "select count(*)::int as n from public.health_daily_metrics where user_id = $1 and metric = 'steps' and day = '2026-11-20'",
      [owner],
    );
    record(
      'Re-syncing a day updates its value -- never a second row',
      stepsRows.rows[0].n === 1 && (await value('2026-11-20', 'steps', 'apple_health')) === '8500',
    );

    // A sync HealthKit woke the app for is recorded as a background one.
    await imp('apple_health', 'background', [{ day: '2026-11-20', metric: 'steps', value: 8500 }]);
    const background = await admin.query(
      "select count(*)::int as n from public.health_sync_runs where user_id = $1 and trigger = 'background'",
      [owner],
    );
    record(
      'A sync HealthKit woke Progresso for is recorded as a background one',
      background.rows[0].n === 1,
    );

    // Out of range, or from a source that never measures it: refused, and the whole sync with it.
    await expectThrows(
      imp('apple_health', 'app_open', [
        { day: '2026-11-22', metric: 'resting_hr_bpm', value: 400 },
      ]),
      'A resting heart rate of 400 is refused, not stored',
      /health_metric_range/,
    );
    await expectThrows(
      imp('apple_health', 'app_open', [{ day: '2026-11-22', metric: 'hrv_rmssd_ms', value: 40 }]),
      "Apple Health's HRV is never stored as Oura's RMSSD",
      /health_metric_source/,
    );
    await expectThrows(
      imp('apple_health', 'app_open', [{ day: '2026-11-22', metric: 'bench_press', value: 1 }]),
      'An unknown metric is refused',
      /foreign key/,
    );
    record(
      'A refused sync leaves nothing half-written',
      (await value('2026-11-22', 'resting_hr_bpm', 'apple_health')) === null,
    );

    // A value the source no longer has goes.
    await imp('apple_health', 'app_open', [], {
      cleared: [{ day: '2026-11-21', metric: 'steps' }],
    });
    record(
      'A value cleared at the source is removed -- missing, never 0',
      (await value('2026-11-21', 'steps', 'apple_health')) === null,
    );

    // Sleep: sessions, and each day's totals worked out from them, naps aside.
    await imp('apple_health', 'app_open', [], {
      sleep: [
        {
          source_ref: 'night-1',
          started_at: '2026-11-19T23:10:00Z',
          ended_at: '2026-11-20T06:40:00Z',
          day: '2026-11-20',
          in_bed_s: 27000,
          asleep_s: 25200,
          rem_s: 5400,
          light_s: 14400,
          deep_s: 5400,
        },
        {
          source_ref: 'nap-1',
          started_at: '2026-11-20T14:00:00Z',
          ended_at: '2026-11-20T14:30:00Z',
          day: '2026-11-20',
          in_bed_s: 1800,
          asleep_s: 1500,
          is_nap: true,
        },
      ],
    });
    record(
      "A night's totals come from its sessions, naps aside",
      (await value('2026-11-20', 'sleep_asleep_s', 'apple_health')) === '25200' &&
        (await value('2026-11-20', 'sleep_in_bed_s', 'apple_health')) === '27000',
    );
    await imp('apple_health', 'app_open', [
      { day: '2026-11-23', metric: 'sleep_asleep_s', value: 99 },
    ]);
    record(
      'Sleep totals are never sent on their own',
      (await value('2026-11-23', 'sleep_asleep_s', 'apple_health')) === null,
    );
    await imp('apple_health', 'app_open', [], { clearedSleep: ['night-1'] });
    record(
      'A night removed at the source takes its totals with it',
      (await value('2026-11-20', 'sleep_asleep_s', 'apple_health')) === null,
    );
    await expectThrows(
      imp('apple_health', 'app_open', [], {
        sleep: [
          {
            source_ref: 'backwards',
            started_at: '2026-11-21T07:00:00Z',
            ended_at: '2026-11-21T06:00:00Z',
            day: '2026-11-21',
          },
        ],
      }),
      'A sleep that ends before it starts is refused',
      /health_sleep_sessions_times/,
    );

    // Oura as well: kept apart, one shown a metric.
    await admin.query(`select * from public.import_health_data($1, 'oura', 'webhook', $2::jsonb)`, [
      owner,
      JSON.stringify([
        { day: '2026-11-20', metric: 'resting_hr_bpm', value: 49 },
        { day: '2026-11-20', metric: 'steps', value: 7900 },
        { day: '2026-11-20', metric: 'oura_readiness', value: 81 },
      ]),
    ]);
    const shown = async () =>
      (
        await asUser(owner, (c) =>
          c.query("select * from public.health_daily('2026-11-20', '2026-11-20')"),
        )
      ).rows;
    let day = await shown();
    const pick = (rows, metric) => rows.find((r) => r.metric === metric);
    record(
      'Overnight measurements show from Oura, daytime ones from Apple Health -- never added up',
      pick(day, 'resting_hr_bpm').source === 'oura' &&
        pick(day, 'resting_hr_bpm').value === '49' &&
        pick(day, 'steps').source === 'apple_health' &&
        pick(day, 'steps').value === '8500' &&
        pick(day, 'steps').other_sources.join() === 'oura',
    );
    await asUserCommitted(owner, (c) =>
      c.query(
        "insert into public.health_metric_preferences (user_id, metric, source) values ($1, 'steps', 'oura')",
        [owner],
      ),
    );
    day = await shown();
    record(
      'The source someone chose for a metric is the one shown',
      pick(day, 'steps').source === 'oura' && pick(day, 'steps').value === '7900',
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query("select * from public.health_daily('2025-01-01', '2026-11-20')"),
      ),
      'Health reads a year at most at a time',
      /health_daily_range/,
    );

    // Theirs alone.
    const sees = async (userId) =>
      (
        await asUser(userId, (c) =>
          c.query(
            `select
               (select count(*) from public.health_daily_metrics)::int as metrics,
               (select count(*) from public.health_sleep_sessions)::int as sleep,
               (select count(*) from public.health_connections)::int as connections,
               (select count(*) from public.health_sync_runs)::int as runs,
               (select count(*) from public.health_daily('2026-11-01', '2026-11-30'))::int as shown`,
          ),
        )
      ).rows[0];
    const own = await sees(owner);
    const coachSees = await sees(coach);
    const strangerSees = await sees(stranger);
    record(
      'Someone reads their own health data',
      own.metrics > 0 && own.connections === 2 && own.runs > 0 && own.shown > 0,
    );
    record(
      "Not even an active trainer sees a client's health data",
      Object.values(coachSees).every((n) => n === 0),
    );
    record(
      "Nobody else sees someone's health data",
      Object.values(strangerSees).every((n) => n === 0),
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query(
          "insert into public.health_daily_metrics (user_id, day, metric, source, value) values ($1, '2026-11-24', 'steps', 'apple_health', 1)",
          [owner],
        ),
      ),
      'Only the server writes health data -- not even its owner directly',
      /permission denied/,
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query(
          "select * from public.import_health_data($1, 'apple_health', 'manual', '[]'::jsonb)",
          [owner],
        ),
      ),
      'The app cannot call the import itself',
      /permission denied/,
    );
    await expectThrows(
      asUser(owner, (c) => c.query('select * from public.health_provider_tokens')),
      "A provider's tokens are out of every client's reach, its owner's too",
      /permission denied/,
    );
    await expectThrows(
      asUser(stranger, (c) =>
        c.query(
          "insert into public.health_metric_preferences (user_id, metric, source) values ($1, 'steps', 'apple_health')",
          [owner],
        ),
      ),
      "Nobody sets someone else's source choice",
      RLS_ERROR,
    );

    // What they said they use: their own, and None on its own.
    await asUserCommitted(owner, (c) =>
      c.query(
        "insert into public.health_profiles (user_id, devices, setup_at) values ($1, array['iphone', 'oura'], now())",
        [owner],
      ),
    );
    const profileFor = async (userId) =>
      (await asUser(userId, (c) => c.query('select devices from public.health_profiles'))).rows;
    record(
      'Their devices are theirs to read -- not a trainer’s',
      (await profileFor(owner)).length === 1 && (await profileFor(coach)).length === 0,
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query(
          "update public.health_profiles set devices = array['none', 'oura'] where user_id = $1",
          [owner],
        ),
      ),
      'No Devices is an answer on its own',
      /health_profiles_devices_check/,
    );

    // A failed sync says so.
    await admin.query(
      "select public.record_health_sync_failure($1, 'oura', 'webhook', 'Token expired')",
      [owner],
    );
    const oura = (
      await admin.query(
        "select status, last_error from public.health_connections where user_id = $1 and provider = 'oura'",
        [owner],
      )
    ).rows[0];
    record(
      'A failed sync marks its connection',
      oura.status === 'error' && oura.last_error === 'Token expired',
    );

    // Too many syncs at once.
    const flooder = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      flooder,
      'health-flooder@test.local',
    ]);
    await admin.query(
      `insert into public.health_sync_runs (user_id, provider, trigger, status)
       select $1, 'apple_health', 'app_open', 'succeeded' from generate_series(1, 30)`,
      [flooder],
    );
    await expectThrows(
      admin.query(
        "select * from public.import_health_data($1, 'apple_health', 'app_open', '[]'::jsonb)",
        [flooder],
      ),
      'At most 30 syncs in 10 minutes',
      /health_import_rate_limited/,
    );

    // Sync history older than 90 days goes.
    await admin.query(
      "insert into public.health_sync_runs (user_id, provider, trigger, status, started_at) values ($1, 'apple_health', 'nightly', 'succeeded', now() - interval '91 days')",
      [owner],
    );
    const purged = (await admin.query('select public.purge_health_sync_runs() as n')).rows[0].n;
    record('Sync history older than 90 days is purged', purged === 1);

    // Oura's own user id (Phase 4, 20270108100000): one Oura account reaches one person.
    await admin.query(
      "update public.health_connections set provider_user_id = 'oura-user-1' where user_id = $1 and provider = 'oura'",
      [owner],
    );
    const ouraConnection = (
      await admin.query(
        "select id from public.health_connections where user_id = $1 and provider = 'oura'",
        [owner],
      )
    ).rows[0].id;
    await admin.query(
      "insert into public.health_provider_tokens (connection_id, access_token_enc, refresh_token_enc) values ($1, 'v1:a:b:c', 'v1:d:e:f')",
      [ouraConnection],
    );
    await expectThrows(
      admin.query(
        "insert into public.health_connections (user_id, provider, provider_user_id) values ($1, 'oura', 'oura-user-1')",
        [stranger],
      ),
      'One Oura account is connected to one person at a time',
      /health_connections_provider_user_id_key/,
    );
    await expectThrows(
      asUser(owner, (c) =>
        c.query("update public.health_connections set provider_user_id = 'someone-else'"),
      ),
      'Nobody sets which Oura account is theirs but the server',
      /permission denied/,
    );

    // Deleting: one source, then everything.
    await admin.query("select public.delete_health_data($1, 'oura')", [owner]);
    const forgotten = (
      await admin.query(
        `select
           (select provider_user_id from public.health_connections where id = $1) as oura_user,
           (select count(*) from public.health_provider_tokens where connection_id = $1)::int as tokens`,
        [ouraConnection],
      )
    ).rows[0];
    record(
      "Deleting Oura's history forgets its account and drops its tokens",
      forgotten.oura_user === null && forgotten.tokens === 0,
    );
    const after = await admin.query(
      `select
         (select count(*) from public.health_daily_metrics where user_id = $1 and source = 'oura')::int as oura,
         (select count(*) from public.health_daily_metrics where user_id = $1 and source = 'apple_health')::int as apple,
         (select status from public.health_connections where user_id = $1 and provider = 'oura') as status`,
      [owner],
    );
    record(
      "Deleting one source's history keeps the others",
      after.rows[0].oura === 0 &&
        after.rows[0].apple > 0 &&
        after.rows[0].status === 'disconnected',
    );
    await admin.query('select public.delete_health_data($1)', [owner]);
    const none = await admin.query(
      `select
         (select count(*) from public.health_daily_metrics where user_id = $1)::int +
         (select count(*) from public.health_sleep_sessions where user_id = $1)::int +
         (select count(*) from public.health_sync_runs where user_id = $1)::int +
         (select count(*) from public.health_metric_preferences where user_id = $1)::int as n`,
      [owner],
    );
    record('"Delete my health data" removes every health row of theirs', none.rows[0].n === 0);

    // Deleting the account deletes it all.
    await imp('apple_health', 'app_open', [{ day: '2026-11-25', metric: 'steps', value: 3000 }]);
    await admin.query('delete from auth.users where id = $1', [owner]);
    const left = await admin.query(
      `select
         (select count(*) from public.health_daily_metrics where user_id = $1)::int +
         (select count(*) from public.health_connections where user_id = $1)::int +
         (select count(*) from public.health_sync_runs where user_id = $1)::int +
         (select count(*) from public.health_profiles where user_id = $1)::int as n`,
      [owner],
    );
    record("Deleting an account deletes the person's health data with it", left.rows[0].n === 0);
  }

  // ---- A trainer sets their client's workout split (20270107100000) ----
  {
    const coach = randomUUID();
    const member = randomUUID();
    const stranger = randomUUID();
    const stand = randomUUID();
    const claimer = randomUUID();
    await admin.query(
      'insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6),($7,$8),($9,$10)',
      [
        coach,
        'split-coach@test.local',
        member,
        'split-member@test.local',
        stranger,
        'split-stranger@test.local',
        stand,
        'split-stand@placeholders.invalid',
        claimer,
        'split-claimer@test.local',
      ],
    );
    await admin.query(
      `insert into public.subscriptions (user_id, revenuecat_customer_id, status, entitlement_id, current_period_ends_at)
       values ($1, 'rc-split-coach', 'active', 'trainer', now() + interval '30 days')`,
      [coach],
    );
    await admin.query(
      `insert into public.trainer_clients (trainer_id, client_id, status, source)
       values ($1, $2, 'active', 'linked'), ($1, $3, 'active', 'managed')`,
      [coach, member, stand],
    );
    await admin.query(
      "insert into public.trainer_placeholder_clients (trainer_id, placeholder_user_id, code_hash, code_expires_at) values ($1, $2, 'split-code-hash', now() + interval '30 days')",
      [coach, stand],
    );
    const builtIn = (
      await admin.query(
        'select id from public.exercises where created_by is null and is_active order by name limit 1',
      )
    ).rows[0].id;
    const coachOwn = randomUUID();
    await admin.query(
      "insert into public.exercises (id, created_by, name, muscle_group, movement_type) values ($1, $2, 'Coach Machine', 'chest', 'bilateral')",
      [coachOwn, coach],
    );

    // The trainer makes the client a split, as the app does: the split, a day, its muscles, a plan.
    const made = await asUserCommitted(coach, async (client) => {
      const split = (
        await client.query(
          "insert into public.workout_splits (user_id, name) values ($1, 'Coach PPL') returning id, user_id",
          [member],
        )
      ).rows[0];
      const day = (
        await client.query(
          "insert into public.workout_split_days (workout_split_id, name, order_index) values ($1, 'Push', 1) returning id, user_id",
          [split.id],
        )
      ).rows[0];
      await client.query(
        "insert into public.workout_split_day_muscle_groups (workout_split_day_id, muscle_group) values ($1, 'chest')",
        [day.id],
      );
      await client.query(
        'insert into public.workout_split_day_exercises (workout_split_day_id, exercise_id, position, target_sets) values ($1, $2, 0, 3)',
        [day.id, builtIn],
      );
      return { split, day };
    });
    record(
      "A trainer makes their client a split: it's the client's own",
      made.split.user_id === member && made.day.user_id === member,
    );

    await asUser(member, async (client) => {
      const res = await client.query(
        `select (select count(*) from public.workout_splits where id = $1)::int as splits,
                (select count(*) from public.workout_split_day_exercises where workout_split_day_id = $2)::int as planned`,
        [made.split.id, made.day.id],
      );
      record(
        'The client sees the split their trainer made, with its plan',
        res.rows[0].splits === 1 && res.rows[0].planned === 1,
      );
    });

    await expectThrows(
      asUser(coach, (client) =>
        client.query(
          'insert into public.workout_split_day_exercises (workout_split_day_id, exercise_id, position, target_sets) values ($1, $2, 1, 3)',
          [made.day.id, coachOwn],
        ),
      ),
      "A trainer's own exercise can't go in a client's plan until it's the client's",
      /exercise not available/,
    );

    await expectThrows(
      asUser(stranger, (client) =>
        client.query("insert into public.workout_splits (user_id, name) values ($1, 'Nope')", [
          member,
        ]),
      ),
      "Someone who isn't their trainer can't make a person a split",
      RLS_ERROR,
    );
    await asUser(stranger, async (client) => {
      const res = await client.query('select id from public.workout_splits where id = $1', [
        made.split.id,
      ]);
      record("Someone who isn't their trainer can't see a person's split", res.rows.length === 0);
    });

    await asUser(coach, async (client) => {
      const res = await client.query('delete from public.workout_splits where id = $1', [
        made.split.id,
      ]);
      record("A trainer never deletes a client's whole split", res.rowCount === 0);
    });

    // Made active by the trainer.
    await asUserCommitted(coach, (client) =>
      client.query('select public.set_client_active_split($1, $2)', [member, made.split.id]),
    );
    const active = await admin.query(
      'select active_workout_split_id from public.users where id = $1',
      [member],
    );
    record(
      "A trainer makes the split their client's active one",
      active.rows[0].active_workout_split_id === made.split.id,
    );
    await expectThrows(
      asUser(stranger, (client) =>
        client.query('select public.set_client_active_split($1, $2)', [member, null]),
      ),
      "Someone who isn't their trainer can't change a person's active split",
      /not your client/,
    );
    const coachSplit = (
      await admin.query(
        "insert into public.workout_splits (user_id, name) values ($1, 'Coach Own') returning id",
        [coach],
      )
    ).rows[0].id;
    await expectThrows(
      asUser(coach, (client) =>
        client.query('select public.set_client_active_split($1, $2)', [member, coachSplit]),
      ),
      "A client's active split is only ever one of their own",
      /no such split/,
    );

    // The client changes it too: never recorded as the trainer's.
    await asUserCommitted(member, (client) =>
      client.query("update public.workout_splits set name = 'My PPL' where id = $1", [
        made.split.id,
      ]),
    );
    const actions = await admin.query(
      "select action from public.trainer_actions where trainer_id = $1 and client_id = $2 and action like 'split%' order by created_at, action",
      [coach, member],
    );
    const recorded = actions.rows.map((row) => row.action);
    record(
      "Every change a trainer makes to a client's split is recorded -- the client's own aren't",
      ['split.created', 'split_day.added', 'split_day_muscle.added', 'split_plan.added', 'split.activated'].every(
        (action) => recorded.includes(action),
      ) && !recorded.includes('split.edited'),
      JSON.stringify(recorded),
    );

    // An ended link: nothing of theirs any more.
    await admin.query(
      "update public.trainer_clients set status = 'ended', ended_at = now() where trainer_id = $1 and client_id = $2",
      [coach, member],
    );
    await asUser(coach, async (client) => {
      const res = await client.query('select id from public.workout_splits where id = $1', [
        made.split.id,
      ]);
      record("A trainer whose link ended no longer sees the client's split", res.rows.length === 0);
    });

    // A tracked client's split goes with them when they claim their history.
    const tracked = await asUserCommitted(coach, async (client) => {
      const split = (
        await client.query(
          "insert into public.workout_splits (user_id, name) values ($1, 'Tracked Split') returning id",
          [stand],
        )
      ).rows[0].id;
      const day = (
        await client.query(
          "insert into public.workout_split_days (workout_split_id, name, order_index) values ($1, 'Legs', 1) returning id",
          [split],
        )
      ).rows[0].id;
      await client.query(
        'insert into public.workout_split_day_exercises (workout_split_day_id, exercise_id, position, target_sets) values ($1, $2, 0, 4)',
        [day, builtIn],
      );
      await client.query('select public.set_client_active_split($1, $2)', [stand, split]);
      return { split, day };
    });
    const standWorkout = (
      await admin.query(
        "insert into public.workouts (user_id, name, performed_at, completed_at, workout_split_day_id) values ($1, 'Legs', now(), now(), $2) returning id",
        [stand, tracked.day],
      )
    ).rows[0].id;
    await admin.query('select public.claim_placeholder_history($1, $2)', [stand, claimer]);
    const after = await admin.query(
      `select
         (select user_id from public.workout_splits where id = $1) as split_owner,
         (select user_id from public.workout_split_days where id = $2) as day_owner,
         (select count(*) from public.workout_split_day_exercises where workout_split_day_id = $2 and user_id = $3)::int as planned,
         (select active_workout_split_id from public.users where id = $3) as active,
         (select workout_split_day_id from public.workouts where id = $4) as tagged`,
      [tracked.split, tracked.day, claimer, standWorkout],
    );
    const row = after.rows[0];
    record(
      'Claiming a tracked history takes its split along -- active, with its plan, its workouts keeping their day',
      row.split_owner === claimer &&
        row.day_owner === claimer &&
        row.planned === 1 &&
        row.active === tracked.split &&
        row.tagged === tracked.day,
      JSON.stringify(row),
    );
  }

  // ---- Progresso's copy of Open Food Facts (20270109100000) ----
  {
    const reader = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2)', [
      reader,
      'off-copy-reader@test.local',
    ]);
    await admin.query(
      `insert into public.off_products
         (barcode, barcode_key, name, brand, serving_size, serving_unit, serving_label, calories,
          protein_g, carbs_g, fat_g, export_date)
       values ('0811620024129', '811620024129', 'Core power', 'fairlife', 414, 'g',
               '1 serving (414 g)', 231.84, 41.98, null, 3.52, '2026-12-04')`,
    );
    const copied = (
      await admin.query(
        "select name, carbs_g from public.off_products where barcode_key = '811620024129'",
      )
    ).rows[0];
    record(
      'The copy keeps a product, a missing figure missing',
      copied?.name === 'Core power' && copied.carbs_g === null,
      JSON.stringify(copied),
    );
    await expectThrows(
      asUser(reader, (c) => c.query('select * from public.off_products')),
      'Nobody reads the Open Food Facts copy but the server',
      /permission denied/,
    );
    await expectThrows(
      asUser(reader, (c) =>
        c.query(
          "insert into public.off_products (barcode, barcode_key, name, serving_size, serving_unit, calories, export_date) values ('0000000000017', '17', 'x', 1, 'g', 1, '2026-12-04')",
        ),
      ),
      'Nobody writes to the Open Food Facts copy but the server',
      /permission denied/,
    );
    await expectThrows(
      admin.query(
        "insert into public.off_products (barcode, barcode_key, name, serving_size, serving_unit, calories, export_date) values ('ABC123', 'ABC123', 'x', 1, 'g', 1, '2026-12-04')",
      ),
      'The copy keeps only barcodes a scan reads',
      /off_products_barcode_check/,
    );
    await expectThrows(
      admin.query(
        "insert into public.off_products (barcode, barcode_key, name, serving_size, serving_unit, calories, export_date) values ('12345678', '12345678', 'x', 1, 'oz', 1, '2026-12-04')",
      ),
      'A copied serving is in grams or millilitres',
      /off_products_serving_unit_check/,
    );
  }

  // ---- When a client became yours, and pushes about clients (20270114100000) ----
  {
    const trainer = randomUUID();
    const member = randomUUID();
    const managed = randomUUID();
    await admin.query('insert into auth.users (id, email) values ($1, $2), ($3, $4), ($5, $6)', [
      trainer,
      'tw-trainer@test.local',
      member,
      'tw-member@test.local',
      managed,
      'tw-managed@test.local',
    ]);
    const since = async (client) =>
      (
        await admin.query(
          'select activated_at from public.trainer_clients where trainer_id = $1 and client_id = $2',
          [trainer, client],
        )
      ).rows[0]?.activated_at ?? null;

    await admin.query(
      "insert into public.trainer_clients (trainer_id, client_id, status) values ($1, $2, 'pending'), ($1, $3, 'active')",
      [trainer, member, managed],
    );
    const waiting = await since(member);
    await admin.query(
      "update public.trainer_clients set status = 'active' where trainer_id = $1 and client_id = $2",
      [trainer, member],
    );
    const accepted = await since(member);
    await admin.query(
      "update public.trainer_clients set source = 'managed' where trainer_id = $1 and client_id = $2",
      [trainer, member],
    );
    const unchanged = await since(member);
    await admin.query(
      "update public.trainer_clients set status = 'ended', ended_at = now() where trainer_id = $1 and client_id = $2",
      [trainer, member],
    );
    const ended = await since(member);
    record(
      'A client is yours from when the link became active: never while waiting, kept through other changes, gone once ended',
      waiting === null &&
        accepted !== null &&
        unchanged?.getTime() === accepted.getTime() &&
        ended === null &&
        (await since(managed)) !== null,
      JSON.stringify({ waiting, accepted, unchanged, ended }),
    );

    const recorded = await admin.query(
      `select * from public.record_social_notification(
         $1, $2, 'client_workout', 'client_workout:w1', $3, interval '5 minutes', false, null, null, null, null, null, '18 sets')`,
      [trainer, member, `client_workout:${member}`],
    );
    record(
      "A client's finished workout is recorded for their trainer, and pushed",
      recorded.rows[0]?.should_push === true,
      JSON.stringify(recorded.rows[0]),
    );
    await expectThrows(
      admin.query(
        "insert into public.notifications (recipient_id, actor_id, type, dedupe_key, throttle_key) values ($1, $2, 'client_note', 'x', 'x')",
        [trainer, member],
      ),
      'A notification is only ever one of the kinds there are',
      /notifications_type_check/,
    );
    const prefs = await admin.query('select notify_clients from public.users where id = $1', [
      trainer,
    ]);
    record(
      'Client Activity pushes are on unless turned off',
      prefs.rows[0]?.notify_clients === true,
      JSON.stringify(prefs.rows[0]),
    );
  }

  // ---- The oldest build the app may still use (20270116100000) ----
  {
    const reader = randomUUID();
    await admin.query("insert into auth.users (id, email) values ($1, 'mb-reader@test.local')", [
      reader,
    ]);
    const signedIn = await asUser(reader, (c) =>
      c.query("select build, update_url from public.app_minimum_builds where platform = 'ios'"),
    );
    record(
      'Signed in, the app reads the oldest build it may be',
      signedIn.rows[0]?.build === 57 && signedIn.rows[0]?.update_url.startsWith('itms-beta://'),
      JSON.stringify(signedIn.rows),
    );
    const signedOut = await (async () => {
      const c = connect();
      await c.connect();
      try {
        await c.query('begin');
        await c.query('set local role anon');
        return await c.query("select build from public.app_minimum_builds where platform = 'ios'");
      } finally {
        await c.query('rollback').catch(() => {});
        await c.end();
      }
    })();
    record(
      'Signed out too -- an older build is stopped before sign-in',
      signedOut.rows[0]?.build === 57,
      JSON.stringify(signedOut.rows),
    );
    const changed = await asUser(reader, (c) =>
      c
        .query("update public.app_minimum_builds set build = 1 where platform = 'ios'")
        .then(() => 'changed')
        .catch((err) => err.message),
    );
    record(
      'Nobody but the server changes it',
      changed.includes('permission denied'),
      changed,
    );
    await expectThrows(
      admin.query(
        "update public.app_minimum_builds set update_url = 'javascript:alert(1)' where platform = 'ios'",
      ),
      'Update opens only a store or TestFlight link',
      /app_minimum_builds_update_url_check/,
    );
  }

  await admin.end();
}

let exitCode = 0;
try {
  await main();
} catch (err) {
  console.error('\nTest harness crashed:', err);
  exitCode = 1;
} finally {
  await pgInstance.stop().catch(() => {});
  // Windows can briefly hold file locks after the server process exits --
  // occasionally longer than rmSync's own retries cover. This is best-effort
  // temp-directory cleanup, not a test result, so a leftover temp dir here
  // must never mask the actual pass/fail tally below.
  try {
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch (err) {
    console.error(`\nWarning: failed to remove temp data dir ${dataDir}:`, err);
  }
}

console.log('\n---');
const failed = results.filter((r) => !r.passed);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.log('\nFailed:');
  for (const f of failed) {
    console.log(`  - ${f.name}${f.detail ? ': ' + f.detail : ''}`);
  }
  exitCode = 1;
}

process.exit(exitCode);
