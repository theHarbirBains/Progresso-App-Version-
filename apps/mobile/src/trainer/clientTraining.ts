import { addDays, startOfDay } from '../lib/dayKey';
import { supabase } from '../lib/supabase';
import { sundayOf } from '../progress/trainingOverTime';

/** How far back the roster reads each client's workouts. */
export const ROSTER_DAYS = 90;

/** What the Clients roster shows of one client's training. */
export interface ClientTraining {
  /**
   * Sunday to Saturday of this week (the phone's own -- trainer mode's week, Harbir's call,
   * 2026-12-05): whether they finished a workout that day.
   */
  week: boolean[];
  /** Finished workouts this week, and in the last 30 days. */
  thisWeek: number;
  last30: number;
  /** Their latest finished workout in the last ROSTER_DAYS days, or null. */
  lastTrainedAt: string | null;
}

/**
 * Each client's week, counts and latest workout, worked out from their finished workouts (any
 * order). Every client asked about has an entry, a quiet one all empty.
 */
export function trainingFrom(
  rows: readonly { userId: string; performedAt: string }[],
  clientIds: readonly string[],
  now: Date = new Date(),
): Map<string, ClientTraining> {
  const sunday = sundayOf(now);
  const nextSunday = addDays(sunday, 7);
  const monthAgo = addDays(startOfDay(now), -29);
  const training = new Map<string, ClientTraining>(
    clientIds.map((id) => [
      id,
      { week: Array(7).fill(false), thisWeek: 0, last30: 0, lastTrainedAt: null },
    ]),
  );
  for (const row of rows) {
    const entry = training.get(row.userId);
    if (!entry) continue;
    const at = new Date(row.performedAt);
    if (at >= sunday && at < nextSunday) {
      // Days since Sunday, by the calendar (a clock change never moves a workout a day).
      const day = Math.round((startOfDay(at).getTime() - sunday.getTime()) / (24 * 60 * 60 * 1000));
      if (day >= 0 && day < 7) entry.week[day] = true;
      entry.thisWeek += 1;
    }
    if (at >= monthAgo && at <= now) entry.last30 += 1;
    if (!entry.lastTrainedAt || at > new Date(entry.lastTrainedAt)) {
      entry.lastTrainedAt = row.performedAt;
    }
  }
  return training;
}

/**
 * The roster's training for these clients: one read of their finished workouts in the last
 * ROSTER_DAYS days. The trainer RLS policies decide what comes back -- a client whose link has
 * ended reads as quiet.
 */
export async function fetchClientsTraining(
  clientIds: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, ClientTraining>> {
  if (clientIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from('workouts')
    .select('user_id, performed_at')
    .in('user_id', clientIds as string[])
    .not('completed_at', 'is', null)
    .is('deleted_at', null)
    .gte('performed_at', addDays(startOfDay(now), -ROSTER_DAYS).toISOString());
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as { user_id: string; performed_at: string }[]).map((row) => ({
    userId: row.user_id,
    performedAt: row.performed_at,
  }));
  return trainingFrom(rows, clientIds, now);
}

/** "Today", "Yesterday", "3 days ago", "2 weeks ago" -- or "Not in 90 days". */
export function lastTrainedText(at: string | null, now: Date = new Date()): string {
  if (!at) return `Not in ${ROSTER_DAYS} days`;
  const days = Math.round(
    (startOfDay(now).getTime() - startOfDay(new Date(at)).getTime()) / (24 * 60 * 60 * 1000),
  );
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days} days ago`;
  return `${Math.floor(days / 7)} weeks ago`;
}

/** "Trained today", "Trained 3 days ago" -- or "No workouts in 90 days": a roster row's last line. */
export function trainedText(at: string | null, now: Date = new Date()): string {
  if (!at) return `No workouts in ${ROSTER_DAYS} days`;
  return `Trained ${lastTrainedText(at, now).toLowerCase()}`;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** What VoiceOver hears for a week's lights: "Trained Monday and Wednesday this week". */
export function weekSpoken(week: readonly boolean[]): string {
  const days = WEEKDAYS.filter((_, i) => week[i]);
  if (days.length === 0) return 'No workouts yet this week';
  const list =
    days.length === 1 ? days[0] : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`;
  return `Trained ${list} this week`;
}
