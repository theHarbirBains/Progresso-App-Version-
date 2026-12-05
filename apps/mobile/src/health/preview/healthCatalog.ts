import { OURA_OPEN } from '../oura/ouraAvailability';

// What Health knows about devices and measures (Phase 5 of the Health & Wearables brief) -- never
// anyone's figures, which are their own (health/data). Each device has its own set of data, and
// Health shows only what someone's devices give.

/**
 * The devices someone can have. Apple Health brings an iPhone's own counts and an Apple Watch's,
 * and what other watch apps (Garmin Connect, Fitbit, WHOOP...) write into it; Oura comes from
 * Oura itself, connected directly (Phase 4 -- in development builds; Coming Soon elsewhere).
 */
export type DeviceKey = 'iphone' | 'appleWatch' | 'oura' | 'otherWatch';

export type DeviceSetup = Record<DeviceKey, boolean>;

export interface DeviceInfo {
  key: DeviceKey;
  name: string;
  /** How it reaches Progresso. */
  via: string;
  icon: 'cellphone' | 'watch' | 'ring' | 'watch-variant';
  /** What it brings. */
  provides: string[];
  /** What only it brings, of the devices here. */
  unique: string[];
  /**
   * Not connectable in TestFlight and the App Store yet: listed with Coming Soon, never picked
   * there (Harbir's call, 2026-12-04) -- see isComingSoon.
   */
  comingSoon?: boolean;
}

export const DEVICES: Record<DeviceKey, DeviceInfo> = {
  iphone: {
    key: 'iphone',
    name: 'iPhone',
    via: 'Apple Health',
    icon: 'cellphone',
    provides: ['Steps', 'Distance', 'Flights climbed', 'Walking speed', 'Walking steadiness'],
    unique: [],
  },
  appleWatch: {
    key: 'appleWatch',
    name: 'Apple Watch',
    via: 'Apple Health',
    icon: 'watch',
    provides: [
      'Steps',
      'Active calories',
      'Exercise minutes',
      'Sleep stages',
      'Heart rate',
      'Resting HR',
      'HRV',
      'Blood oxygen',
      'Respiratory rate',
      'Wrist temperature',
    ],
    unique: ['VO₂ Max', 'Heart rate recovery'],
  },
  oura: {
    key: 'oura',
    name: 'Oura Ring',
    via: 'The Oura app',
    icon: 'ring',
    provides: ['Sleep stages', 'HRV', 'Resting HR', 'Respiratory rate', 'Steps', 'Blood oxygen'],
    unique: ['Readiness score', 'Temperature deviation'],
    comingSoon: true,
  },
  otherWatch: {
    key: 'otherWatch',
    name: 'Another Watch',
    via: 'Garmin, Fitbit, WHOOP and others, through Apple Health',
    icon: 'watch-variant',
    provides: ['Steps', 'Active calories', 'Sleep', 'Heart rate', 'Resting HR', 'HRV'],
    unique: [],
  },
};

export const DEVICE_ORDER: DeviceKey[] = ['iphone', 'appleWatch', 'oura', 'otherWatch'];

/** Whether a device is still Coming Soon here: Oura opens in development builds (OURA_OPEN). */
export function isComingSoon(device: DeviceKey): boolean {
  if (device === 'oura') return !OURA_OPEN;
  return DEVICES[device].comingSoon === true;
}

export const NO_DEVICES: DeviceSetup = {
  iphone: false,
  appleWatch: false,
  oura: false,
  otherWatch: false,
};

/** A watch or ring: what sleep, heart and recovery need. */
export function hasWearable(setup: DeviceSetup): boolean {
  return setup.appleWatch || setup.oura || setup.otherWatch;
}

export function anyDevice(setup: DeviceSetup): boolean {
  return hasWearable(setup) || setup.iphone;
}

/** Just an iPhone, no watch or ring: the iPhone-only design. */
export function phoneOnly(setup: DeviceSetup): boolean {
  return setup.iphone && !hasWearable(setup);
}

/** A watch whose data comes through Apple Health -- what Connect Apple Health (sync) is for. */
export function needsAppleHealthSync(setup: DeviceSetup): boolean {
  return setup.appleWatch || setup.otherWatch;
}

