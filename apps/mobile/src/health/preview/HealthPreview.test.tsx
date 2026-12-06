import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import { haptic } from '../../design/haptics';
import { CLIENT_PROGRESS_SECTIONS, ownProgressSections } from '../../progress/progressSections';
import { HealthPreviewScreen } from '../../screens/HealthPreviewScreen';
import { buildHealthSummary, healthWindow, type HealthSummary } from '../data/healthSummary';
import type { HealthDailyRow, HealthNightRow } from '../data/healthQueries';
import { useHealthData } from '../data/useHealthData';
import { useHealthSetup, type HealthSetup } from '../data/useHealthSetup';
import { askForIPhoneHealth } from '../iphone/iphoneHealthRead';
import {
  syncAppleHealth,
  useAppleHealthSync,
  type AppleHealthSyncState,
} from '../sync/appleHealthSyncStore';
import { HealthOverview } from './HealthOverview';
import { heartHighlights } from './WearableOverview';
import { periodFigures } from '../pages/MetricPage';
import { sectionsFor } from '../pages/SetupPage';
import { NO_DEVICES, setupNames, type DeviceSetup, type MetricKey } from './healthCatalog';
import type { HealthPage } from './healthPreview';
import { RECOVERY_NOTE } from '../data/recovery';
import { connectOura, type OuraState } from '../oura/ouraStore';
import { saveHealthPreference } from '../data/healthQueries';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));
jest.mock('../../design/haptics', () => ({ haptic: jest.fn() }));
jest.mock('../data/useHealthSetup', () => ({ useHealthSetup: jest.fn() }));
jest.mock('../data/useHealthData', () => ({ useHealthData: jest.fn() }));
jest.mock('../data/healthQueries', () => ({
  ...jest.requireActual('../data/healthQueries'),
  saveHealthPreference: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../sync/appleHealthSyncStore', () => ({
  useAppleHealthSync: jest.fn(),
  syncAppleHealth: jest.fn(),
  disconnectAppleHealthSync: jest.fn(),
  connectedHere: jest.fn(() => true),
}));
// Oura (Phase 4): Coming Soon unless a test opens it, as a development build does.
let mockOuraOpen = false;
jest.mock('../oura/ouraAvailability', () => ({
  get OURA_OPEN() {
    return mockOuraOpen;
  },
}));
let mockOura: OuraState;
jest.mock('../oura/ouraStore', () => ({
  useOura: () => mockOura,
  ouraConnected: (s: OuraState) => s.connection !== null && s.connection.status !== 'disconnected',
  connectOura: jest.fn().mockResolvedValue(true),
  syncOura: jest.fn(),
  disconnectOura: jest.fn(),
}));
jest.mock('../iphone/iphoneHealthRead', () => ({
  ...jest.requireActual('../iphone/iphoneHealthRead'),
  askForIPhoneHealth: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../progress/AllTimeStatsProvider', () => ({
  useAllTimeStats: () => ({
    allWorkouts: [{ performedAt: new Date().toISOString() }],
    allSetHistory: [],
  }),
}));
jest.mock('../../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ weightUnit: 'kg' }),
}));

const ACCENT = '#D99A50';
const NOW = new Date();
const { days } = healthWindow(NOW);
const today = days[days.length - 1]!;
const daysAgo = (n: number) => days[days.length - 1 - n]!;

const setups: Record<string, DeviceSetup> = {
  nothing: NO_DEVICES,
  phone: { ...NO_DEVICES, iphone: true },
  watch: { ...NO_DEVICES, iphone: true, appleWatch: true },
  otherWatch: { ...NO_DEVICES, iphone: true, otherWatch: true },
};

function row(metric: string, day: string, value: number): HealthDailyRow {
  return { metric, day, value, source: 'apple_health', device: 'Apple Watch' };
}

