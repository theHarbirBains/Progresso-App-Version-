import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppCard } from '../../design/AppCard';
import { Badge } from '../../design/Badge';
import { PrimaryButton, SecondaryButton, TextButton } from '../../design/Button';
import { SegmentedControl } from '../../design/SegmentedControl';
import { StatBlock } from '../../design/StatBlock';
import { Text } from '../../design/Text';
import { colors, fonts, radii, spacing, typeScale, widgetGap } from '../../design/theme';
import { addDays, dayFromKey, dayKey } from '../../lib/dayKey';
import { fromKg } from '../../lib/units';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import {
  computeWeeklySetCounts,
  computeWeeklyVolumeKg,
  computeWeeklyWorkoutCounts,
} from '../../progress/trainingOverTime';
import { useProgressTheme } from '../../progress/useProgressTheme';
import { StepsSection } from '../../progress/StepsSection';
import { withAlpha } from '../../theme/accentColor';
import {
  averageBefore,
  averageBetween,
  averageOf,
  hasData,
  hoursAfterSixPm,
  latestIndex,
  metricInfo,
  readingFor,
  seriesOf,
  shortDay,
  sourceChoice,
  sourceName,
  type HealthSummary,
} from '../data/healthSummary';
import { saveHealthPreference } from '../data/healthQueries';
import { USUAL_MIN_DAYS } from '../data/baselines';
import { insightsFor, trainingDaysOf } from '../data/insights';
import { recoveryLine, SIGNAL_KEYS } from '../data/recovery';
import { askForIPhoneHealth } from '../iphone/iphoneHealthRead';
import { askToConnectOura, OuraCard } from '../oura/OuraCard';
import { OURA_OPEN } from '../oura/ouraAvailability';
import { ouraConnected, useOura } from '../oura/ouraStore';
import { AppleHealthSyncCard } from '../sync/AppleHealthSyncCard';
import { APPLE_HEALTH_SYNC_ENABLED } from '../sync/appleHealthSyncAvailability';
import { useAppleHealthSync } from '../sync/appleHealthSyncStore';
import { Columns, SleepWindows, StackedBar } from './healthCharts';
import {
  anyDevice,
  DEVICE_ORDER,
  DEVICES,
  hasWearable,
  hoursMinutes,
  METRICS,
  metricsFor,
  NO_DEVICES,
  needsAppleHealthSync,
  phoneOnly,
  type DeviceKey,
  type DeviceSetup,
  type MetricKey,
} from './healthCatalog';
import { DeviceChoices, DeviceIcon } from './DeviceChoices';
import { stageColors, stageParts } from './HealthOverview';
import {
  BlockTitle,
  InsightRow,
  MetricRow,
  MetricTile,
  SourceTag,
  StatusPill,
  TrendChip,
} from './healthParts';
import type { HealthPage } from './healthPreview';

// Health's deeper pages (real data since Phase 5), each made for the devices someone said they use
// -- a page never lists what their devices can't give -- and each laid out to be read at a glance:
// one hero, a chart, the few figures behind it. A figure is read against its usual (Phase 6: the
// 30 days before it), the 7 days before while that's learned; recovery's signals are named, never
// scored; insights say what happened, never why or what to do.

export interface PageProps {
  /** What they said they use; null if they've never set Health up. */
  setup: DeviceSetup | null;
  /** What Health keeps for them; null where nothing's been read (no watch connected). */
  summary: HealthSummary | null;
  accent: string;
  open: (page: HealthPage, metric?: MetricKey) => void;
  /** Opens Connect Apple Health (sync). */
  connectAppleHealth?: () => void;
  /** Reads what Health keeps again (after a change made on the page). */
  reload?: () => void;
}

/** A card's title and what's in it. */
function Block({
  title,
  children,
  accent,
  action,
  onAction,
  testID,
}: {
  title?: string;
  children: ReactNode;
  accent: string;
  action?: string;
  onAction?: () => void;
  testID?: string;
}) {
  return (
    <AppCard testID={testID}>
      <View style={styles.block}>
        {title ? (
          <BlockTitle title={title} action={action} onAction={onAction} accent={accent} />
        ) : null}
        {children}
      </View>
    </AppCard>
  );
}

/** One line under a chart or a figure: quiet, never a paragraph. */
function Note({ children }: { children: ReactNode }) {
  return <Text style={styles.note}>{children}</Text>;
}

