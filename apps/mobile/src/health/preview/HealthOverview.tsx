import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../../design/Button';
import { FigureLine, inlineFigure } from '../../design/FigureLine';
import { Glyph } from '../../design/Glyph';
import { haptic } from '../../design/haptics';
import { IconButton } from '../../design/IconButton';
import { Skeleton } from '../../design/Skeleton';
import { HeroFigure } from '../../design/StatStrip';
import { Text } from '../../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../../design/theme';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import { computeWeeklyVolumeKg, computeWeeklyWorkoutCounts } from '../../progress/trainingOverTime';
import {
  hasData,
  metricInfo,
  nightOn,
  readingFor,
  seriesOf,
  type HealthSummary,
  type MetricReading,
} from '../data/healthSummary';
import { insightsFor, trainingDaysOf } from '../data/insights';
import { recoveryLine, SIGNAL_KEYS } from '../data/recovery';
import { useHealthData } from '../data/useHealthData';
import { useHealthSetup } from '../data/useHealthSetup';
import { IPhoneHealth } from '../iphone/IPhoneHealth';
import { syncedAgo } from '../sync/syncCardParts';
import { askToConnectOura } from '../oura/OuraCard';
import { OURA_OPEN } from '../oura/ouraAvailability';
import { ouraConnected, syncOura, useOura } from '../oura/ouraStore';
import { syncAppleHealth, useAppleHealthSync } from '../sync/appleHealthSyncStore';
import { Columns, StackedBar, stageParts } from './healthCharts';
import {
  anyDevice,
  clockTime,
  hasWearable,
  hoursMinutes,
  metricsFor,
  needsAppleHealthSync,
  phoneOnly,
  setupNames,
  type DeviceSetup,
  type MetricKey,
} from './healthCatalog';
import { HealthPart, InsightRow, MetricRow, readingLabel } from './healthParts';
import type { HealthPage } from './healthPreview';

type Open = (page: HealthPage, metric?: MetricKey, onboarding?: boolean) => void;

/** Stepping to another day: its figures fade up from where they were (Harbir's pick). */
const DAY_FADE_FROM = 0.25;
const DAY_FADE_MS = 260;

/** "Today", "Yesterday", or "Tue, Nov 25". */
function dayLabel(offset: number, now = new Date()): string {
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Yesterday';
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
  return day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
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
 * A part of the overview that opens a page: a section on a hairline, its heading plain with a
 * chevron, the whole of it one button that lights while pressed.
 */
function OpenPart({
  title,
  onPress,
  first,
  testID,
  accessibilityLabel,
  children,
}: {
  title: string;
  onPress: () => void;
  first?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  children: ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.openPart,
        !first && styles.partRule,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.openHead}>
        <Text style={styles.partTitle}>{title}</Text>
        <Glyph icon="chevron-right" size={18} color={colors.textMuted} />
      </View>
      {children}
    </Pressable>
  );
}

/**
 * Training, Progresso's own and always here: this week's workouts over the last 4 weeks' volume.
 * Read from the all-time history already loaded for the app.
 */
function TrainingPart({
  accent,
  wearable,
  first,
  onOpen,
}: {
  accent: string;
  wearable: boolean;
  first?: boolean;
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
    <OpenPart
      testID="health-training"
      title={wearable ? 'Training & Recovery' : 'Training'}
      first={first}
      onPress={onOpen}
    >
      <Text testID="health-training-title" style={styles.line}>
        <Text style={inlineFigure}>{workouts}</Text>
        {workouts === 1 ? ' workout this week' : ' workouts this week'}
      </Text>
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
          height={44}
          color={accent}
          gap={10}
        />
      ) : (
        <Text style={styles.note}>Your weekly volume shows here once you’ve trained.</Text>
      )}
    </OpenPart>
  );
}

/** What to do first: a plain heading, a line on it, and its buttons -- no card, no icon. */
function Prompt({
  testID,
  title,
  body,
  children,
}: {
  testID: string;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <View testID={testID} style={styles.prompt}>
      <Text style={styles.promptTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.promptBody}>{body}</Text>
      {children ? <View style={styles.promptActions}>{children}</View> : null}
    </View>
  );
}

