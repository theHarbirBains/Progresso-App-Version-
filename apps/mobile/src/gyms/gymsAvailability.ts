// Whether the gym a workout was done at is in the app (Harbir's call, 2026-12-02: taken out for
// now). While false, nothing asks for it, shows it or reads it: Workout Detail has no gym row or
// picker, and Workout History's rows name no gym. The gyms already saved stay in `workout_gyms`,
// untouched, and everything here (the picker, Apple Maps search, the queries) stays built for the
// day this turns true -- then app.json's location wording and full accuracy go back with it.
export const WORKOUT_GYMS_OPEN = false;