/** What a device brings, its own data marked. */
function DeviceData({ device, accent }: { device: DeviceKey; accent: string }) {
  const info = DEVICES[device];
  return (
    <View style={styles.chips}>
      {info.unique.map((item) => (
        <View
          key={item}
          style={[styles.chip, { backgroundColor: withAlpha(accent, 0.14) }]}
          accessibilityLabel={`${item}, only from ${info.name}`}
        >
          <Feather name="star" size={10} color={accent} />
          <Text style={[styles.chipText, { color: accent }]}>{item}</Text>
        </View>
      ))}
      {info.provides.map((item) => (
        <View key={item} style={styles.chip}>
          <Text style={styles.chipText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** Where a page has nothing to show for these devices: what it needs, and the way to it. */
function Needs({
  title,
  accent,
  label,
  onPress,
  testID,
}: {
  title: string;
  accent: string;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Block accent={accent} testID={testID}>
      <Text style={styles.title}>{title}</Text>
      <SecondaryButton label={label} onPress={onPress} />
    </Block>
  );
}

/** The last 7 days and the 7 before them, as keys: [from, to] each. */
function lastTwoWeeks(summary: HealthSummary): {
  these: [string, string];
  before: [string, string];
} {
  const days = summary.days;
  const last = days.length - 1;
  return {
    these: [days[Math.max(0, last - 6)]!, days[last]!],
    before: [days[Math.max(0, last - 13)]!, days[Math.max(0, last - 7)]!],
  };
}

/** A metric's last 7 days against the 7 before: "+4 ms", "Same", or null with too little. */
export function weekChange(summary: HealthSummary, key: MetricKey): string | null {
  const info = metricInfo(key, summary);
  const { these, before } = lastTwoWeeks(summary);
  const now = averageBetween(summary, info.stored, these[0], these[1]);
  const then = averageBetween(summary, info.stored, before[0], before[1]);
  if (now === null || then === null) return null;
  const difference = now - then;
  return info.format(Math.abs(difference)) === info.format(0)
    ? 'Same'
    : info.formatChange(difference);
}

// --- Recovery ------------------------------------------------------------------------------

export function RecoveryPage({ setup, summary, accent, open }: PageProps) {
  const { allWorkouts } = useAllTimeStats();
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-recovery-none"
        title="Recovery signals come from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
        accent={accent}
      />
    );
  }
  const last = summary.days.length - 1;
  const available = new Set(metricsFor(setup));
  const keys = SIGNAL_KEYS.filter(
    (key) => available.has(key) && hasData(summary, metricInfo(key, summary).stored),
  );
  // Oura's own score, where a ring gives one: shown as Oura's, above the signals, never compared.
  const readiness =
    available.has('readiness') && hasData(summary, METRICS.readiness.stored)
      ? readingFor('readiness', summary, last)
      : null;
  const heroKeys = (['hrv', 'restingHr', 'sleep'] as MetricKey[]).filter((key) =>
    keys.includes(key),
  );
  const workouts = computeWeeklyWorkoutCounts(allWorkouts, 1)[0]?.value ?? 0;
  const readings = keys.map((key) => readingFor(key, summary, last));
  const recovery = recoveryLine(readings);
  return (
    <>
      {heroKeys.length > 0 ? (
        <AppCard hero testID="health-recovery-signals">
          <View style={styles.block}>
            <Text style={styles.kicker}>THIS WEEK AGAINST LAST</Text>
            <View style={styles.stats}>
              {heroKeys.map((key) => (
                <StatBlock
                  key={key}
                  value={weekChange(summary, key) ?? '—'}
                  label={metricInfo(key, summary).short}
                  valueColor={accent}
                />
              ))}
            </View>
            <Note>
              The signals behind recovery, the last 7 days against the 7 before. No score: Progresso
              doesn’t make one of its own.
            </Note>
          </View>
        </AppCard>
      ) : null}

      <Block title="Signals" accent={accent}>
        {recovery ? (
          <View style={styles.recovery}>
            <Text testID="health-recovery-line" style={styles.secondaryBright}>
              {recovery.line}
            </Text>
            {recovery.note ? <Note>{recovery.note}</Note> : null}
          </View>
        ) : null}
        <View>
          {readiness ? (
            <MetricRow
              testID="health-recovery-readiness"
              reading={readiness}
              accent={accent}
              divider={false}
              onPress={() => open('metric', 'readiness')}
            />
          ) : null}
          {keys.map((key, i) => (
            <MetricRow
              key={key}
              testID={`health-recovery-${key}`}
              reading={readings[i]!}
              accent={accent}
              divider={i > 0 || readiness !== null}
              onPress={() => open('metric', key)}
            />
          ))}
          <View
            style={[styles.trainingRow, (keys.length > 0 || readiness !== null) && styles.divider]}
          >
            <View style={[styles.rowIcon, { backgroundColor: withAlpha(accent, 0.12) }]}>
              <MaterialCommunityIcons name="dumbbell" size={16} color={accent} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.rowName}>Training this week</Text>
              <SourceTag label="Progresso" />
            </View>
            <Text testID="health-recovery-workouts" style={styles.rowValue}>
              {workouts === 1 ? '1 workout' : `${workouts} workouts`}
            </Text>
          </View>
        </View>
      </Block>
    </>
  );
}

// --- Sleep ---------------------------------------------------------------------------------

function clockTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

const STAGE_NAMES: Record<string, string> = { deep: 'Deep', rem: 'REM', awake: 'Awake' };

export function SleepPage({ setup, summary, accent, open }: PageProps) {
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-sleep-none"
        title="Sleep comes from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
        accent={accent}
      />
    );
  }
  const today = summary.days[summary.days.length - 1]!;
  const night = summary.nights[summary.nights.length - 1];
  if (!night) {
    return (
      <Block accent={accent} testID="health-sleep-empty">
        <Text style={styles.title}>No nights yet</Text>
        <Note>Wear your watch or ring to bed, and the night shows here once it syncs.</Note>
      </Block>
    );
  }
  const stages = stageColors(accent);
  const parts = stageParts(night, accent);
  const naps = summary.naps.filter((nap) => nap.day === night.day);
  const week = summary.days.slice(-7);
  const weekNights = week.map((day) => summary.nights.find((n) => n.day === day) ?? null);
  const weekAsleep = weekNights.map((n) => (n?.asleepS != null ? n.asleepS / 3600 : null));
  const windows = weekNights
    .filter((n): n is NonNullable<typeof n> => n !== null)
    .map((n) => ({
      day: dayFromKey(n.day).toLocaleDateString('en-US', { weekday: 'short' }),
      bed: Math.max(0, hoursAfterSixPm(n.start, n.day)),
      wake: Math.min(18, hoursAfterSixPm(n.end, n.day)),
    }));
  const awake =
    night.inBedS !== null && night.asleepS !== null
      ? Math.max(0, night.inBedS - night.asleepS)
      : null;
  return (
    <>
      <AppCard hero testID="health-sleep-hero">
        <View style={styles.block}>
          <Text style={styles.kicker}>
            {night.day === today ? 'LAST NIGHT' : shortDay(night.day, today).toUpperCase()}
          </Text>
          <Text testID="health-sleep-asleep" style={styles.bigValue}>
            {night.asleepS !== null ? hoursMinutes(night.asleepS) : '—'}
          </Text>
          {night.asleepS !== null && awake !== null ? (
            <StackedBar
              height={10}
              parts={[
                { key: 'asleep', value: night.asleepS, color: accent },
                { key: 'awake', value: awake, color: withAlpha(accent, 0.2) },
              ]}
            />
          ) : null}
          <View style={styles.spread}>
            <Text style={styles.caption}>
              Asleep {night.asleepS !== null ? hoursMinutes(night.asleepS) : '—'}
            </Text>
            <Text style={styles.caption}>
              In bed {night.inBedS !== null ? hoursMinutes(night.inBedS) : '—'}
            </Text>
          </View>
          <View style={styles.bedWake}>
            <Feather name="moon" size={14} color={colors.textSecondary} />
            <Text style={styles.secondary}>{clockTime(night.start)}</Text>
            <View style={styles.bedWakeLine} />
            <Feather name="sun" size={14} color={colors.textSecondary} />
            <Text style={styles.secondary}>{clockTime(night.end)}</Text>
          </View>
          <SourceTag label={night.source} />
        </View>
      </AppCard>

      {naps.length > 0 ? (
        <Block title="Naps" accent={accent} testID="health-sleep-naps">
          <View>
            {naps.map((nap, i) => (
              <View
                key={nap.start.toISOString()}
                testID={`health-sleep-nap-${i}`}
                style={[styles.historyRow, i > 0 && styles.divider]}
                accessible
                accessibilityLabel={`Nap, ${clockTime(nap.start)} to ${clockTime(nap.end)}, ${hoursMinutes(nap.asleepS ?? nap.inBedS ?? 0)}`}
              >
                <Text style={styles.historyDay}>
                  {clockTime(nap.start)} – {clockTime(nap.end)}
                </Text>
                <Text style={styles.historyValue}>
                  {hoursMinutes(nap.asleepS ?? nap.inBedS ?? 0)}
                </Text>
              </View>
            ))}
          </View>
          <Note>Apart from the night: never added to its sleep.</Note>
        </Block>
      ) : null}

      {parts.length > 0 ? (
        <Block title="Stages" accent={accent} testID="health-sleep-stages">
          <StackedBar height={14} parts={parts.slice().reverse()} />
          <View style={styles.legend}>
            {parts
              .slice()
              .reverse()
              .map((part) => (
                <View key={part.key} style={styles.legendItem}>
                  <View style={[styles.swatch, { backgroundColor: stages[part.key] }]} />
                  <Text style={styles.legendName}>
                    {/* Apple calls light sleep "Core". */}
                    {part.key === 'light'
                      ? night.source === 'Apple Watch'
                        ? 'Core'
                        : 'Light'
                      : STAGE_NAMES[part.key]}
                  </Text>
                  <Text style={styles.legendValue}>{hoursMinutes(part.value)}</Text>
                </View>
              ))}
          </View>
        </Block>
      ) : null}

      {windows.length > 1 ? (
        <Block title="Bed and wake" accent={accent}>
          <SleepWindows nights={windows} color={accent} />
          <Note>Each night from bedtime to waking, 6 PM to noon.</Note>
        </Block>
      ) : null}

      <Block title="Last 7 nights" accent={accent} testID="health-sleep-week">
        <Columns
          values={weekAsleep}
          labels={week.map((day) =>
            dayFromKey(day).toLocaleDateString('en-US', { weekday: 'narrow' }),
          )}
          highlight={weekAsleep.length - 1}
          height={72}
          color={accent}
          gap={8}
        />
        <Note>Hours asleep. A night with nothing logged is left empty.</Note>
      </Block>

      <Block title="History" accent={accent}>
        <View>
          {summary.nights
            .slice(-5)
            .reverse()
            .map((n, i) => (
              <View key={n.day} style={[styles.historyRow, i > 0 && styles.divider]}>
                <Text style={styles.historyDay}>
                  {n.day === today ? 'Last night' : shortDay(n.day, today)}
                </Text>
                <Text style={styles.historyValue}>
                  {n.asleepS !== null ? hoursMinutes(n.asleepS) : '—'}
                </Text>
              </View>
            ))}
        </View>
      </Block>
    </>
  );
}

// --- Activity ------------------------------------------------------------------------------

export function ActivityPage({ setup, summary, accent, open }: PageProps) {
  if (!setup || !anyDevice(setup)) {
    return (
      <Needs
        testID="health-activity-none"
        title="Activity comes from your phone, a watch or a ring"
        label="Set Up Health"
        onPress={() => open('setup')}
        accent={accent}
      />
    );
  }
  const today = (stored: string): number | null => {
    if (!summary) return null;
    return seriesOf(summary, stored)[summary.days.length - 1] ?? null;
  };
  const distance = today('distance_m');
  const calories = today('active_energy_kcal');
  const exercise = today('exercise_min');
  return (
    <>
      {/* Steps: Apple Health's, read on this phone. */}
      <AppCard testID="health-activity-steps">
        <StepsSection accentColor={accent} embedded />
      </AppCard>

      {summary && hasWearable(setup) ? (
        <Block accent={accent} title="Today" testID="health-activity-today">
          <View style={styles.stats}>
            <StatBlock
              value={calories !== null ? Math.round(calories).toLocaleString('en-US') : '—'}
              label="Active Cal"
              valueColor={accent}
            />
            <StatBlock
              value={exercise !== null ? `${Math.round(exercise)} min` : '—'}
              label="Exercise"
            />
            <StatBlock
              value={distance !== null ? `${(distance / 1000).toFixed(1)} km` : '—'}
              label="Distance"
            />
          </View>
          <Note>Active calories count all of today’s movement, not just workouts.</Note>
        </Block>
      ) : null}
    </>
  );
}

// --- Heart ---------------------------------------------------------------------------------

const HEART_KEYS: MetricKey[] = [
  'restingHr',
  'hrv',
  'heartRate',
  'respiratory',
  'bloodOxygen',
  'temperature',
  'vo2max',
  'hrRecovery',
];

export function HeartPage({ setup, summary, accent, open }: PageProps) {
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-heart-none"
        title="Heart data comes from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
        accent={accent}
      />
    );
  }
  const last = summary.days.length - 1;
  const available = new Set(metricsFor(setup));
  const keys = HEART_KEYS.filter(
    (key) => available.has(key) && hasData(summary, metricInfo(key, summary).stored),
  );
  if (keys.length === 0) {
    return (
      <Block accent={accent} testID="health-heart-empty">
        <Text style={styles.title}>Nothing from your watch or ring yet</Text>
        <Note>Wear it through a day and a night, and it fills in as it syncs.</Note>
      </Block>
    );
  }
  const pairs: MetricKey[][] = [];
  for (let i = 0; i < keys.length; i += 2) pairs.push(keys.slice(i, i + 2));
  return (
    <>
      <Block accent={accent} testID="health-heart">
        <View style={styles.grid}>
          {pairs.map((pair) => (
            <View key={pair.join()} style={styles.gridRow}>
              {pair.map((key) => (
                <MetricTile
                  key={key}
                  testID={`health-heart-${key}`}
                  reading={readingFor(key, summary, last)}
                  accent={accent}
                  onPress={() => open('metric', key)}
                />
              ))}
              {pair.length === 1 ? <View style={styles.flex} /> : null}
            </View>
          ))}
        </View>
      </Block>
      <Note>
        Each against your usual, from the 30 days before (the 7 days before while it’s learned). For
        general fitness, not medical advice. Tap a figure for what it means.
      </Note>
    </>
  );
}

