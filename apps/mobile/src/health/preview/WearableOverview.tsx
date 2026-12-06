import { useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../../design/Button';
import { FigureLine } from '../../design/FigureLine';
import { Glyph } from '../../design/Glyph';
import { IconButton } from '../../design/IconButton';
import { HeroFigure } from '../../design/StatStrip';
import { StatTiles } from '../../design/StatTiles';
import { Text } from '../../design/Text';
import { haptic } from '../../design/haptics';
import { colors, fonts, spacing, typeScale } from '../../design/theme';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import {
  hasData,
  type HealthSummary,
  metricInfo,
  nightOn,
  readingFor,
} from '../data/healthSummary';
import { insightsFor, trainingDaysOf } from '../data/insights';
import { recoveryLine, SIGNAL_KEYS } from '../data/recovery';
import { useHealthData } from '../data/useHealthData';
import { askToConnectOura } from '../oura/OuraCard';
import { OURA_OPEN } from '../oura/ouraAvailability';
import { ouraConnected, syncOura, useOura } from '../oura/ouraStore';
import { syncAppleHealth, useAppleHealthSync } from '../sync/appleHealthSyncStore';
import { syncedAgo } from '../sync/syncCardParts';
import {
  clockTime,
  type DeviceSetup,
  hoursMinutes,
  type MetricKey,
  metricsFor,
  needsAppleHealthSync,
  setupNames,
} from './healthCatalog';
import {
  HealthFailed,
  HealthOpenPart,
  HealthPrompt,
  healthRules,
  InsightRow,
  readingLabel,
  readingTile,
} from './healthParts';
import { type HealthPage } from './healthPreview';
import { Loading, overviewStyles, Page, TrainingPart } from './overviewParts';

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

/** A recovery signal in its part: its name, and its figure over how it compares. */
/** A watch's or ring's Health: what Apple Health sync and Oura keep, one day at a time. */
export function WearableOverview({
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
          <HealthPrompt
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
          </HealthPrompt>
        ) : (
          <HealthPrompt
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
          </HealthPrompt>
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
          <HealthFailed
            style={overviewStyles.failed}
            testID="health-error"
            message={data.error}
            onRetry={data.retry}
          />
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
  const stepsSource = (
    <Text testID="health-activity-source" style={overviewStyles.note}>
      {steps.source ?? 'From Apple Health'}
    </Text>
  );

  return (
    <Page>
      {data.error ? (
        <HealthFailed
          style={overviewStyles.failed}
          testID="health-error"
          message={data.error}
          onRetry={data.retry}
        />
      ) : null}

      {nothing ? (
        <HealthPrompt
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
        </HealthPrompt>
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
                    roll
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
                    <Text style={overviewStyles.line}>No night logged</Text>
                  )}
                </Pressable>
                {arrows}
              </View>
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
                    roll
                    testID="health-activity-steps"
                    value={stepsValue}
                    tail=" steps"
                    label={<Text style={styles.heroLabel}>{dayWords}</Text>}
                  />
                  {stepsSource}
                </Pressable>
                {arrows}
              </View>
            </View>
          )}

          {/* Recovery: the signals behind it, each against its usual, named and never scored --
              a square widget each (Harbir's ask, 2026-12-05). */}
          {signals.length > 0 ? (
            <View testID="health-recovery-signals" style={styles.part}>
              <StatTiles
                title="Recovery"
                action={{
                  label: 'More',
                  onPress: () => open('recovery'),
                  testID: 'health-recovery-more',
                }}
                arrive
                firstIndex={1}
                tiles={signals.map((reading) =>
                  readingTile(reading, {
                    testID: `health-signal-${reading.key}`,
                    onPress: () => open('recovery'),
                  }),
                )}
              />
              {recovery ? (
                <View style={styles.recovery}>
                  <Text testID="health-recovery-line" style={styles.lineBright}>
                    {recovery.line}
                  </Text>
                  {recovery.note ? (
                    <Text testID="health-recovery-note" style={overviewStyles.note}>
                      {recovery.note}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Activity and the heart: the day's steps (when sleep leads) and the heart's highlights,
              each a widget opening its page. */}
          {sleepLeads || heart.length > 0 ? (
            <View style={styles.part}>
              <StatTiles
                testID="health-activity-heart"
                title={sleepLeads ? (heart.length > 0 ? 'Activity & Heart' : 'Activity') : 'Heart'}
                action={
                  heart.length > 0
                    ? { label: 'Heart', onPress: () => open('heart'), testID: 'health-heart-all' }
                    : undefined
                }
                arrive
                firstIndex={1 + signals.length}
                tiles={[
                  ...(sleepLeads
                    ? [
                        {
                          ...readingTile(steps, {
                            testID: 'health-activity',
                            label: 'Steps',
                            onPress: () => open('activity'),
                          }),
                          value: stepsValue,
                          unit: undefined,
                          // Its own figure even before it's measured: Activity opens either way.
                          onPress: () => open('activity'),
                        },
                      ]
                    : []),
                  ...heart.map((key) =>
                    readingTile(readingFor(key, summary, i), {
                      testID: `health-heart-${key}`,
                      onPress: () => open('metric', key),
                    }),
                  ),
                ]}
              />
              {sleepLeads ? stepsSource : null}
            </View>
          ) : null}

          {/* What their own data shows: at most three here, all on Insights. */}
          {insights.length > 0 ? (
            <HealthOpenPart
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
            </HealthOpenPart>
          ) : null}
        </Animated.View>
      )}

      <TrainingPart
        accent={accent}
        wearable
        firstIndex={2 + signals.length + heart.length}
        onOpen={() => open('training')}
      />

      <Pressable
        testID="health-devices"
        onPress={() => open('devices')}
        accessibilityRole="button"
        style={({ pressed }) => [
          overviewStyles.footRow,
          healthRules.part,
          pressed && overviewStyles.pressed,
        ]}
      >
        <Glyph icon="link" size={14} color={colors.textMuted} />
        <Text style={overviewStyles.footText} numberOfLines={1}>
          {setupNames(setup)}
          {lastSynced ? ` · synced ${syncedAgo(lastSynced)}` : ''}
        </Text>
        <Text style={[styles.manage, { color: accent }]}>Manage</Text>
      </Pressable>

      <Text style={[overviewStyles.note, styles.closing]}>
        Against your usual, from the 30 days before (the 7 days before while it’s learned). For
        general fitness, not medical advice.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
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
  partFigure: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  lineBright: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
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
  // A part of the page: its widgets, 20pt below the one before.
  part: {
    marginTop: spacing.xl,
    gap: spacing.md,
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
  manage: {
    ...typeScale.footnote,
    fontFamily: fonts.semibold,
  },
});