const NIGHT: HealthNightRow = {
  day: today,
  source: 'apple_health',
  device: 'Apple Watch',
  startedAt: new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - 1, 22, 50).toISOString(),
  endedAt: new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 6, 50).toISOString(),
  inBedS: 8 * 3600,
  asleepS: 7 * 3600 + 30 * 60,
  awakeS: 30 * 60,
  remS: 90 * 60,
  lightS: 4 * 3600,
  deepS: 2 * 3600,
};

/** A week of an Apple Watch's data, today's HRV up on the days before. */
function watchSummary(): HealthSummary {
  const rows: HealthDailyRow[] = [];
  for (let n = 0; n <= 13; n += 1) {
    rows.push(row('hrv_sdnn_ms', daysAgo(n), n === 0 ? 62 : 58));
    rows.push(row('resting_hr_bpm', daysAgo(n), 54));
    rows.push(row('steps', daysAgo(n), n === 0 ? 8412 : 8000));
    rows.push(row('sleep_asleep_s', daysAgo(n), 7 * 3600 + 30 * 60));
  }
  rows.push(row('vo2max', daysAgo(2), 47.2));
  rows.push(row('active_energy_kcal', today, 486));
  return buildHealthSummary(rows, [NIGHT], NOW);
}

/**
 * Six weeks of an Apple Watch's data -- enough for a usual -- the last three days HRV below it
 * and resting heart rate above.
 */
function monthSummary(): HealthSummary {
  const rows: HealthDailyRow[] = [];
  for (let n = 0; n <= 40; n += 1) {
    rows.push(row('hrv_sdnn_ms', daysAgo(n), n <= 2 ? 45 : 58));
    rows.push(row('resting_hr_bpm', daysAgo(n), n <= 2 ? 62 : 54));
    rows.push(row('steps', daysAgo(n), n === 0 ? 8412 : 8000));
    rows.push(row('sleep_asleep_s', daysAgo(n), 7 * 3600 + 30 * 60));
  }
  return buildHealthSummary(rows, [NIGHT], NOW);
}

const CONNECTED: AppleHealthSyncState = {
  available: true,
  asked: true,
  connection: {
    status: 'connected',
    devices: ['iPhone', 'Apple Watch'],
    connectedAt: NOW.toISOString(),
    lastSyncedAt: new Date(NOW.getTime() - 5 * 60_000).toISOString(),
    lastError: null,
  },
  loaded: true,
  phase: 'idle',
  lastSync: null,
  error: null,
  latest: [],
};

function given({
  setup,
  summary = null,
  sync = CONNECTED,
  error = null,
  save = jest.fn().mockResolvedValue(undefined),
}: {
  setup: DeviceSetup | null;
  summary?: HealthSummary | null;
  sync?: AppleHealthSyncState;
  error?: string | null;
  save?: jest.Mock;
}) {
  const retry = jest.fn();
  jest.mocked(useHealthSetup).mockReturnValue({
    loaded: true,
    setup,
    error: null,
    retry: jest.fn(),
    save,
  } as HealthSetup);
  jest.mocked(useHealthData).mockReturnValue({ summary, loading: false, error, retry });
  jest.mocked(useAppleHealthSync).mockReturnValue(sync);
  return { save, retry };
}

function renderOverview() {
  const onOpen = jest.fn();
  const connectAppleHealth = jest.fn();
  render(
    <HealthOverview accent={ACCENT} onOpen={onOpen} connectAppleHealth={connectAppleHealth} />,
  );
  return { onOpen, connectAppleHealth };
}

function renderPage(page: HealthPage, metric?: MetricKey) {
  const navigation = { push: jest.fn(), goBack: jest.fn(), navigate: jest.fn() };
  render(
    <HealthPreviewScreen
      navigation={navigation as never}
      route={{ key: 'k', name: 'HealthPreview', params: { page, metric } } as never}
    />,
  );
  return navigation;
}

const OURA_NONE: OuraState = {
  connection: null,
  loaded: true,
  phase: 'idle',
  lastSyncAt: null,
  error: null,
  latest: [],
};