// --- Training & Recovery -------------------------------------------------------------------

const TRAINING_WEEKS = 4;

export function TrainingPage({ setup, summary, accent }: PageProps) {
  const { allWorkouts, allSetHistory } = useAllTimeStats();
  const { weightUnit } = useProgressTheme();
  const wearable = setup !== null && hasWearable(setup) && summary !== null;
  const weeks = useMemo(() => {
    const volume = computeWeeklyVolumeKg(allSetHistory, TRAINING_WEEKS);
    const workouts = computeWeeklyWorkoutCounts(allWorkouts, TRAINING_WEEKS);
    const sets = computeWeeklySetCounts(allSetHistory, TRAINING_WEEKS);
    return volume.map((week, i) => {
      const start = new Date(week.weekStart);
      const from = dayKey(start);
      const to = dayKey(addDays(start, 6));
      return {
        label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        volume: fromKg(week.value, weightUnit),
        workouts: workouts[i]?.value ?? 0,
        sets: sets[i]?.value ?? 0,
        sleep: summary ? averageBetween(summary, 'sleep_asleep_s', from, to) : null,
        hrv: summary ? averageBetween(summary, metricInfo('hrv', summary).stored, from, to) : null,
      };
    });
  }, [allSetHistory, allWorkouts, summary, weightUnit]);
  const latest = weeks[weeks.length - 1]!;
  const volumeText = (v: number) =>
    v >= 1000 ? `${(v / 1000).toFixed(1)}k ${weightUnit}` : `${Math.round(v)} ${weightUnit}`;
  const rows: { label: string; values: (number | null)[]; latest: string }[] = [
    { label: 'Volume', values: weeks.map((w) => w.volume), latest: volumeText(latest.volume) },
    { label: 'Workouts', values: weeks.map((w) => w.workouts), latest: `${latest.workouts}` },
  ];
  if (wearable && weeks.some((w) => w.sleep !== null)) {
    rows.push({
      label: 'Sleep',
      values: weeks.map((w) => (w.sleep !== null ? w.sleep / 3600 : null)),
      latest: latest.sleep !== null ? hoursMinutes(latest.sleep) : '—',
    });
  }
  if (wearable && weeks.some((w) => w.hrv !== null)) {
    rows.push({
      label: 'HRV',
      values: weeks.map((w) => w.hrv),
      latest: latest.hrv !== null ? `${Math.round(latest.hrv)} ms` : '—',
    });
  }
  return (
    <>
      <Block title="Last 4 weeks" accent={accent} testID="health-training-weeks">
        <View style={styles.weekHeader}>
          <View style={styles.weekLabelCol} />
          {weeks.map((week) => (
            <Text key={week.label} style={styles.weekHeaderText}>
              {week.label}
            </Text>
          ))}
          <View style={styles.weekLatestCol} />
        </View>
        {rows.map((row) => (
          <View key={row.label} testID={`health-training-${row.label}`} style={styles.weekRow}>
            <Text style={styles.weekLabel}>{row.label}</Text>
            <View style={styles.flex}>
              <Columns
                values={row.values}
                highlight={row.values.length - 1}
                height={30}
                color={accent}
                gap={10}
              />
            </View>
            <Text style={styles.weekLatest}>{row.latest}</Text>
          </View>
        ))}
        <Note>
          {rows.length > 2
            ? 'Training from Progresso, sleep and HRV from your watch or ring, week by week from Monday.'
            : 'Your training, week by week from Monday, from Progresso.'}
        </Note>
      </Block>

      <Block title="This week" accent={accent}>
        <View style={styles.stats}>
          <StatBlock value={`${latest.workouts}`} label="Workouts" valueColor={accent} />
          <StatBlock value={volumeText(latest.volume)} label="Volume" />
          <StatBlock value={`${latest.sets}`} label="Sets" />
        </View>
      </Block>
    </>
  );
}

