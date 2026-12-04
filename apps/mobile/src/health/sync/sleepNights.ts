// Each night's sleep from Apple Health's sleep samples -- Apple Watch's stages, an iPhone's
// bedtime, another app's -- as one sleep a night, from one source, never added together.
//
// Apple Health keeps every source's samples side by side (a watch and a sleep app both record the
// same night), so a night is made from one source alone: the one with stages, else the one with
// the most time asleep. Within that source, samples less than two hours apart are one sleep, and a
// day's sleep is its longest that ended that day (the morning it ended, on the phone's own day).
// A day's naps (Phase 7) are that same source's other sleeps that day -- 15 minutes to 3 hours,
// never added into the night (the server's day totals leave them out too).

/** Apple Health's sleep values (HKCategoryValueSleepAnalysis). */
export const SLEEP_VALUE = {
  inBed: 0,
  asleepUnspecified: 1,
  awake: 2,
  asleepCore: 3,
  asleepDeep: 4,
  asleepREM: 5,
} as const;

export interface SleepSample {
  value: number;
  start: Date;
  end: Date;
  /** The app or device that wrote it (its bundle id). */
  source: string;
  /** What measured it, as Health names it ("Apple Watch"), where known. */
  device?: string | null;
}

export interface SleepNight {
  /** "night:YYYY-MM-DD": the same night keeps the same one as more of it comes in. */
  sourceRef: string;
  day: string;
  startedAt: string;
  endedAt: string;
  inBedS: number;
  /** Null for a source that only knows when someone was in bed (an iPhone's bedtime). */
  asleepS: number | null;
  awakeS: number | null;
  remS: number | null;
  lightS: number | null;
  deepS: number | null;
  device: string | null;
  /** A nap: "nap:YYYY-MM-DD:n", the day's n-th by when it started. */
  isNap?: boolean;
}

/** How long a nap can be: longer is a sleep of its own, never a nap. */
export const NAP_LONGEST_MS = 3 * 60 * 60 * 1000;
/** How much sleep a nap needs to count (Oura's own minimum too). */
export const NAP_SHORTEST_S = 15 * 60;
/** The naps a day keeps -- and the most a sync clears for a day. */
export const MAX_NAPS_A_DAY = 3;

/** Samples less than this apart are one sleep (a wake in the night isn't a new one). */
const SAME_SLEEP_GAP_MS = 2 * 60 * 60 * 1000;
/** Longer than this is no one sleep the server would take. */
const LONGEST_SLEEP_MS = 24 * 60 * 60 * 1000;

const ASLEEP: ReadonlySet<number> = new Set([
  SLEEP_VALUE.asleepUnspecified,
  SLEEP_VALUE.asleepCore,
  SLEEP_VALUE.asleepDeep,
  SLEEP_VALUE.asleepREM,
]);
const STAGES: ReadonlySet<number> = new Set([
  SLEEP_VALUE.asleepCore,
  SLEEP_VALUE.asleepDeep,
  SLEEP_VALUE.asleepREM,
]);

/** The phone's own calendar day of a moment, "YYYY-MM-DD". */
export function localDayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Seconds covered by intervals, overlaps counted once. */
function coveredSeconds(intervals: { start: number; end: number }[]): number {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  let total = 0;
  let current: { start: number; end: number } | null = null;
  for (const interval of sorted) {
    if (!current || interval.start > current.end) {
      if (current) total += current.end - current.start;
      current = { ...interval };
    } else {
      current.end = Math.max(current.end, interval.end);
    }
  }
  if (current) total += current.end - current.start;
  return Math.round(total / 1000);
}

interface Session {
  source: string;
  samples: SleepSample[];
  start: number;
  end: number;
}

function sessionsOf(samples: SleepSample[]): Session[] {
  const sorted = [...samples].sort((a, b) => a.start.getTime() - b.start.getTime());
  const sessions: Session[] = [];
  for (const sample of sorted) {
    const start = sample.start.getTime();
    const end = sample.end.getTime();
    if (!(end > start)) continue;
    const last = sessions[sessions.length - 1];
    if (last && start - last.end < SAME_SLEEP_GAP_MS) {
      last.samples.push(sample);
      last.end = Math.max(last.end, end);
    } else {
      sessions.push({ source: sample.source, samples: [sample], start, end });
    }
  }
  return sessions;
}

function seconds(samples: SleepSample[], values: ReadonlySet<number>): number {
  return coveredSeconds(
    samples
      .filter((s) => values.has(s.value))
      .map((s) => ({ start: s.start.getTime(), end: s.end.getTime() })),
  );
}