const OURA_CONNECTED: OuraState = {
  ...OURA_NONE,
  connection: {
    status: 'connected',
    devices: ['Oura Ring Gen 3'],
    granted: ['daily_activity', 'daily_readiness', 'daily_spo2', 'sleep'],
    lastSyncedAt: new Date(NOW.getTime() - 10 * 60_000).toISOString(),
    lastError: null,
  },
  latest: [{ metric: 'oura_readiness', day: today, value: 84 }],
};

/** Six weeks of an Oura Ring's own figures: its HRV (RMSSD), temperature and its score. */
function ringSummary(): HealthSummary {
  const ring = (metric: string, day: string, value: number): HealthDailyRow => ({
    metric,
    day,
    value,
    source: 'oura',
    device: 'Oura Ring Gen 3',
  });
  const rows: HealthDailyRow[] = [];
  for (let n = 0; n <= 40; n += 1) {
    rows.push(ring('hrv_rmssd_ms', daysAgo(n), n === 0 ? 30 : 44));
    rows.push(ring('resting_hr_bpm', daysAgo(n), 52));
    rows.push(ring('temp_deviation_c', daysAgo(n), n === 0 ? 0.6 : 0));
    rows.push(ring('oura_readiness', daysAgo(n), n === 0 ? 61 : 80));
  }
  return buildHealthSummary(rows, [], NOW);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOuraOpen = false;
  mockOura = OURA_NONE;
});

describe('where Health shows', () => {
  it('in development builds while it’s being finished, on iPhone, never on a trainer’s view', () => {
    expect(ownProgressSections(true, false).map((s) => s.key)).not.toContain('Health');
    expect(ownProgressSections(false, true).map((s) => s.key)).toContain('Health');
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      expect(ownProgressSections(false, true).map((s) => s.key)).not.toContain('Health');
      expect(ownProgressSections(true, true).map((s) => s.key)).toContain('Health');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
    expect(CLIENT_PROGRESS_SECTIONS.map((s) => s.key)).not.toContain('Health');
  });
});