// --- Devices -------------------------------------------------------------------------------

/**
 * Oura, connected directly (Phase 4): the real card in development builds (OURA_OPEN), else listed
 * Coming Soon, nothing to tap.
 */
function OuraDevice({ accent }: { accent: string }) {
  return OURA_OPEN ? <OuraCard accent={accent} /> : <OuraSoon accent={accent} />;
}

function OuraSoon({ accent }: { accent: string }) {
  return (
    <AppCard testID="health-device-oura">
      <View style={styles.deviceHead}>
        <DeviceIcon device="oura" accent={accent} size={36} />
        <View style={styles.flex}>
          <Text style={styles.rowName}>Oura Ring</Text>
          <Text style={styles.caption}>Connecting Oura directly is on its way</Text>
        </View>
        <Badge
          testID="health-device-oura-coming-soon"
          label="Coming Soon"
          color={colors.textMuted}
          backgroundColor={colors.surfaceRaised}
        />
      </View>
    </AppCard>
  );
}

export function DevicesPage({ setup, accent, open, connectAppleHealth }: PageProps) {
  if (!setup || !anyDevice(setup)) {
    return (
      <>
        <AppCard hero testID="health-devices-none">
          <View style={styles.block}>
            <Text style={styles.title}>You don’t need a wearable</Text>
            <Note>
              Health starts from your training. Add your iPhone, a watch or a ring any time for
              steps, sleep, heart and recovery.
            </Note>
            <PrimaryButton
              testID="health-devices-set-up"
              label="Set Up Health"
              onPress={() => open('setup')}
              accentColor={accent}
            />
          </View>
        </AppCard>
        <OuraDevice accent={accent} />
      </>
    );
  }
  const mine = DEVICE_ORDER.filter((key) => setup[key]);
  return (
    <>
      {APPLE_HEALTH_SYNC_ENABLED && needsAppleHealthSync(setup) && connectAppleHealth ? (
        <AppleHealthSyncCard accent={accent} onConnect={connectAppleHealth} />
      ) : null}
      {phoneOnly(setup) ? (
        <AppCard testID="health-device-iphone">
          <View style={styles.block}>
            <View style={styles.deviceHead}>
              <DeviceIcon device="iphone" accent={accent} />
              <View style={styles.flex}>
                <Text style={styles.rowName}>iPhone</Text>
                <Text style={styles.caption}>
                  Read from Apple Health on this phone, never stored
                </Text>
              </View>
            </View>
            <DeviceData device="iphone" accent={accent} />
          </View>
        </AppCard>
      ) : null}

      <Block
        title="What you use"
        action="Change"
        onAction={() => open('setup')}
        accent={accent}
        testID="health-devices-mine"
      >
        <View>
          {mine.map((device, i) => (
            <View key={device} style={[styles.addDevice, i > 0 && styles.divider]}>
              <DeviceIcon device={device} accent={accent} size={36} />
              <View style={styles.flex}>
                <Text style={styles.rowName}>{DEVICES[device].name}</Text>
                <Text style={styles.caption}>Through {DEVICES[device].via}</Text>
              </View>
            </View>
          ))}
        </View>
      </Block>

      <OuraDevice accent={accent} />
    </>
  );
}