function nightOf(session: Session): SleepNight {
  const { samples } = session;
  const hasStages = samples.some((s) => STAGES.has(s.value));
  const asleep = seconds(samples, ASLEEP);
  const awake = samples.some((s) => s.value === SLEEP_VALUE.awake)
    ? seconds(samples, new Set([SLEEP_VALUE.awake]))
    : null;
  const ended = new Date(session.end);
  const day = localDayKey(ended);
  return {
    sourceRef: `night:${day}`,
    day,
    startedAt: new Date(session.start).toISOString(),
    endedAt: ended.toISOString(),
    // Time in bed: everything the source recorded for that sleep, overlaps once.
    inBedS: coveredSeconds(
      samples.map((s) => ({ start: s.start.getTime(), end: s.end.getTime() })),
    ),
    asleepS: asleep > 0 ? asleep : null,
    awakeS: awake,
    remS: hasStages ? seconds(samples, new Set([SLEEP_VALUE.asleepREM])) : null,
    lightS: hasStages ? seconds(samples, new Set([SLEEP_VALUE.asleepCore])) : null,
    deepS: hasStages ? seconds(samples, new Set([SLEEP_VALUE.asleepDeep])) : null,
    device: samples.find((s) => s.device)?.device ?? null,
  };
}

/** Which of two candidate nights for one day is the one kept: stages first, then time asleep. */
function better(a: SleepNight, b: SleepNight): SleepNight {
  const stages = (n: SleepNight) => (n.remS !== null ? 1 : 0);
  if (stages(a) !== stages(b)) return stages(a) > stages(b) ? a : b;
  if ((a.asleepS ?? 0) !== (b.asleepS ?? 0)) return (a.asleepS ?? 0) > (b.asleepS ?? 0) ? a : b;
  return a.inBedS >= b.inBedS ? a : b;
}

interface Chosen {
  night: SleepNight;
  session: Session;
  /** Every sleep of the night's source that ended that day. */
  sessions: Session[];
}

/** Each day's night, from the one source that's kept for it, with that source's other sleeps. */
function chosenByDay(samples: SleepSample[], days: ReadonlySet<string>): Map<string, Chosen> {
  const bySource = new Map<string, SleepSample[]>();
  for (const sample of samples) {
    const list = bySource.get(sample.source) ?? [];
    list.push(sample);
    bySource.set(sample.source, list);
  }
  const byDay = new Map<string, Chosen>();
  for (const sourceSamples of bySource.values()) {
    // Each source's sleeps a day, its longest the night.
    const sleeps = new Map<string, Session[]>();
    for (const session of sessionsOf(sourceSamples)) {
      if (session.end - session.start > LONGEST_SLEEP_MS) continue;
      const day = localDayKey(new Date(session.end));
      sleeps.set(day, [...(sleeps.get(day) ?? []), session]);
    }
    for (const [day, sessions] of sleeps) {
      if (!days.has(day)) continue;
      const session = sessions.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
      const night = nightOf(session);
      const kept = byDay.get(day);
      if (!kept || better(kept.night, night) === night)
        byDay.set(day, { night, session, sessions });
    }
  }
  return byDay;
}

/** One sleep a day, the days in `days` only, oldest first. */
export function sleepNights(samples: SleepSample[], days: ReadonlySet<string>): SleepNight[] {
  return [...chosenByDay(samples, days).values()]
    .map((chosen) => chosen.night)
    .sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * Each day's naps, the days in `days` only: the night's own source's other sleeps that day, of 15
 * minutes asleep (or in bed, where it doesn't know) to 3 hours, apart from the night -- at most
 * three a day, numbered by when they started.
 */
export function sleepNaps(samples: SleepSample[], days: ReadonlySet<string>): SleepNight[] {
  const naps: SleepNight[] = [];
  for (const [day, chosen] of chosenByDay(samples, days)) {
    const found = chosen.sessions
      .filter((s) => s !== chosen.session)
      .filter((s) => s.end - s.start <= NAP_LONGEST_MS)
      .filter((s) => s.end <= chosen.session.start || s.start >= chosen.session.end)
      .map((s) => nightOf(s))
      .filter((nap) => (nap.asleepS ?? nap.inBedS) >= NAP_SHORTEST_S)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
      .slice(0, MAX_NAPS_A_DAY);
    found.forEach((nap, i) => {
      naps.push({ ...nap, sourceRef: `nap:${day}:${i + 1}`, isNap: true });
    });
  }
  return naps.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}