describe('Health’s overview, made for each person’s devices', () => {
  it('starts from their training with Set Up Health before they’ve set it up', () => {
    given({ setup: null });
    const { onOpen } = renderOverview();

    expect(screen.getByTestId('health-set-up')).toBeTruthy();
    expect(screen.getByTestId('health-training-title')).toHaveTextContent(/Workout this week/);
    expect(screen.getByTestId('health-training-title-value')).toHaveTextContent('1');
    fireEvent.press(screen.getByTestId('health-set-up-button'));
    expect(onOpen).toHaveBeenCalledWith('setup', undefined);
  });

  it('is their training alone, a device a tap away, with nothing to connect', () => {
    given({ setup: setups.nothing });
    renderOverview();

    expect(screen.queryByTestId('health-set-up')).toBeNull();
    expect(screen.getByTestId('health-add-wearable')).toBeTruthy();
    expect(screen.queryByTestId('health-sleep')).toBeNull();
  });

  it('is iPhone-only Health for just an iPhone -- no sleep, no heart', () => {
    given({ setup: setups.phone });
    renderOverview();

    expect(screen.getByTestId('iphone-health')).toBeTruthy();
    expect(screen.queryByTestId('health-sleep')).toBeNull();
    expect(screen.queryByTestId('health-heart-hrv')).toBeNull();
  });

  it('asks to connect Apple Health for a watch not connected yet', () => {
    given({ setup: setups.watch, sync: { ...CONNECTED, connection: null } });
    const { connectAppleHealth } = renderOverview();

    fireEvent.press(screen.getByTestId('health-connect-button'));
    expect(connectAppleHealth).toHaveBeenCalled();
    expect(screen.getByTestId('health-training')).toBeTruthy();
  });

  it('shows the watch’s real figures, each against the 7 days before', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderOverview();

    expect(screen.getByTestId('health-signal-hrv')).toHaveTextContent(/62.*ms.*\+4 ms/);
    expect(screen.getByTestId('health-signal-restingHr')).toHaveTextContent(/54.*Same/);
    // Last night leads (Harbir's pick): asleep, then the time in bed and the night's hours.
    expect(screen.getByTestId('health-sleep-value')).toHaveTextContent('7h 30m');
    expect(screen.getByTestId('health-day')).toHaveTextContent('Today');
    expect(screen.getByTestId('health-sleep-night')).toHaveTextContent(/8h 0m in bed · .+ – .+/);
    expect(screen.getByTestId('health-activity')).toHaveTextContent(/Steps.*8,412/);
    // No columns or stage bar on the overview: figures as widgets.
    expect(screen.queryByTestId('health-sleep-stages')).toBeNull();
    expect(screen.getByTestId('health-activity-source')).toHaveTextContent('Apple Watch');
    // VO₂ Max is from two days ago: shown, with its day.
    expect(screen.getByTestId('health-heart-vo2max')).toHaveTextContent(/47\.2.*ml\/kg\/min/);
    expect(screen.getByTestId('health-devices')).toHaveTextContent(
      /Apple Watch and iPhone|iPhone and Apple Watch/,
    );
    expect(screen.getByTestId('health-devices')).toHaveTextContent(/synced 5 min ago/);
    // No readiness score of Progresso's own.
    expect(screen.queryByText(/readiness/i)).toBeNull();
  });

  it('reads each signal against its usual, names them in a line, and says what stands out', () => {
    given({ setup: setups.watch, summary: monthSummary() });
    const { onOpen } = renderOverview();

    expect(screen.getByTestId('health-signal-hrv')).toHaveTextContent(/45.*ms.*Below usual/);
    expect(screen.getByTestId('health-signal-restingHr')).toHaveTextContent(/62.*Above usual/);
    expect(screen.getByTestId('health-signal-sleep')).toHaveTextContent(/Within usual/);
    expect(screen.getByTestId('health-recovery-line')).toHaveTextContent(
      'HRV below and resting heart rate above your usual',
    );
    expect(screen.getByTestId('health-recovery-note')).toHaveTextContent(RECOVERY_NOTE);
    expect(screen.getByTestId('health-insight-outside-hrv')).toHaveTextContent(
      /HRV has been below your usual for 3 days/,
    );
    expect(screen.getByTestId('health-insight-outside-restingHr')).toBeTruthy();
    fireEvent.press(screen.getByTestId('health-insights'));
    expect(onOpen.mock.calls[0]?.[0]).toBe('insights');
    // Still no score of Progresso's own.
    expect(screen.queryByText(/readiness|score/i)).toBeNull();
  });

  it('shows no insights before there’s enough to say', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderOverview();

    expect(screen.queryByTestId('health-insights')).toBeNull();
    expect(screen.queryByTestId('health-recovery-line')).toBeNull();
  });

  it('moves back a day, its figures that day’s', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderOverview();

    jest.mocked(haptic).mockClear();
    fireEvent.press(screen.getByTestId('health-day-back'));
    expect(haptic).toHaveBeenCalledWith('selection');
    expect(screen.getByTestId('health-day')).toHaveTextContent('Yesterday');
    expect(screen.getByTestId('health-activity')).toHaveTextContent(/Steps.*8,000/);
    // Last night ended today; yesterday's morning has no night kept.
    expect(screen.getByTestId('health-sleep-value')).toHaveTextContent('—');
  });

  it('says nothing has come in yet, with Sync Now', () => {
    given({ setup: setups.watch, summary: buildHealthSummary([], [], NOW) });
    renderOverview();

    fireEvent.press(screen.getByTestId('health-sync-now'));
    expect(syncAppleHealth).toHaveBeenCalledWith('manual');
  });

  it('shows a failed read, with Try Again', () => {
    const { retry } = given({ setup: setups.watch, error: 'Network request failed' });
    renderOverview();

    expect(screen.getByTestId('health-error')).toHaveTextContent(/Network request failed/);
    fireEvent.press(screen.getByText('Try Again'));
    expect(retry).toHaveBeenCalled();
  });
});

