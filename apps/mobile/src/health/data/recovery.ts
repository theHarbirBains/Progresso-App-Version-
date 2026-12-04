import type { MetricKey } from '../preview/healthCatalog';
import type { MetricReading } from './healthSummary';

// Recovery (Phase 6 of the Health & Wearables brief -- docs/proposals/health-recovery, Harbir's
// calls, 2026-12-04): the signals behind it, each within, above or below its usual, named in one
// line and never scored. Progresso makes no readiness or recovery score of its own. When HRV is
// below its usual and resting heart rate above its own on the same day, one fixed line says what
// often goes with that -- never advice, never a verdict. Pure.

/** The signals behind recovery, in the order they're named. */
export const SIGNAL_KEYS: MetricKey[] = ['hrv', 'restingHr', 'sleep', 'respiratory', 'temperature'];

/** A signal's name inside a sentence. */
export const SENTENCE_NAME: Partial<Record<MetricKey, string>> = {
  hrv: 'HRV',
  restingHr: 'resting heart rate',
  sleep: 'sleep',
  respiratory: 'respiratory rate',
  temperature: 'wrist temperature',
};

/** Under the signals, only when HRV is below its usual and resting heart rate above it. */
export const RECOVERY_NOTE =
  'These often move this way after hard training, short sleep, illness, alcohol or stress.';

export function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A signal's name in the line: the ring's own where it measures it differently ("temperature"). */
function nameOf(reading: MetricReading): string {
  return reading.sentence ?? SENTENCE_NAME[reading.key] ?? reading.short;
}

export interface RecoveryLine {
  /** "All within your usual", "HRV below and resting heart rate above your usual". */
  line: string;
  note: string | null;
}

/**
 * The signals in one line, from those measured on the day with a usual (one from an earlier day
 * isn't today's); null with none.
 */
export function recoveryLine(readings: MetricReading[]): RecoveryLine | null {
  const read = readings.filter(
    (r) => r.standing !== null && r.asOf === null && SENTENCE_NAME[r.key],
  );
  if (read.length === 0) return null;
  const standingOf = (key: MetricKey) => read.find((r) => r.key === key)?.standing;
  const note =
    standingOf('hrv') === 'below' && standingOf('restingHr') === 'above' ? RECOVERY_NOTE : null;
  const outside = read.filter((r) => r.standing !== 'within');
  if (outside.length === 0) {
    return {
      line:
        read.length === 1
          ? capitalised(`${nameOf(read[0]!)} within your usual`)
          : 'All within your usual',
      note,
    };
  }
  const parts = outside.map((r) => `${nameOf(r)} ${r.standing}`);
  const listed =
    parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return { line: capitalised(`${listed} your usual`), note };
}