// --- Set Up Health (and onboarding's question) ---------------------------------------------

/** What Health will show for a setup -- the page's sections, each on or off. */
export function sectionsFor(setup: DeviceSetup): { name: string; on: boolean }[] {
  const wearable = hasWearable(setup);
  return [
    { name: 'Training', on: true },
    { name: phoneOnly(setup) ? 'Activity and how you walk' : 'Activity', on: anyDevice(setup) },
    { name: 'Recovery signals', on: wearable },
    { name: 'Sleep', on: wearable },
    { name: 'Heart', on: wearable },
  ];
}

/**
 * Set Up Health, from Health any time (the overview, Devices): what they use; connecting it --
 * Apple Health sync for a watch, or reading on the phone for an iPhone alone; then what Health
 * will show. Done saves it (health_profiles) and tailors Health to it.
 */
export function SetupPage({
  setup,
  accent,
  connectAppleHealth,
  onSave,
  onDone,
}: PageProps & { onSave: (setup: DeviceSetup) => Promise<void>; onDone: () => void }) {
  const [step, setStep] = useState<'pick' | 'connect' | 'done'>('pick');
  const [chosen, setChosen] = useState<DeviceSetup>(setup ?? NO_DEVICES);
  const [none, setNone] = useState(setup !== null && !anyDevice(setup));
  const [asked, setAsked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sync = useAppleHealthSync();
  const syncConnected = sync.connection !== null && sync.connection.status !== 'disconnected';
  const oura = useOura();
  const picked = DEVICE_ORDER.filter((key) => chosen[key]);
  const final = none ? NO_DEVICES : chosen;
  // What comes through Apple Health: a watch's sync, or an iPhone's own reading.
  const viaApple = final.iphone || needsAppleHealthSync(final);
  const ouraHere = OURA_OPEN && final.oura;

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(final);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your setup couldn’t be saved');
    } finally {
      setSaving(false);
    }
  };

  const allowIPhone = async () => {
    setError(null);
    try {
      await askForIPhoneHealth();
      setAsked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Apple Health couldn’t be asked');
    }
  };

  return (
    <>
      {step === 'pick' ? (
        <>
          <View style={styles.setupIntro}>
            <Text style={styles.setupTitle}>What do you use?</Text>
            <Text style={styles.secondary}>
              Pick everything you have. Health shows only what your devices measure.
            </Text>
          </View>
          <DeviceChoices
            chosen={chosen}
            none={none}
            accent={accent}
            onChange={(next) => {
              setChosen(next.chosen);
              setNone(next.none);
            }}
          />
          <PrimaryButton
            testID="health-setup-continue"
            label="Continue"
            disabled={!none && picked.length === 0}
            onPress={() => setStep(none ? 'done' : 'connect')}
            accentColor={accent}
          />
        </>
      ) : null}

      {step === 'connect' ? (
        <>
          <View style={styles.setupIntro}>
            <Text style={styles.setupTitle}>
              {viaApple ? 'Connect Apple Health' : 'Connect Oura'}
            </Text>
            <Text style={styles.secondary}>
              {needsAppleHealthSync(final)
                ? 'Your watch’s data reaches Progresso through Apple Health. It’s read only, never written.'
                : viaApple
                  ? 'Your iPhone’s steps and walking are read from Apple Health on this phone, never stored.'
                  : 'Your ring’s data reaches Progresso from Oura, once you sign in there. It’s read only, never written.'}
            </Text>
          </View>
          {picked.map((device) => (
            <AppCard key={device} testID={`health-setup-connect-${device}`}>
              <View style={styles.block}>
                <View style={styles.deviceHead}>
                  <DeviceIcon device={device} accent={accent} />
                  <View style={styles.flex}>
                    <Text style={styles.rowName}>{DEVICES[device].name}</Text>
                    <Text style={styles.caption}>Through {DEVICES[device].via}</Text>
                  </View>
                </View>
                <DeviceData device={device} accent={accent} />
              </View>
            </AppCard>
          ))}
          {!viaApple ? null : (needsAppleHealthSync(final) ? syncConnected : asked) ? (
            <View testID="health-setup-connected" style={styles.connectedRow}>
              <StatusPill state="connected" accent={accent} />
            </View>
          ) : needsAppleHealthSync(final) ? (
            <SecondaryButton
              testID="health-setup-connect-apple"
              label="Connect Apple Health"
              icon="heart"
              onPress={() => connectAppleHealth?.()}
            />
          ) : (
            <SecondaryButton
              testID="health-setup-allow-iphone"
              label="Allow Apple Health"
              icon="heart"
              onPress={() => void allowIPhone()}
            />
          )}
          {ouraHere ? (
            ouraConnected(oura) ? (
              <View testID="health-setup-oura-connected" style={styles.connectedRow}>
                <StatusPill state="connected" accent={accent} />
              </View>
            ) : (
              <SecondaryButton
                testID="health-setup-oura-connect"
                label="Connect Oura"
                icon="link"
                loading={oura.phase === 'connecting'}
                onPress={() => askToConnectOura()}
              />
            )
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <PrimaryButton
            testID="health-setup-next"
            label="Continue"
            onPress={() => setStep('done')}
            accentColor={accent}
          />
          <TextButton label="Connect Later" onPress={() => setStep('done')} />
        </>
      ) : null}

      {step === 'done' ? (
        <>
          <View style={styles.setupIntro}>
            <Text style={styles.setupTitle}>Your Health page</Text>
            <Text style={styles.secondary}>
              Made for what you use. Change it any time in Devices.
            </Text>
          </View>
          <AppCard testID="health-setup-summary">
            <View>
              {sectionsFor(final).map((section, i) => (
                <View key={section.name} style={[styles.historyRow, i > 0 && styles.divider]}>
                  <Text style={[styles.historyValue, !section.on && styles.offText]}>
                    {section.name}
                  </Text>
                  <Feather
                    name={section.on ? 'check' : 'minus'}
                    size={16}
                    color={section.on ? accent : colors.textMuted}
                  />
                </View>
              ))}
            </View>
          </AppCard>
          {error ? (
            <Text testID="health-setup-error" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <PrimaryButton
            testID="health-setup-done"
            label="Done"
            loading={saving}
            onPress={() => void finish()}
            accentColor={accent}
          />
        </>
      ) : null}
    </>
  );
}

// --- Insights ------------------------------------------------------------------------------

export function InsightsPage({ setup, summary, accent, open }: PageProps) {
  const { allWorkouts } = useAllTimeStats();
  const insights = useMemo(
    () =>
      setup && summary ? insightsFor(summary, trainingDaysOf(allWorkouts), metricsFor(setup)) : [],
    [setup, summary, allWorkouts],
  );
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-insights-none"
        title="Insights come from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
        accent={accent}
      />
    );
  }
  return (
    <>
      <Block accent={accent} testID="health-insights">
        {insights.length > 0 ? (
          <View>
            {insights.map((insight, i) => (
              <InsightRow
                key={insight.id}
                testID={`health-insight-${insight.id}`}
                insight={insight}
                accent={accent}
                divider={i > 0}
              />
            ))}
          </View>
        ) : (
          <Text testID="health-insights-empty" style={styles.secondary}>
            Nothing stands out yet. Insights come once there are a few weeks of your own data.
          </Text>
        )}
      </Block>
      <Note>
        What your own data shows, never why or what to do. For general fitness, not medical advice.
      </Note>
    </>
  );
}

// --- A metric ------------------------------------------------------------------------------

const PERIODS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
] as const;