describe('Health’s pages', () => {
  it('Recovery: the signals, this week against last, and no score', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('recovery');

    expect(screen.getByTestId('health-recovery-signals')).toHaveTextContent(/HRV/);
    expect(screen.getByTestId('health-recovery-hrv')).toBeTruthy();
    expect(screen.getByTestId('health-recovery-workouts')).toHaveTextContent('1 workout');
    expect(screen.getByText(/doesn’t make one of its own/)).toBeTruthy();
  });

  it('Recovery: each signal against its usual, named in one line', () => {
    given({ setup: setups.watch, summary: monthSummary() });
    renderPage('recovery');

    expect(screen.getByTestId('health-recovery-line')).toHaveTextContent(
      'HRV below and resting heart rate above your usual',
    );
    expect(screen.getByText(RECOVERY_NOTE)).toBeTruthy();
    expect(screen.getByTestId('health-recovery-hrv')).toHaveTextContent(/Below usual/);
  });

  it('Sleep: last night, its stages -- Apple’s Core for light -- and the week', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('sleep');

    expect(screen.getByTestId('health-sleep-asleep')).toHaveTextContent('7h 30m');
    expect(screen.getByTestId('health-sleep-stages')).toHaveTextContent(/Core/);
    expect(screen.getByTestId('health-sleep-stages')).toHaveTextContent(/Deep/);
    expect(screen.getByTestId('health-sleep-week')).toBeTruthy();
  });

  it('Heart: only what their watch measured', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('heart');

    expect(screen.getByTestId('health-heart-restingHr')).toBeTruthy();
    expect(screen.getByTestId('health-heart-vo2max')).toBeTruthy();
    expect(screen.queryByTestId('health-heart-bloodOxygen')).toBeNull();
  });

  it('a metric: its figure, against the 7 days before, and its periods', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('metric', 'hrv');

    expect(screen.getByTestId('health-metric-value')).toHaveTextContent('62 ms');
    expect(screen.getByText('7% above the 7 days before')).toBeTruthy();
    // 13 of the 30 days before have a reading: the usual is still being learned.
    expect(screen.getByText('Learning your usual · 13 of 14 days')).toBeTruthy();
    // Its days as widgets, never columns.
    expect(screen.getByTestId('health-metric-average')).toBeTruthy();
    expect(screen.queryByTestId('health-metric-columns')).toBeNull();
    fireEvent.press(screen.getByTestId('health-metric-period-90'));
    expect(screen.getByTestId('health-metric-measured')).toHaveTextContent(/Days measured/);
  });

  it('a metric: its usual range, under its average too', () => {
    given({ setup: setups.watch, summary: monthSummary() });
    renderPage('metric', 'hrv');

    expect(screen.getByTestId('health-metric-usual')).toHaveTextContent(
      'Your usual: 55–61 ms · from the 30 days before',
    );
    expect(screen.getByTestId('health-metric-average-note')).toHaveTextContent('Usual 55–61');
  });

  it('a metric measured now and then: against the reading before', () => {
    const summary = buildHealthSummary(
      [row('vo2max', daysAgo(20), 46), row('vo2max', daysAgo(2), 47.2)],
      [],
      NOW,
    );
    given({ setup: setups.watch, summary });
    renderPage('metric', 'vo2max');

    expect(screen.getByText('Against the reading before')).toBeTruthy();
    expect(screen.getByText('+1.2')).toBeTruthy();
  });

  it('Insights: every one, each with what it’s drawn from', () => {
    given({ setup: setups.watch, summary: monthSummary() });
    renderPage('insights');

    expect(screen.getByTestId('health-insight-outside-hrv')).toHaveTextContent(
      /HRV · 3 days against your usual/,
    );
    expect(screen.getByTestId('health-insight-outside-restingHr')).toHaveTextContent(
      /Resting heart rate has been above your usual for 3 days/,
    );
    expect(screen.getByText(/never why or what to do/)).toBeTruthy();
  });

  it('Insights: says when nothing stands out yet, and needs a watch', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('insights');
    expect(screen.getByTestId('health-insights-empty')).toBeTruthy();

    given({ setup: setups.phone });
    renderPage('insights');
    expect(screen.getByTestId('health-insights-none')).toBeTruthy();
  });

  it('Activity: steps, and the watch’s day', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('activity');

    expect(screen.getByTestId('health-activity-today')).toHaveTextContent(/486/);
  });

  it('Devices: what they use, Apple Health’s real card, and Oura Coming Soon', () => {
    given({ setup: setups.watch, summary: watchSummary() });
    renderPage('devices');

    expect(screen.getByTestId('health-devices-mine')).toHaveTextContent(/Apple Watch/);
    expect(screen.getByTestId('health-device-oura-coming-soon')).toHaveTextContent('Coming Soon');
  });

  it('Devices for just an iPhone says it’s read on the phone, never stored', () => {
    given({ setup: setups.phone });
    renderPage('devices');

    expect(screen.getByTestId('health-device-iphone')).toHaveTextContent(/never stored/);
  });

  it('shows a page’s failed read, with Try Again', () => {
    const { retry } = given({ setup: setups.watch, error: 'Offline' });
    renderPage('sleep');

    expect(screen.getByTestId('health-page-error')).toHaveTextContent(/Offline/);
    fireEvent.press(screen.getByText('Try Again'));
    expect(retry).toHaveBeenCalled();
  });
});