/** Placeholders shaped like the page, shimmering while it's read. */
function Loading({ testID }: { testID: string }) {
  return (
    <View
      testID={testID}
      style={styles.loading}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Reading your health data"
    >
      <Skeleton width={140} height={36} radius={radii.sm} />
      <Skeleton width={200} height={14} radius={radii.sm} />
      <Skeleton height={8} radius={radii.pill} />
      <View style={styles.loadingRows}>
        <Skeleton width={120} height={20} radius={radii.sm} />
        <Skeleton height={44} radius={radii.sm} />
        <Skeleton height={44} radius={radii.sm} />
      </View>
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
      <Text style={styles.promptBody}>{message}</Text>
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

/** A recovery signal in its part: its name, and its figure over how it compares. */
function SignalRow({ reading, divider }: { reading: MetricReading; divider: boolean }) {
  return (
    <View testID={`health-signal-${reading.key}`} style={[styles.signal, divider && styles.rule]}>
      <Text style={styles.signalName}>{reading.short}</Text>
      <View style={styles.signalFigures}>
        <Text style={styles.signalValue}>
          {reading.value ?? '—'}
          {reading.value && reading.unit ? <Text style={styles.unit}> {reading.unit}</Text> : null}
        </Text>
        {reading.change ? <Text style={styles.signalChange}>{reading.change}</Text> : null}
      </View>
    </View>
  );
}

/**
 * Health's overview (Phase 5: real data; Meet Day since 2026-12-05), made for each person's
 * devices -- what they said they use (Set Up Health): only what those devices give is shown, never
 * a list of "not available". A watch brings recovery signals, sleep and the heart, from what Apple
 * Health sync keeps; a phone alone is iPhone-only Health, read on the phone; with nothing set up,
 * Health starts from their own training with Set Up Health a tap away. A setup can always be
 * changed (Devices).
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
          title="Bring in your health data"
          body="Tell Health what you use -- your iPhone, a watch or ring, or nothing at all. Your training is already here."
        >
          <PrimaryButton
            testID="health-set-up-button"
            label="Set Up Health"
            onPress={() => open('setup')}
            accentColor={accent}
          />
        </Prompt>
      ) : null}
      <TrainingPart
        accent={accent}
        wearable={false}
        first={setup !== null}
        onOpen={() => open('training')}
      />
      {setup !== null && !anyDevice(setup) ? (
        <Pressable
          testID="health-add-wearable"
          onPress={() => open('setup')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.footRow, pressed && styles.pressed]}
        >
          <Glyph icon="plus-circle" size={16} color={accent} />
          <Text style={styles.footText}>Add your iPhone, a watch or a ring</Text>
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
  const reduceMotion = useReduceMotionPreference();
  const dayFade = useRef(new Animated.Value(1)).current;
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
            title="Bring in your ring’s data"
            body="Connect Oura for your sleep, readiness and heart. It’s read only, never written."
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
            title="Bring in your watch’s data"
            body="Connect Apple Health for your sleep, heart and activity. It’s read only, never written."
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
        <TrainingPart accent={accent} wearable onOpen={() => open('training')} />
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
  // Last night leads (Harbir's pick); with no sleep from these devices at all, the day's steps.
  const sleepLeads = hasData(summary, 'sleep_asleep_s');
  // The latest either brought in.
  const lastSynced =
    [
      appleConnected ? sync.connection?.lastSyncedAt : null,
      ringConnected ? oura.connection?.lastSyncedAt : null,
    ]
      .filter((at): at is string => typeof at === 'string')
      .sort()
      .at(-1) ?? null;

  // Another day: a selection tick, and its figures fade up from where they were.
  const stepTo = (offset: number) => {
    if (offset === dayOffset) return;
    haptic('selection');
    setDayOffset(offset);
    if (reduceMotion) return;
    dayFade.setValue(DAY_FADE_FROM);
    Animated.timing(dayFade, {
      toValue: 1,
      duration: DAY_FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const day = dayLabel(dayOffset);
  const dayWords = <Text testID="health-day">{day}</Text>;
  const arrows = (
    <View style={styles.arrows}>
      <IconButton
        bare
        testID="health-day-back"
        icon="chevron-left"
        onPress={() => stepTo(Math.min(last, dayOffset + 1))}
        disabled={dayOffset >= last}
        accessibilityLabel="Previous day"
      />
      <IconButton
        bare
        testID="health-day-forward"
        icon="chevron-right"
        onPress={() => stepTo(Math.max(0, dayOffset - 1))}
        disabled={dayOffset === 0}
        accessibilityLabel="Next day"
      />
    </View>
  );
  const stepsValue = steps.value !== null && !steps.asOf ? steps.value : '—';
  const stepsColumns = stepsWeek.some((v) => v !== null) ? (
    <Columns
      values={stepsWeek}
      highlight={stepsWeek.length - 1}
      height={32}
      color={accent}
      gap={3}
    />
  ) : null;
  const stepsSource = (
    <Text testID="health-activity-source" style={styles.note}>
      {steps.source ?? 'From Apple Health'}
    </Text>
  );

  return (
    <Page>
      {data.error ? (
        <Failed testID="health-error" message={data.error} onRetry={data.retry} />
      ) : null}

      {nothing ? (
        <Prompt
          testID="health-nothing"
          title={appleConnected ? 'Nothing from your watch yet' : 'Nothing from your ring yet'}
          body={
            appleConnected
              ? 'Wear it through a day and a night, and Health fills in as Apple Health syncs.'
              : 'Wear it through a night and open the Oura app, and Health fills in as it syncs.'
          }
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
        <Animated.View style={{ opacity: dayFade }}>
          {/* The one big figure: last night's sleep, opening Sleep -- the day's arrows beside it. */}
          {sleepLeads ? (
            <View style={styles.hero}>
              <View style={styles.heroRow}>
                <Pressable
                  testID="health-sleep"
                  onPress={() => open('sleep')}
                  accessibilityRole="button"
                  accessibilityLabel={
                    night?.asleepS != null
                      ? `Sleep ${hoursMinutes(night.asleepS)}, ${day}`
                      : `Sleep, nothing that night, ${day}`
                  }
                  style={({ pressed }) => [styles.heroPress, pressed && styles.faded]}
                >
                  <HeroFigure
                    testID="health-sleep-value"
                    value={night?.asleepS != null ? hoursMinutes(night.asleepS) : '—'}
                    label={<Text style={styles.heroLabel}>Asleep · {dayWords}</Text>}
                  />
                  {night?.inBedS != null ? (
                    <FigureLine
                      testID="health-sleep-night"
                      figures={[
                        { value: hoursMinutes(night.inBedS), words: 'in bed' },
                        { value: `${clockTime(night.start)} – ${clockTime(night.end)}` },
                      ]}
                    />
                  ) : (
                    <Text style={styles.line}>No night logged</Text>
                  )}
                </Pressable>
                {arrows}
              </View>
              {night && stageParts(night).length > 0 ? (
                <StackedBar height={8} parts={stageParts(night).reverse()} />
              ) : null}
            </View>
          ) : (
            <View style={styles.hero}>
              <View style={styles.heroRow}>
                <Pressable
                  testID="health-activity"
                  onPress={() => open('activity')}
                  accessibilityRole="button"
                  accessibilityLabel={`Activity. ${readingLabel(steps)}, ${day}`}
                  style={({ pressed }) => [styles.heroPress, pressed && styles.faded]}
                >
                  <HeroFigure
                    testID="health-activity-steps"
                    value={stepsValue}
                    tail=" steps"
                    label={<Text style={styles.heroLabel}>{dayWords}</Text>}
                  />
                  {stepsSource}
                </Pressable>
                {arrows}
              </View>
              {stepsColumns}
            </View>
          )}

          {/* Recovery: the signals behind it, each against its usual, named and never scored. */}
          {signals.length > 0 ? (
            <OpenPart
              testID="health-recovery-signals"
              title="Recovery"
              onPress={() => open('recovery')}
              accessibilityLabel={[
                'Recovery signals',
                recovery?.line,
                ...signals.map(readingLabel),
                recovery?.note,
              ]
                .filter(Boolean)
                .join('. ')}
            >
              {recovery ? (
                <View style={styles.recovery}>
                  <Text testID="health-recovery-line" style={styles.lineBright}>
                    {recovery.line}
                  </Text>
                  {recovery.note ? (
                    <Text testID="health-recovery-note" style={styles.note}>
                      {recovery.note}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View>
                {signals.map((reading, n) => (
                  <SignalRow key={reading.key} reading={reading} divider={n > 0} />
                ))}
              </View>
            </OpenPart>
          ) : null}

          {sleepLeads ? (
            <OpenPart
              testID="health-activity"
              title="Activity"
              onPress={() => open('activity')}
              accessibilityLabel={`Activity. ${readingLabel(steps)}`}
            >
              <Text testID="health-activity-steps" style={styles.partFigure}>
                {stepsValue}
                <Text style={styles.unit}> steps</Text>
              </Text>
              {stepsColumns}
              {stepsSource}
            </OpenPart>
          ) : null}

          {heart.length > 0 ? (
            <HealthPart title="Heart" action="All" onAction={() => open('heart')}>
              <View>
                {heart.map((key, n) => (
                  <MetricRow
                    key={key}
                    testID={`health-heart-${key}`}
                    reading={readingFor(key, summary, i)}
                    divider={n > 0}
                    onPress={() => open('metric', key)}
                  />
                ))}
              </View>
            </HealthPart>
          ) : null}

          {/* What their own data shows: at most three here, all on Insights. */}
          {insights.length > 0 ? (
            <OpenPart
              testID="health-insights"
              title="Insights"
              onPress={() => open('insights')}
              accessibilityLabel={`Insights. ${insights
                .slice(0, 3)
                .map((insight) => insight.title)
                .join(' ')}`}
            >
              <View>
                {insights.slice(0, 3).map((insight, n) => (
                  <InsightRow
                    key={insight.id}
                    testID={`health-insight-${insight.id}`}
                    insight={insight}
                    divider={n > 0}
                  />
                ))}
              </View>
            </OpenPart>
          ) : null}
        </Animated.View>
      )}

      <TrainingPart accent={accent} wearable onOpen={() => open('training')} />

      <Pressable
        testID="health-devices"
        onPress={() => open('devices')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.footRow, styles.partRule, pressed && styles.pressed]}
      >
        <Glyph icon="link" size={14} color={colors.textMuted} />
        <Text style={styles.footText} numberOfLines={1}>
          {setupNames(setup)}
          {lastSynced ? ` · synced ${syncedAgo(lastSynced)}` : ''}
        </Text>
        <Text style={[styles.manage, { color: accent }]}>Manage</Text>
      </Pressable>

      <Text style={[styles.note, styles.closing]}>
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
    paddingBottom: spacing.xl,
  },
  loading: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  loadingRows: {
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  failed: {
    gap: spacing.sm,
    alignItems: 'flex-start',
    marginBottom: spacing.lg,
  },
  prompt: {
    gap: spacing.xs,
  },
  promptTitle: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  promptBody: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  promptActions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  hero: {
    gap: spacing.md,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  heroPress: {
    flex: 1,
    gap: spacing.xs,
  },
  heroLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  arrows: {
    flexDirection: 'row',
    marginRight: -spacing.sm,
  },
  faded: {
    opacity: 0.6,
  },
  // A part: a section on a hairline (Meet Day), more room above its heading than under it.
  openPart: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  partRule: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  openHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  partTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  partFigure: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  lineBright: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  closing: {
    marginTop: spacing.lg,
  },
  unit: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  recovery: {
    gap: 2,
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingVertical: spacing.xs,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  signalName: {
    ...typeScale.headline,
    color: colors.textPrimary,
    flex: 1,
  },
  signalFigures: {
    alignItems: 'flex-end',
    gap: 2,
  },
  signalValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  signalChange: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  footRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingBottom: spacing.sm,
  },
  footText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flex: 1,
  },
  manage: {
    ...typeScale.footnote,
    fontFamily: fonts.semibold,
  },
});