/** A period's columns: each day for 7 or 30, each week's average for 90 (null where empty). */
export function periodColumns(series: (number | null)[], days: number): (number | null)[] {
  const slice = series.slice(-days);
  if (days <= 30) return slice;
  const weeks: (number | null)[] = [];
  for (let i = slice.length % 7; i < slice.length; i += 7) {
    weeks.push(averageOf(slice.slice(i, i + 7)));
  }
  return weeks;
}

/**
 * Which device a figure comes from, where more than one measured it (Phase 7): their choice,
 * saved with their account and followed everywhere in Health. For HRV and temperature it picks
 * which measure shows -- the watch's or the ring's -- never a mix.
 */
function ShownFrom({
  metric,
  summary,
  accent,
  reload,
}: {
  metric: MetricKey;
  summary: HealthSummary;
  accent: string;
  reload?: () => void;
}) {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const choice = sourceChoice(metric, summary);
  if (!choice) return null;
  const choose = async (source: string) => {
    if (source === choice.shown || saving) return;
    setSaving(source);
    setError(null);
    try {
      await saveHealthPreference(choice.stored, source);
      reload?.();
    } catch {
      setError('Your choice couldn’t be saved. Try again.');
    } finally {
      setSaving(null);
    }
  };
  return (
    <Block title="Shown from" accent={accent} testID="health-metric-source">
      <SegmentedControl
        testID="health-metric-source-choice"
        options={choice.sources.map((source) => ({ value: source, label: sourceName(source) }))}
        value={saving ?? choice.shown}
        onChange={(source) => void choose(source)}
        disabled={saving !== null}
        accentColor={accent}
        stretch
      />
      <Note>
        {METRICS[metric].oura
          ? 'Your watch and your ring measure this differently, so one is shown at a time, never mixed.'
          : 'More than one of your devices measured this. Health shows the one you choose, everywhere.'}
      </Note>
      {error ? (
        <Text testID="health-metric-source-error" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </Block>
  );
}

export function MetricPage({
  summary,
  accent,
  metric: key,
  reload,
}: PageProps & { metric: MetricKey }) {
  const [period, setPeriod] = useState<'7' | '30' | '90'>('30');
  if (!summary) {
    return (
      <Block accent={accent} testID="health-metric-none">
        <Text style={styles.title}>Nothing kept yet</Text>
      </Block>
    );
  }
  const info = metricInfo(key, summary);
  const last = summary.days.length - 1;
  const reading = readingFor(key, summary, last);
  const series = seriesOf(summary, info.stored);
  const at = latestIndex(series, last);
  const unit = info.unit ? ` ${info.unit}` : '';
  const usual = reading.usual;
  let lines: string[] = [];
  if (info.providerScore) {
    lines = ['Oura’s own score, as Oura gives it'];
  } else if (usual) {
    lines = [
      `Your usual: ${info.format(usual.low)}–${info.format(usual.high)}${unit} · from the 30 days before`,
    ];
  } else if (reading.compared === 'previous') {
    lines = ['Against the reading before'];
  } else if (reading.learning !== null) {
    const before = at >= 0 ? averageBefore(series, at) : null;
    // A temperature deviation is itself a difference around 0: said as one, never a percentage.
    const difference = at >= 0 && before !== null ? series[at]! - before : null;
    const asDifference = info.stored === 'temp_deviation_c';
    const percent =
      !asDifference && at >= 0 && before
        ? Math.round(((series[at]! - before) / Math.abs(before)) * 100)
        : null;
    const against =
      asDifference && difference !== null
        ? info.format(Math.abs(difference)) === info.format(0)
          ? 'In line with the 7 days before'
          : `${info.formatChange(difference)} against the 7 days before`
        : percent === null
          ? null
          : Math.abs(percent) < 2
            ? 'In line with the 7 days before'
            : `${Math.abs(percent)}% ${percent > 0 ? 'above' : 'below'} the 7 days before`;
    lines = [
      ...(against === null ? [] : [against]),
      `Learning your usual · ${reading.learning} of ${USUAL_MIN_DAYS} days`,
    ];
  }
  const days = Number(period);
  const values = periodColumns(series, days);
  // The usual is a range of days, so it's drawn on days, never on 90D's weekly averages.
  const band: [number, number] | undefined =
    usual && days <= 30 ? [usual.low, usual.high] : undefined;
  const today = summary.days[last]!;
  return (
    <>
      <AppCard hero testID="health-metric-hero">
        <View style={styles.block}>
          <View style={styles.metricHead}>
            <Text testID="health-metric-value" style={styles.bigValue}>
              {reading.value ?? '—'}
              {reading.value && info.unit ? <Text style={styles.bigUnit}> {info.unit}</Text> : null}
            </Text>
            <TrendChip reading={reading} accent={accent} />
          </View>
          {lines.map((line) => (
            <Text key={line} testID="health-metric-usual" style={styles.secondary}>
              {line}
            </Text>
          ))}
        </View>
      </AppCard>

      <Block accent={accent} testID="health-metric-chart">
        <SegmentedControl
          testID="health-metric-period"
          options={[...PERIODS]}
          value={period}
          onChange={setPeriod}
          accentColor={accent}
          stretch
        />
        {values.some((v) => v !== null) ? (
          <Columns
            values={values}
            highlight={values.length - 1}
            height={120}
            color={accent}
            band={band}
            gap={days === 30 ? 2 : 6}
            testID="health-metric-columns"
          />
        ) : (
          <Note>Nothing in these days.</Note>
        )}
        <View style={styles.spread}>
          <Text style={styles.caption}>{days === 90 ? '12 weeks ago' : `${days} days ago`}</Text>
          <Text style={styles.caption}>
            {days === 90 ? 'Weekly averages' : band ? 'Each day · shaded: your usual' : 'Each day'}
          </Text>
          <Text style={styles.caption}>Today</Text>
        </View>
      </Block>

      <ShownFrom metric={key} summary={summary} accent={accent} reload={reload} />

      <Block title="About" accent={accent}>
        <Text style={styles.secondaryBright}>{info.about}</Text>
        <View>
          <View style={styles.historyRow}>
            <Text style={styles.historyDay}>Source</Text>
            <SourceTag label={reading.source} />
          </View>
          <View style={[styles.historyRow, styles.divider]}>
            <Text style={styles.historyDay}>Last measured</Text>
            <Text style={styles.historyValue}>
              {at < 0 ? '—' : at === last ? 'Today' : shortDay(summary.days[at]!, today)}
            </Text>
          </View>
        </View>
        <Note>For general fitness, not medical advice.</Note>
      </Block>
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  block: {
    gap: spacing.md,
  },
  recovery: {
    gap: 2,
  },
  title: {
    ...typeScale.cardTitle,
    fontSize: 18,
    color: colors.textPrimary,
  },
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    letterSpacing: 1,
  },
  bigValue: {
    fontFamily: fonts.monoBold,
    fontSize: 36,
    color: colors.textPrimary,
  },
  bigUnit: {
    ...typeScale.body,
    fontFamily: fonts.body,
    color: colors.textSecondary,
  },
  note: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  caption: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  secondary: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  secondaryBright: {
    ...typeScale.secondary,
    color: colors.textSecondaryBright,
  },
  stats: {
    flexDirection: 'row',
    gap: widgetGap,
  },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bedWake: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  bedWakeLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginHorizontal: spacing.sm,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.sm,
  },
  legendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendName: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  legendValue: {
    ...typeScale.secondary,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    marginLeft: 'auto',
    marginRight: spacing.lg,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  historyDay: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  historyValue: {
    ...typeScale.secondary,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  offText: {
    color: colors.textMuted,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  trainingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowName: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  rowValue: {
    fontFamily: fonts.monoBold,
    fontSize: 15,
    color: colors.textPrimary,
  },
  grid: {
    gap: widgetGap,
  },
  gridRow: {
    flexDirection: 'row',
    gap: widgetGap,
  },
  connectedRow: {
    alignItems: 'flex-start',
  },
  error: {
    ...typeScale.secondary,
    color: colors.textPrimary,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  weekHeaderText: {
    ...typeScale.caption,
    color: colors.textMuted,
    flex: 1,
    textAlign: 'center',
  },
  weekLabelCol: {
    width: 64,
  },
  weekLatestCol: {
    width: 56,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  weekLabel: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    width: 64,
  },
  weekLatest: {
    ...typeScale.secondary,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    width: 56,
    textAlign: 'right',
  },
  deviceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLift,
  },
  chipText: {
    ...typeScale.caption,
    color: colors.textSecondary,
  },
  addDevice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingVertical: spacing.sm,
  },
  metricHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  setupIntro: {
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  setupTitle: {
    ...typeScale.screenTitle,
    color: colors.textPrimary,
  },
});