describe('an Oura Ring (Phase 4, development builds)', () => {
  const ringOnly = { ...NO_DEVICES, oura: true };

  beforeEach(() => {
    mockOuraOpen = true;
  });

  it('asks to connect Oura where a ring is all they use', () => {
    given({ setup: ringOnly, sync: { ...CONNECTED, connection: null } });
    renderOverview();

    expect(screen.getByTestId('health-connect')).toHaveTextContent(/your ring’s data/);
    expect(screen.queryByTestId('health-connect-button')).toBeNull();
    expect(screen.getByTestId('health-connect-oura')).toBeTruthy();
  });

  it('shows the ring’s own HRV and temperature, against its own usual', () => {
    mockOura = OURA_CONNECTED;
    given({ setup: ringOnly, summary: ringSummary(), sync: { ...CONNECTED, connection: null } });
    renderPage('heart');

    expect(screen.getByTestId('health-heart-hrv')).toHaveTextContent(/30/);
    expect(screen.getByTestId('health-heart-hrv')).toHaveTextContent(/Below usual/);
    expect(screen.getByTestId('health-heart-temperature')).toHaveTextContent(/Temperature/);
    expect(screen.getByTestId('health-heart-temperature')).toHaveTextContent(/\+0\.6/);
  });

  it('shows Oura’s Readiness as Oura’s own, never compared, above the signals', () => {
    mockOura = OURA_CONNECTED;
    given({ setup: ringOnly, summary: ringSummary(), sync: { ...CONNECTED, connection: null } });
    renderPage('recovery');

    const readiness = screen.getByTestId('health-recovery-readiness');
    expect(readiness).toHaveTextContent(/Oura Readiness/);
    expect(readiness).toHaveTextContent(/61/);
    expect(readiness).not.toHaveTextContent(/usual|Same|−/);
    expect(screen.getByTestId('health-recovery-line')).toHaveTextContent(
      'HRV below and temperature above your usual',
    );
  });

  it('Devices: the ring’s real card -- connected, what came in, Sync Now and Disconnect', () => {
    mockOura = OURA_CONNECTED;
    given({ setup: ringOnly, summary: ringSummary() });
    renderPage('devices');

    expect(screen.queryByTestId('health-device-oura-coming-soon')).toBeNull();
    expect(screen.getByTestId('oura-synced')).toHaveTextContent('Synced 10 min ago');
    expect(screen.getByTestId('oura-devices')).toHaveTextContent('Oura Ring Gen 3');
    expect(screen.getByTestId('oura-value-oura_readiness')).toHaveTextContent(/Oura Readiness/);
    expect(screen.getByTestId('oura-sync-now')).toBeTruthy();
    expect(screen.getByTestId('oura-disconnect')).toBeTruthy();
  });

  it('says what’s read before connecting, then signs in to Oura', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    given({ setup: null });
    renderPage('setup');

    fireEvent.press(screen.getByTestId('health-setup-oura'));
    fireEvent.press(screen.getByTestId('health-setup-continue'));
    fireEvent.press(screen.getByTestId('health-setup-oura-connect'));
    const [title, message, buttons] = alert.mock.calls[0]!;
    expect(title).toBe('Connect Oura');
    expect(message).toMatch(/choose what to share/);
    buttons!.find((b) => b.text === 'Continue')!.onPress!();
    expect(connectOura).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('lets them choose which device a figure comes from where both measured it (Phase 7)', async () => {
    mockOura = OURA_CONNECTED;
    const watchAndRing = { ...NO_DEVICES, iphone: true, appleWatch: true, oura: true };
    const ring = ringSummary();
    const summary = buildHealthSummary(
      [
        ...Object.entries(ring.values).flatMap(([metric, series]) =>
          series.flatMap((v, i) =>
            v
              ? [{ metric, day: ring.days[i]!, value: v.value, source: v.source, device: v.device }]
              : [],
          ),
        ),
        row('hrv_sdnn_ms', today, 62),
      ],
      [],
      NOW,
    );
    const { retry } = given({ setup: watchAndRing, summary });
    const navigation = { push: jest.fn(), goBack: jest.fn(), navigate: jest.fn() };
    render(
      <HealthPreviewScreen
        navigation={navigation as never}
        route={
          { key: 'k', name: 'HealthPreview', params: { page: 'metric', metric: 'hrv' } } as never
        }
      />,
    );

    expect(screen.getByTestId('health-metric-source')).toHaveTextContent(/one is shown at a time/);
    fireEvent.press(screen.getByText('Apple Health'));
    await waitFor(() =>
      expect(saveHealthPreference).toHaveBeenCalledWith('hrv_sdnn_ms', 'apple_health'),
    );
    await waitFor(() => expect(retry).toHaveBeenCalled());
  });

  it('lists a day’s naps under its night, never in it (Phase 7)', () => {
    mockOura = OURA_CONNECTED;
    const start = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 14, 10);
    const summary = buildHealthSummary(
      [row('sleep_asleep_s', today, 7 * 3600 + 30 * 60)],
      [
        NIGHT,
        {
          ...NIGHT,
          startedAt: start.toISOString(),
          endedAt: new Date(start.getTime() + 35 * 60_000).toISOString(),
          inBedS: 35 * 60,
          asleepS: 35 * 60,
          isNap: true,
        },
      ],
      NOW,
    );
    given({ setup: setups.watch, summary });
    renderPage('sleep');

    expect(screen.getByTestId('health-sleep-asleep')).toHaveTextContent('7h 30m');
    expect(screen.getByTestId('health-sleep-nap-0')).toHaveTextContent(/2:10 PM.*35m/);
  });

  it('asks to reconnect where Oura’s access was removed', () => {
    mockOura = {
      ...OURA_CONNECTED,
      connection: {
        ...OURA_CONNECTED.connection!,
        status: 'permission_required',
        lastError: 'Oura access was removed. Reconnect Oura to sync again.',
      },
    };
    given({ setup: ringOnly });
    renderPage('devices');

    expect(screen.getByTestId('oura-error')).toHaveTextContent(/Reconnect Oura/);
    expect(screen.getByTestId('oura-connect')).toHaveTextContent('Reconnect Oura');
    expect(screen.getByTestId('status-permission')).toBeTruthy();
  });
});

