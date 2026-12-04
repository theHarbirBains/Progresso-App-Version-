import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../../design/Button';
import { Text } from '../../design/Text';
import { colors, fonts, radii, spacing, typeScale, widgetGap } from '../../design/theme';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import { computeWeeklyVolumeKg, computeWeeklyWorkoutCounts } from '../../progress/trainingOverTime';
import { withAlpha } from '../../theme/accentColor';
import {
  hasData,
  metricInfo,
  nightOn,
  readingFor,
  seriesOf,
  type HealthSummary,
} from '../data/healthSummary';
import { insightsFor, trainingDaysOf } from '../data/insights';
import { recoveryLine, SIGNAL_KEYS } from '../data/recovery';
import { useHealthData } from '../data/useHealthData';
import { useHealthSetup } from '../data/useHealthSetup';
import { IPhoneHealth } from '../iphone/IPhoneHealth';
import { syncedAgo } from '../sync/AppleHealthSyncCard';
import { askToConnectOura } from '../oura/OuraCard';
import { OURA_OPEN } from '../oura/ouraAvailability';
import { ouraConnected, syncOura, useOura } from '../oura/ouraStore';
import { syncAppleHealth, useAppleHealthSync } from '../sync/appleHealthSyncStore';
import { Columns, StackedBar } from './healthCharts';
import {
  anyDevice,
  hasWearable,
  hoursMinutes,
  metricsFor,
  needsAppleHealthSync,
  phoneOnly,
  setupNames,
  type DeviceSetup,
  type MetricKey,
} from './healthCatalog';
import { BlockTitle, InsightRow, MetricTile, readingLabel, Tile } from './healthParts';
import type { HealthPage } from './healthPreview';

type Open = (page: HealthPage, metric?: MetricKey, onboarding?: boolean) => void;

/** "Today", "Yesterday", or "Tue, Nov 25". */
function dayLabel(offset: number, now = new Date()): string {
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Yesterday';
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
  return day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Sleep's stages, in shades of the accent: deep fullest, awake the faintest grey. */
export function stageColors(accent: string): Record<string, string> {
  return {
    deep: accent,
    light: withAlpha(accent, 0.55),
    rem: withAlpha(accent, 0.3),
    awake: colors.textMuted,
  };
}

/** The night's stages as the bar draws them -- only the ones its source gave. */
export function stageParts(
  night: {
    awakeS: number | null;
    remS: number | null;
    lightS: number | null;
    deepS: number | null;
  },
  accent: string,
): { key: string; value: number; color: string }[] {
  const colorsFor = stageColors(accent);
  return (
    [
      ['deep', night.deepS],
      ['light', night.lightS],
      ['rem', night.remS],
      ['awake', night.awakeS],
    ] as const
  )
    .filter(([, seconds]) => seconds !== null && seconds > 0)
    .map(([key, seconds]) => ({ key, value: seconds!, color: colorsFor[key] }));
}

/** The heart's three figures on the overview: resting HR and HRV, then their device's own -- each only with data. */
export function heartHighlights(setup: DeviceSetup, summary: HealthSummary): MetricKey[] {
  const available = new Set(
    metricsFor(setup).filter((key) => hasData(summary, metricInfo(key, summary).stored)),
  );
  const third: MetricKey[] = ['vo2max', 'temperature', 'respiratory', 'heartRate'];
  return [
    'restingHr' as MetricKey,
    'hrv' as MetricKey,
    third.find((key) => available.has(key)) ?? 'heartRate',
  ].filter((key) => available.has(key));
}

/**
 * Training, Progresso's own and always here: this week's workouts over the last 4 weeks' volume.
 * Read from the all-time history already loaded for the app.
 */
function TrainingTile({
  accent,
  wearable,
  onOpen,
}: {
  accent: string;
  wearable: boolean;
  onOpen: () => void;
}) {
  const { allWorkouts, allSetHistory } = useAllTimeStats();
  const weeks = useMemo(() => computeWeeklyVolumeKg(allSetHistory, 4), [allSetHistory]);
  const workouts = useMemo(
    () => computeWeeklyWorkoutCounts(allWorkouts, 1)[0]?.value ?? 0,
    [allWorkouts],
  );
  const anyVolume = weeks.some((week) => week.value > 0);
  return (
    <Tile testID="health-training" onPress={onOpen} style={styles.training}>
      <View style={styles.trainingHead}>
        <View style={styles.trainingWords}>
          <Text style={styles.kicker}>{wearable ? 'TRAINING & RECOVERY' : 'TRAINING'}</Text>
          <Text testID="health-training-title" style={styles.trainingTitle}>
            {workouts === 1 ? '1 workout this week' : `${workouts} workouts this week`}
          </Text>
        </View>
        <Feather name="chevron-right" size={16} color={colors.textMuted} />
      </View>
      {anyVolume ? (
        <Columns
          values={weeks.map((week) => week.value)}
          labels={weeks.map((week) =>
            new Date(week.weekStart).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            }),
          )}
          highlight={weeks.length - 1}
          height={46}
          color={accent}
          gap={10}
        />
      ) : (
        <Text style={styles.caption}>Your weekly volume shows here once you’ve trained.</Text>
      )}
    </Tile>
  );
}