/** "Apple Watch and iPhone" -- the devices in a setup, named. */
export function setupNames(setup: DeviceSetup): string {
  const names = DEVICE_ORDER.filter((key) => setup[key]).map((key) => DEVICES[key].name);
  if (names.length <= 1) return names[0] ?? 'No devices';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export type MetricKey =
  | 'hrv'
  | 'restingHr'
  | 'heartRate'
  | 'respiratory'
  | 'bloodOxygen'
  | 'temperature'
  | 'vo2max'
  | 'hrRecovery'
  | 'sleep'
  | 'steps'
  | 'readiness';

/** Whether higher is the better direction for a metric's trend arrow -- or neither. */
export type Better = 'higher' | 'lower' | 'neither';

export interface MetricInfo {
  key: MetricKey;
  /** The metric as the server stores it (health_metric_definitions). */
  stored: string;
  name: string;
  /** Its short name, for a small tile. */
  short: string;
  /** The unit shown after a figure ('' where the figure says it: "7h 42m"). */
  unit: string;
  better: Better;
  /** Which devices can give it. */
  sources: DeviceKey[];
  /** What it is, in two sentences at most. */
  about: string;
  icon: 'activity' | 'heart' | 'wind' | 'droplet' | 'thermometer' | 'trending-up' | 'moon' | 'zap';
  /** A stored value as shown, without its unit. */
  format: (value: number) => string;
  /** A difference as shown, signed, with its unit where it reads better: "+4 ms", "−18m". */
  formatChange: (difference: number) => string;
  /**
   * How an Oura Ring measures the same thing as a metric of its own (Apple Watch's HRV is SDNN,
   * Oura's RMSSD; a watch's wrist temperature, a ring's deviation from its baseline) -- shown
   * instead where the ring's is what's kept, never mixed with the watch's (metricInfo).
   */
  oura?: MetricVariant;
  /** A provider's own score (Oura Readiness): shown as it's given, never compared by Progresso. */
  providerScore?: boolean;
}

/** What differs when an Oura Ring measures a metric its own way. */
export type MetricVariant = Pick<MetricInfo, 'stored' | 'about'> &
  Partial<Pick<MetricInfo, 'name' | 'short' | 'format' | 'formatChange'>> & {
    /** Its name inside a sentence, where it differs: "temperature". */
    sentence?: string;
  };

const MINUS = '−';

function signed(difference: number, text: string): string {
  return `${difference < 0 ? MINUS : '+'}${text}`;
}

function whole(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

function oneDecimal(value: number): string {
  return value.toFixed(1);
}

/** "+0.3", "−0.2" -- a figure that's itself a difference. */
function signedOneDecimal(value: number): string {
  const text = oneDecimal(Math.abs(value));
  return text === oneDecimal(0) ? text : `${value < 0 ? MINUS : '+'}${text}`;
}

/** Seconds as "7h 42m" (or "42m"). */
export function hoursMinutes(seconds: number): string {
  const minutes = Math.round(Math.abs(seconds) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** A time of day as a clock says it: "11:14 PM". */
export function clockTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export const METRICS: Record<MetricKey, MetricInfo> = {
  hrv: {
    key: 'hrv',
    stored: 'hrv_sdnn_ms',
    name: 'Heart Rate Variability',
    short: 'HRV',
    unit: 'ms',
    better: 'higher',
    sources: ['appleWatch', 'otherWatch', 'oura'],
    about:
      'The small changes in time between heartbeats, measured while you rest. It varies a lot from person to person, so it means most against your own figures.',
    icon: 'activity',
    format: whole,
    formatChange: (d) => signed(d, `${whole(Math.abs(d))} ms`),
    oura: {
      stored: 'hrv_rmssd_ms',
      about:
        'The small changes in time between heartbeats, measured by your Oura Ring while you sleep. Oura measures it its own way (RMSSD), so it’s only compared with your ring’s own figures, never a watch’s.',
    },
  },
  restingHr: {
    key: 'restingHr',
    stored: 'resting_hr_bpm',
    name: 'Resting Heart Rate',
    short: 'Resting HR',
    unit: 'bpm',
    better: 'lower',
    sources: ['appleWatch', 'otherWatch', 'oura'],
    about:
      'Your heart rate at its calmest, usually measured overnight. Sleep, stress, illness and hard training can all nudge it.',
    icon: 'heart',
    format: whole,
    formatChange: (d) => signed(d, `${whole(Math.abs(d))} bpm`),
  },
  heartRate: {
    key: 'heartRate',
    stored: 'heart_rate_avg_bpm',
    name: 'Heart Rate',
    short: 'Heart Rate',
    unit: 'bpm',
    better: 'neither',
    sources: ['appleWatch', 'otherWatch'],
    about: 'Your average heart rate through the day, from your watch.',
    icon: 'heart',
    format: whole,
    formatChange: (d) => signed(d, `${whole(Math.abs(d))} bpm`),
  },
  respiratory: {
    key: 'respiratory',
    stored: 'respiratory_rate',
    name: 'Respiratory Rate',
    short: 'Respiratory',
    unit: 'br/min',
    better: 'neither',
    sources: ['appleWatch', 'oura'],
    about: 'How many breaths you take a minute while you sleep. It tends to stay very steady.',
    icon: 'wind',
    format: oneDecimal,
    formatChange: (d) => signed(d, oneDecimal(Math.abs(d))),
  },
  bloodOxygen: {
    key: 'bloodOxygen',
    stored: 'spo2_pct',
    name: 'Blood Oxygen',
    short: 'Blood Oxygen',
    unit: '%',
    better: 'neither',
    sources: ['appleWatch', 'oura'],
    about:
      'An estimate of the oxygen in your blood, where your watch or ring measures it. Wearables are not medical devices.',
    icon: 'droplet',
    format: whole,
    formatChange: (d) => signed(d, `${whole(Math.abs(d))}%`),
  },
  temperature: {
    key: 'temperature',
    stored: 'wrist_temp_c',
    name: 'Wrist Temperature',
    short: 'Wrist Temp',
    unit: '°C',
    better: 'neither',
    sources: ['appleWatch', 'oura'],
    about:
      'Your wrist’s temperature while you sleep, from Apple Watch. A change from night to night says more than the figure itself; it isn’t a body temperature reading.',
    icon: 'thermometer',
    format: oneDecimal,
    formatChange: (d) => signed(d, `${oneDecimal(Math.abs(d))} °C`),
    oura: {
      stored: 'temp_deviation_c',
      name: 'Temperature Deviation',
      short: 'Temperature',
      sentence: 'temperature',
      about:
        'How far your temperature while you sleep is from your own baseline, from your Oura Ring. It isn’t a body temperature reading.',
      format: signedOneDecimal,
    },
  },
  vo2max: {
    key: 'vo2max',
    stored: 'vo2max',
    name: 'VO₂ Max',
    short: 'VO₂ Max',
    unit: 'ml/kg/min',
    better: 'higher',
    sources: ['appleWatch'],
    about:
      'An estimate of your cardio fitness, made by Apple Watch from outdoor walks and runs. An estimate, not a lab test.',
    icon: 'trending-up',
    format: oneDecimal,
    formatChange: (d) => signed(d, oneDecimal(Math.abs(d))),
  },
  hrRecovery: {
    key: 'hrRecovery',
    stored: 'hr_recovery_bpm',
    name: 'Heart Rate Recovery',
    short: 'HR Recovery',
    unit: 'bpm',
    better: 'higher',
    sources: ['appleWatch'],
    about: 'How far your heart rate drops in the minute after a workout ends.',
    icon: 'zap',
    format: whole,
    formatChange: (d) => signed(d, `${whole(Math.abs(d))} bpm`),
  },
  sleep: {
    key: 'sleep',
    stored: 'sleep_asleep_s',
    name: 'Sleep Duration',
    short: 'Sleep',
    unit: '',
    better: 'neither',
    sources: ['appleWatch', 'otherWatch', 'oura'],
    about: 'Time asleep, not counting time awake in bed.',
    icon: 'moon',
    format: hoursMinutes,
    formatChange: (d) => signed(d, hoursMinutes(d)),
  },
  steps: {
    key: 'steps',
    stored: 'steps',
    name: 'Steps',
    short: 'Steps',
    unit: 'steps',
    better: 'neither',
    sources: ['iphone', 'appleWatch', 'otherWatch', 'oura'],
    about: 'Every step your phone, watch or ring counted that day.',
    icon: 'activity',
    format: whole,
    formatChange: (d) => signed(d, whole(Math.abs(d))),
  },
  readiness: {
    key: 'readiness',
    stored: 'oura_readiness',
    name: 'Oura Readiness',
    short: 'Readiness',
    unit: '',
    better: 'higher',
    sources: ['oura'],
    about:
      'Oura’s own readiness score, from 0 to 100, worked out by Oura from your sleep, heart rate variability, temperature and activity. It’s shown as Oura gives it; Progresso makes no score of its own.',
    icon: 'zap',
    format: whole,
    formatChange: (d) => signed(d, whole(Math.abs(d))),
    providerScore: true,
  },
};

/** The metrics someone's devices can give. */
export function metricsFor(setup: DeviceSetup): MetricKey[] {
  return (Object.keys(METRICS) as MetricKey[]).filter((key) =>
    METRICS[key].sources.some((device) => setup[device]),
  );
}

/** Where a stored value came from, as Health names it: its device, else its source. */
export function sourceLabel(source: string, device: string | null): string {
  if (device) return device;
  if (source === 'apple_health') return 'Apple Health';
  if (source === 'oura') return 'Oura';
  return 'Logged by you';
}

/** A connection's state, as Health shows it. */
export type ConnectionState = 'connected' | 'notConnected' | 'syncing' | 'permission' | 'issue';