describe('Set Up Health', () => {
  it('saves just an iPhone, asking Apple Health on the way', async () => {
    const { save } = given({ setup: null });
    const navigation = renderPage('setup');

    fireEvent.press(screen.getByTestId('health-setup-iphone'));
    fireEvent.press(screen.getByTestId('health-setup-continue'));
    fireEvent.press(screen.getByTestId('health-setup-allow-iphone'));
    await waitFor(() => expect(askForIPhoneHealth).toHaveBeenCalled());
    expect(await screen.findByTestId('health-setup-connected')).toBeTruthy();
    fireEvent.press(screen.getByTestId('health-setup-next'));
    expect(screen.getByTestId('health-setup-summary')).toHaveTextContent(
      /Activity and how you walk/,
    );
    fireEvent.press(screen.getByTestId('health-setup-done'));

    await waitFor(() => expect(save).toHaveBeenCalledWith(setups.phone));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('connects Apple Health for a watch', () => {
    given({ setup: null, sync: { ...CONNECTED, connection: null } });
    const navigation = renderPage('setup');

    fireEvent.press(screen.getByTestId('health-setup-appleWatch'));
    fireEvent.press(screen.getByTestId('health-setup-continue'));
    fireEvent.press(screen.getByTestId('health-setup-connect-apple'));
    expect(navigation.navigate).toHaveBeenCalledWith('AppleHealthConnect');
  });

  it('lists Oura as Coming Soon, never picked', () => {
    given({ setup: null });
    renderPage('setup');

    expect(screen.getByTestId('health-setup-oura-coming-soon')).toBeTruthy();
    fireEvent.press(screen.getByTestId('health-setup-oura'));
    expect(screen.getByTestId('health-setup-continue')).toBeDisabled();
  });

  it('saves None of these straight away, and says so when it can’t save', async () => {
    const save = jest.fn().mockRejectedValue(new Error('Offline'));
    given({ setup: null, save });
    renderPage('setup');

    fireEvent.press(screen.getByTestId('health-setup-none'));
    fireEvent.press(screen.getByTestId('health-setup-continue'));
    fireEvent.press(screen.getByTestId('health-setup-done'));

    await waitFor(() => expect(save).toHaveBeenCalledWith(NO_DEVICES));
    expect(await screen.findByTestId('health-setup-error')).toHaveTextContent('Offline');
  });
});

describe('Health’s helpers', () => {
  it('names a setup, and says what Health will show for it', () => {
    expect(setupNames(setups.watch)).toBe('iPhone and Apple Watch');
    expect(setupNames(NO_DEVICES)).toBe('No devices');
    expect(
      sectionsFor(setups.phone)
        .filter((s) => s.on)
        .map((s) => s.name),
    ).toEqual(['Training', 'Activity and how you walk']);
    expect(sectionsFor(setups.watch).every((s) => s.on)).toBe(true);
  });

  it('puts on the heart’s tiles only what was measured', () => {
    expect(heartHighlights(setups.watch, watchSummary())).toEqual(['restingHr', 'hrv', 'vo2max']);
    expect(heartHighlights(setups.otherWatch, watchSummary())).toEqual(['restingHr', 'hrv']);
  });

  it("sums up a period's days: the average, lowest and highest -- an empty day never a 0", () => {
    const series = [5, null, 8, 3, null, 8, 6];
    expect(periodFigures(series, 30)).toEqual({
      average: 6,
      low: { value: 3, index: 3 },
      // The latest of equals.
      high: { value: 8, index: 5 },
      measured: 5,
    });
    expect(periodFigures(series, 3)).toMatchObject({ measured: 2, average: 7 });
    expect(periodFigures([null, null], 7)).toMatchObject({ measured: 0, low: null, high: null });
  });
});