/** A plain card: an icon, what it is, and what to do. */
function Prompt({
  testID,
  icon,
  title,
  body,
  accent,
  children,
}: {
  testID: string;
  icon: 'heart-pulse' | 'watch' | 'ring' | 'cloud-sync-outline';
  title: string;
  body: string;
  accent: string;
  children?: ReactNode;
}) {
  return (
    <Tile testID={testID} style={styles.setUp}>
      <View style={[styles.setUpIcon, { backgroundColor: withAlpha(accent, 0.12) }]}>
        <MaterialCommunityIcons name={icon} size={24} color={accent} />
      </View>
      <Text style={styles.heroTitle}>{title}</Text>
      <Text style={styles.secondary}>{body}</Text>
      {children}
    </Tile>
  );
}

function Loading({ testID }: { testID: string }) {
  return (
    <View testID={testID} style={styles.loading}>
      <Text style={styles.caption}>Reading your health data…</Text>
    </View>
  );
}

function Failed({
  message,
  onRetry,
  testID,
}: {
  message: string;
  onRetry: () => void;
  testID: string;
}) {
  return (
    <View testID={testID} style={styles.failed}>
      <Text style={styles.secondary}>{message}</Text>
      <SecondaryButton label="Try Again" size="md" onPress={onRetry} />
    </View>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      testID="health-overview"
      keyboardDismissMode="on-drag"
      style={styles.fill}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

/**
 * Health's overview (Phase 5: real data), made for each person's devices -- what they said they
 * use (Set Up Health): only what those devices give is shown, never a list of "not available". A
 * watch brings recovery signals, sleep and the heart, from what Apple Health sync keeps; a phone
 * alone is iPhone-only Health, read on the phone; with nothing set up, Health starts from their
 * own training with Set Up Health a tap away. A setup can always be changed (Devices).
 */
export function HealthOverview({
  accent,
  onOpen,
  connectAppleHealth,
}: {
  accent: string;
  onOpen: Open;
  /** Opens Connect Apple Health (sync). */
  connectAppleHealth: () => void;
}) {
  const health = useHealthSetup();
  const open = (page: HealthPage, metric?: MetricKey) => onOpen(page, metric);

  if (!health.loaded) {
    return (
      <Page>
        <Loading testID="health-setup-loading" />
      </Page>
    );
  }
  if (health.error) {
    return (
      <Page>
        <Failed testID="health-setup-error" message={health.error} onRetry={health.retry} />
      </Page>
    );
  }
  const setup = health.setup;

  if (setup && phoneOnly(setup)) {
    return (
      <Page>
        <IPhoneHealth accent={accent} onAddDevice={() => open('setup')} />
      </Page>
    );
  }

  if (setup && hasWearable(setup)) {
    return (
      <WearableOverview
        setup={setup}
        accent={accent}
        open={open}
        connectAppleHealth={connectAppleHealth}
      />
    );
  }

  // Never set up, or nothing to connect: Health starts from their training.
  return (
    <Page>
      {setup === null ? (
        <Prompt
          testID="health-set-up"
          icon="heart-pulse"
          title="Bring in your health data"
          body="Tell Health what you use -- your iPhone, a watch or ring, or nothing at all. Your training is already here."
          accent={accent}
        >
          <PrimaryButton
            testID="health-set-up-button"
            label="Set Up Health"
            onPress={() => open('setup')}
            accentColor={accent}
          />
        </Prompt>
      ) : null}
      <TrainingTile accent={accent} wearable={false} onOpen={() => open('training')} />
      {setup !== null && !anyDevice(setup) ? (
        <Pressable
          testID="health-add-wearable"
          onPress={() => open('setup')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.addRow, pressed && styles.faded]}
        >
          <Feather name="plus-circle" size={16} color={accent} />
          <Text style={styles.addText}>Add your iPhone, a watch or a ring</Text>
        </Pressable>
      ) : null}
    </Page>
  );
}

/** A watch's or ring's Health: what Apple Health sync and Oura keep, one day at a time. */
function WearableOverview({
  setup,
  accent,
  open,
  connectAppleHealth,
}: {
  setup: DeviceSetup;
  accent: string;
  open: (page: HealthPage, metric?: MetricKey) => void;
  connectAppleHealth: () => void;
}) {
  const sync = useAppleHealthSync();
  const oura = useOura();
  const appleConnected = sync.connection !== null && sync.connection.status !== 'disconnected';
  const ring = OURA_OPEN && setup.oura;
  const ringConnected = ring && ouraConnected(oura);
  const connected = appleConnected || ringConnected;
  const data = useHealthData(connected);
  const [dayOffset, setDayOffset] = useState(0);
  const { allWorkouts } = useAllTimeStats();
  const insights = useMemo(
    () =>
      data.summary ? insightsFor(data.summary, trainingDaysOf(allWorkouts), metricsFor(setup)) : [],
    [data.summary, allWorkouts, setup],
  );

  if (!sync.loaded || (ring && !oura.loaded)) {
    return (
      <Page>
        <Loading testID="health-loading" />
      </Page>
    );
  }

  if (!connected) {
    // A watch comes through Apple Health; a ring alone, from Oura itself.
    const ringOnly = ring && !needsAppleHealthSync(setup);
    return (
      <Page>
        {ringOnly ? (
          <Prompt
            testID="health-connect"
            icon="ring"
            title="Bring in your ring’s data"
            body="Connect Oura for your sleep, readiness and heart. It’s read only, never written."
            accent={accent}
          >
            <PrimaryButton
              testID="health-connect-oura"
              label="Connect Oura"
              loading={oura.phase === 'connecting'}
              onPress={() => askToConnectOura()}
              accentColor={accent}
            />
          </Prompt>
        ) : (
          <Prompt
            testID="health-connect"
            icon="watch"
            title="Bring in your watch’s data"
            body="Connect Apple Health for your sleep, heart and activity. It’s read only, never written."
            accent={accent}
          >
            <PrimaryButton
              testID="health-connect-button"
              label="Connect Apple Health"
              onPress={connectAppleHealth}
              accentColor={accent}
            />
            {ring ? (
              <SecondaryButton
                testID="health-connect-oura"
                label="Connect Oura"
                onPress={() => askToConnectOura()}
              />
            ) : null}
          </Prompt>
        )}
        <TrainingTile accent={accent} wearable onOpen={() => open('training')} />
      </Page>
    );
  }

  const summary = data.summary;
  if (!summary) {
    return (
      <Page>
        {data.error ? (
          <Failed testID="health-error" message={data.error} onRetry={data.retry} />
        ) : (
          <Loading testID="health-loading" />
        )}
      </Page>
    );
  }

  const nothing = !Object.keys(summary.values).length && summary.nights.length === 0;
  const last = summary.days.length - 1;
  const i = last - dayOffset;
  const signalReadings = SIGNAL_KEYS.filter(
    (key) => metricsFor(setup).includes(key) && hasData(summary, metricInfo(key, summary).stored),
  ).map((key) => readingFor(key, summary, i));
  const signals = signalReadings.filter((reading) =>
    (['hrv', 'restingHr', 'sleep'] as MetricKey[]).includes(reading.key),
  );
  const recovery = recoveryLine(signalReadings);
  const night = nightOn(summary, i);
  const steps = readingFor('steps', summary, i);
  const stepsWeek = seriesOf(summary, 'steps').slice(Math.max(0, i - 6), i + 1);
  const heart = heartHighlights(setup, summary);
  // The latest either brought in.
  const lastSynced =
    [
      appleConnected ? sync.connection?.lastSyncedAt : null,
      ringConnected ? oura.connection?.lastSyncedAt : null,
    ]
      .filter((at): at is string => typeof at === 'string')
      .sort()
      .at(-1) ?? null;

  return (
    <Page>
      {data.error ? (
        <Failed testID="health-error" message={data.error} onRetry={data.retry} />
      ) : null}

      {nothing ? (
        <Prompt
          testID="health-nothing"
          icon="cloud-sync-outline"
          title={appleConnected ? 'Nothing from your watch yet' : 'Nothing from your ring yet'}
          body={
            appleConnected
              ? 'Wear it through a day and a night, and Health fills in as Apple Health syncs.'
              : 'Wear it through a night and open the Oura app, and Health fills in as it syncs.'
          }
          accent={accent}
        >
          {appleConnected ? (
            <SecondaryButton
              testID="health-sync-now"
              label={sync.phase === 'syncing' ? 'Syncing…' : 'Sync Now'}
              loading={sync.phase === 'syncing'}
              onPress={() => void syncAppleHealth('manual')}
            />
          ) : (
            <SecondaryButton
              testID="health-sync-now"
              label={oura.phase === 'syncing' ? 'Syncing…' : 'Sync Now'}
              loading={oura.phase === 'syncing'}
              onPress={() => void syncOura('manual')}
            />
          )}
        </Prompt>
      ) : (
        <>
          <View style={styles.dateRow}>
            <Pressable
              testID="health-day-back"
              onPress={() => setDayOffset((d) => Math.min(last, d + 1))}
              disabled={dayOffset >= last}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Previous day"
              style={[styles.dateArrow, dayOffset >= last && styles.faded]}
            >
              <Feather name="chevron-left" size={18} color={colors.textSecondary} />
            </Pressable>
            <Text testID="health-day" style={styles.dateText}>
              {dayLabel(dayOffset)}
            </Text>
            <Pressable
              testID="health-day-forward"
              onPress={() => setDayOffset((d) => Math.max(0, d - 1))}
              disabled={dayOffset === 0}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Next day"
              style={[styles.dateArrow, dayOffset === 0 && styles.faded]}
            >
              <Feather name="chevron-right" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Recovery: the signals behind it, each against its usual, named and never scored. */}
          {signals.length > 0 ? (
            <Tile
              testID="health-recovery-signals"
              onPress={() => open('recovery')}
              style={styles.signals}
              accessibilityLabel={[
                'Recovery signals',
                recovery?.line,
                ...signals.map(readingLabel),
                recovery?.note,
              ]
                .filter(Boolean)
                .join('. ')}
            >
              <View style={styles.signalsHead}>
                <Text style={styles.kicker}>RECOVERY SIGNALS</Text>
                <Feather name="chevron-right" size={16} color={colors.textMuted} />
              </View>
              <View style={styles.pair}>
                {signals.map((reading) => (
                  <View
                    key={reading.key}
                    testID={`health-signal-${reading.key}`}
                    style={styles.signal}
                  >
                    <Text style={styles.signalValue}>
                      {reading.value ?? '—'}
                      {reading.value && reading.unit ? (
                        <Text style={styles.tileUnit}> {reading.unit}</Text>
                      ) : null}
                    </Text>
                    <Text style={styles.caption}>{reading.short}</Text>
                    {reading.change ? (
                      <Text style={[styles.signalChange, { color: accent }]}>{reading.change}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
              {recovery ? (
                <View style={styles.recovery}>
                  <Text testID="health-recovery-line" style={styles.recoveryLine}>
                    {recovery.line}
                  </Text>
                  {recovery.note ? (
                    <Text testID="health-recovery-note" style={styles.caption}>
                      {recovery.note}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </Tile>
          ) : null}

          <View style={styles.pair}>
            {hasData(summary, 'sleep_asleep_s') ? (
              <Tile
                testID="health-sleep"
                onPress={() => open('sleep')}
                style={styles.half}
                accessibilityLabel={
                  night?.asleepS != null
                    ? `Sleep ${hoursMinutes(night.asleepS)}`
                    : 'Sleep, nothing that night'
                }
              >
                <View style={styles.tileHead}>
                  <Feather name="moon" size={14} color={accent} />
                  <Text style={styles.tileName}>Sleep</Text>
                </View>
                <Text testID="health-sleep-value" style={styles.tileValue}>
                  {night?.asleepS != null ? hoursMinutes(night.asleepS) : '—'}
                </Text>
                {night && stageParts(night, accent).length > 0 ? (
                  <StackedBar height={8} parts={stageParts(night, accent).reverse()} />
                ) : null}
                <Text style={styles.caption}>
                  {night?.inBedS != null
                    ? `In bed ${hoursMinutes(night.inBedS)}`
                    : 'No night logged'}
                </Text>
              </Tile>
            ) : null}
            <Tile
              testID="health-activity"
              onPress={() => open('activity')}
              style={styles.half}
              accessibilityLabel={`Activity. ${readingLabel(steps)}`}
            >
              <View style={styles.tileHead}>
                <Feather name="trending-up" size={14} color={accent} />
                <Text style={styles.tileName}>Activity</Text>
              </View>
              <Text testID="health-activity-steps" style={styles.tileValue}>
                {steps.value !== null && !steps.asOf ? steps.value : '—'}
                <Text style={styles.tileUnit}> steps</Text>
              </Text>
              {stepsWeek.some((v) => v !== null) ? (
                <Columns
                  values={stepsWeek}
                  highlight={stepsWeek.length - 1}
                  height={22}
                  color={accent}
                  gap={2}
                />
              ) : null}
              <Text testID="health-activity-source" style={styles.caption}>
                {steps.source ?? 'From Apple Health'}
              </Text>
            </Tile>
          </View>

          {heart.length > 0 ? (
            <View style={styles.block}>
              <BlockTitle
                title="Heart"
                action="All"
                onAction={() => open('heart')}
                accent={accent}
              />
              <View style={styles.pair}>
                {heart.map((key) => (
                  <MetricTile
                    key={key}
                    testID={`health-heart-${key}`}
                    reading={readingFor(key, summary, i)}
                    accent={accent}
                    onPress={() => open('metric', key)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {/* What their own data shows: at most three here, all on Insights. */}
          {insights.length > 0 ? (
            <Tile
              testID="health-insights"
              onPress={() => open('insights')}
              style={styles.signals}
              accessibilityLabel={`Insights. ${insights
                .slice(0, 3)
                .map((insight) => insight.title)
                .join(' ')}`}
            >
              <View style={styles.signalsHead}>
                <Text style={styles.kicker}>INSIGHTS</Text>
                <Feather name="chevron-right" size={16} color={colors.textMuted} />
              </View>
              <View>
                {insights.slice(0, 3).map((insight, n) => (
                  <InsightRow
                    key={insight.id}
                    testID={`health-insight-${insight.id}`}
                    insight={insight}
                    accent={accent}
                    divider={n > 0}
                  />
                ))}
              </View>
            </Tile>
          ) : null}
        </>
      )}

      <TrainingTile accent={accent} wearable onOpen={() => open('training')} />

      <Pressable
        testID="health-devices"
        onPress={() => open('devices')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.devices, pressed && styles.faded]}
      >
        <Feather name="link" size={14} color={colors.textMuted} />
        <Text style={styles.devicesText} numberOfLines={1}>
          {setupNames(setup)}
          {lastSynced ? ` · synced ${syncedAgo(lastSynced)}` : ''}
        </Text>
        <Text style={[styles.devicesManage, { color: accent }]}>Manage</Text>
      </Pressable>

      <Text style={styles.caption}>
        Against your usual, from the 30 days before (the 7 days before while it’s learned). For
        general fitness, not medical advice.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  loading: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  failed: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  dateArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLift,
  },
  dateText: {
    ...typeScale.label,
    color: colors.textPrimary,
    minWidth: 110,
    textAlign: 'center',
  },
  faded: {
    opacity: 0.4,
  },
  setUp: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  setUpIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    letterSpacing: 1,
  },
  heroTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  signals: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  signalsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  signal: {
    flex: 1,
    gap: 2,
  },
  signalValue: {
    fontFamily: fonts.monoBold,
    fontSize: 20,
    color: colors.textPrimary,
  },
  signalChange: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
  },
  recovery: {
    gap: 2,
  },
  recoveryLine: {
    ...typeScale.secondary,
    color: colors.textSecondaryBright,
  },
  secondary: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  pair: {
    flexDirection: 'row',
    gap: widgetGap,
  },
  half: {
    flex: 1,
    gap: spacing.sm,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tileName: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
  },
  tileValue: {
    fontFamily: fonts.monoBold,
    fontSize: 22,
    color: colors.textPrimary,
  },
  tileUnit: {
    ...typeScale.caption,
    fontFamily: fonts.body,
    color: colors.textMuted,
  },
  caption: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  block: {
    gap: spacing.sm,
  },
  training: {
    gap: spacing.md,
  },
  trainingHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  trainingWords: {
    flex: 1,
    gap: 2,
  },
  trainingTitle: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  addText: {
    ...typeScale.secondary,
    color: colors.textSecondaryBright,
  },
  devices: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
  },
  devicesText: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    flex: 1,
  },
  devicesManage: {
    ...typeScale.label,
  },
});
