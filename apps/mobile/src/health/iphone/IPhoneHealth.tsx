import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SecondaryButton } from '../../design/Button';
import { Glyph } from '../../design/Glyph';
import { SegmentedControl } from '../../design/SegmentedControl';
import { Skeleton } from '../../design/Skeleton';
import { StatTiles, type StatTile } from '../../design/StatTiles';
import { Text } from '../../design/Text';
import { colors, radii, spacing, typeScale } from '../../design/theme';
import { Ring } from '../preview/healthCharts';
import { HealthFailed, HealthPrompt } from '../preview/healthParts';
import {
  anythingRead,
  figuresFor,
  METRIC_INFO,
  PERIOD_CAPTION,
  steadinessWhen,
  type HealthPeriod,
  type MetricKey,
  type PeriodFigures,
} from './iphoneHealthFigures';
import type { IPhoneHealthRead } from './iphoneHealthRead';
import { useIPhoneHealth, type IPhoneHealth as IPhoneHealthState } from './useIPhoneHealth';

// iPhone-only Health (Harbir's brief, 2026-11-27, approved as a design; made real in Phase 5; Meet
// Day since 2026-12-05; square widgets since his ask the same day -- "the bar charts are pointless
// everywhere"): what Health shows someone whose only device is an iPhone -- what an iPhone measures
// by itself, at a glance. Steps the one wide widget with its ring against the person's typical day
// (kept -- his pick), then Activity (walking and running distance, flights climbed) and Mobility
// (walking speed, steadiness, asymmetry, double support time) as square widgets, each its figure
// in mono over how it compares with the days before -- for today, the last 7 days or the last 30.
// Read from Apple Health on the phone, never stored (useIPhoneHealth). No sleep and no heart: an
// iPhone alone can't measure them reliably. A figure that isn't there is a dash and why, never 0.

const PERIODS: { label: string; value: HealthPeriod }[] = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
];

function formatValue(metric: MetricKey, value: number): string {
  const { digits } = METRIC_INFO[metric];
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** A unit as it follows its figure: "%" close, any other a space apart. */
function unitOf(metric: MetricKey): string {
  return METRIC_INFO[metric].unit;
}

/** Steps: the one wide widget, its ring against the person's typical day beside it. */
function stepsTile(period: HealthPeriod, figures: PeriodFigures, accent: string): StatTile {
  const percent = figures.ratio !== null ? Math.round(figures.ratio * 100) : null;
  const label = period === 'day' ? 'Steps today' : 'Steps a day';
  if (figures.value === null) {
    return {
      key: 'steps',
      testID: 'iphone-health-steps',
      wide: true,
      label,
      value: '—',
      note: figures.missing ?? 'Not measured yet',
    };
  }
  const value = formatValue('steps', figures.value);
  const note = [
    figures.change?.text ?? null,
    figures.total !== undefined ? `${figures.total.toLocaleString('en-US')} in all` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    key: 'steps',
    testID: 'iphone-health-steps',
    wide: true,
    label,
    value,
    note: note || null,
    accessibilityLabel: [
      `${value} steps${period === 'day' ? ' today' : ' a day'}`,
      percent !== null ? `${percent}% ${figures.ratioLabel}` : null,
      note || null,
    ]
      .filter(Boolean)
      .join(', '),
    beside:
      percent !== null && figures.ratio !== null ? (
        <View style={styles.ringBlock}>
          <Ring
            testID="iphone-health-steps-ring"
            size={84}
            stroke={7}
            progress={Math.min(1, figures.ratio)}
            color={accent}
          >
            <Text style={styles.ringValue}>{percent}%</Text>
          </Ring>
          <Text style={styles.ringCaption} numberOfLines={2}>
            {percent}% {figures.ratioLabel}
          </Text>
        </View>
      ) : undefined,
  };
}

/** A measure as a square widget: its figure over how it compares -- or a dash and why. */
function measureTile(
  metric: 'distance' | 'flights' | 'walkingSpeed' | 'asymmetry' | 'doubleSupport',
  figures: PeriodFigures,
): StatTile {
  const info = METRIC_INFO[metric];
  if (figures.value === null) {
    return {
      key: metric,
      testID: `iphone-health-${metric}`,
      label: info.name,
      value: '—',
      note: figures.missing ?? 'Not measured yet',
      accessibilityLabel: `${info.name}, ${info.what}, not measured: ${figures.missing ?? 'not measured yet'}`,
    };
  }
  const value = formatValue(metric, figures.value);
  return {
    key: metric,
    testID: `iphone-health-${metric}`,
    label: info.name,
    value,
    unit: unitOf(metric),
    note: figures.change?.text ?? null,
    accessibilityLabel: [
      `${info.name}, ${value} ${unitOf(metric)}`,
      info.what,
      figures.change?.text ?? null,
    ]
      .filter(Boolean)
      .join(', '),
  };
}

/**
 * Walking steadiness: Apple's own figure and when it was worked out (about weekly). Apple's three
 * levels aren't shown: the library offers no way to ask Apple for them, and Progresso never guesses
 * Apple's cut-offs.
 */
function steadinessTile(read: IPhoneHealthRead, now: Date): StatTile {
  const info = METRIC_INFO.steadiness;
  const steadiness = read.steadiness;
  if (steadiness === null) {
    return {
      key: 'steadiness',
      testID: 'iphone-health-steadiness',
      label: info.name,
      value: '—',
      note: 'Needs a few weeks of walking with your iPhone in a pocket',
    };
  }
  return {
    key: 'steadiness',
    testID: 'iphone-health-steadiness',
    label: info.name,
    value: String(Math.round(steadiness.pct)),
    unit: '%',
    note: steadinessWhen(steadiness.at, now),
    accessibilityLabel: `${info.name}, ${Math.round(steadiness.pct)}%, ${info.what}, ${steadinessWhen(steadiness.at, now)}`,
  };
}

// --- The page ---------------------------------------------------------------------------------

/**
 * One prompt in place of a page of empty rows: not connected yet (Connect asks Apple Health), not
 * here at all, or connected with nothing come back -- Apple never says whether reading was
 * allowed, so that last one says where to check.
 */
function NothingYet({ health }: { health: IPhoneHealthState }) {
  const notAsked = health.access === 'notAsked';
  const unavailable = health.access === 'unavailable';
  const title = notAsked
    ? 'Your iPhone already counts your steps'
    : unavailable
      ? 'Apple Health isn’t available here'
      : 'Nothing from Apple Health yet';
  const body = notAsked
    ? 'Connect Apple Health to see your activity and how you walk, with no watch needed. It’s read on this iPhone and never stored.'
    : unavailable
      ? 'Your activity shows here on an iPhone with Apple Health.'
      : 'Carry your iPhone as you walk and it fills in. If you turned Progresso off in Apple Health, turn it back on in the Health app.';
  return (
    <HealthPrompt testID="iphone-health-nothing" title={title} body={body} actionsAlign="start">
      {notAsked ? (
        <SecondaryButton
          testID="iphone-health-connect"
          label="Connect Apple Health"
          icon="heart"
          size="md"
          loading={health.connecting}
          onPress={() => void health.connect()}
        />
      ) : null}
    </HealthPrompt>
  );
}

export function IPhoneHealth({
  accent,
  onAddDevice,
  health: given,
}: {
  accent: string;
  /** A watch or ring is always a tap away, never pushed. */
  onAddDevice?: () => void;
  /** For tests: what's read, in place of Apple Health. */
  health?: IPhoneHealthState;
}) {
  const [period, setPeriod] = useState<HealthPeriod>('day');
  const own = useIPhoneHealth();
  const health = given ?? own;
  const read = health.read;
  const now = health.readAt ?? new Date();
  const showPage = health.access === 'asked' && read !== null && anythingRead(read);

  return (
    <View testID="iphone-health" style={styles.page}>
      {health.error ? (
        <HealthFailed testID="iphone-health-error" message={health.error} onRetry={health.retry} />
      ) : null}

      {health.access === null || (health.loading && read === null && health.access === 'asked') ? (
        <View
          testID="iphone-health-loading"
          style={styles.loading}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Reading Apple Health"
        >
          <Skeleton height={32} radius={radii.sm} />
          <Skeleton width={140} height={36} radius={radii.sm} />
          <Skeleton width={180} height={14} radius={radii.sm} />
          <Skeleton height={64} radius={radii.sm} />
        </View>
      ) : !showPage ? (
        health.error && health.access === 'asked' ? null : (
          <NothingYet health={health} />
        )
      ) : (
        <>
          <View style={styles.periods}>
            <SegmentedControl
              testID="iphone-health-period"
              options={PERIODS}
              value={period}
              onChange={setPeriod}
              accentColor={accent}
              stretch
              sliding
            />
            <Text testID="iphone-health-period-caption" style={styles.periodCaption}>
              {PERIOD_CAPTION[period]}
            </Text>
          </View>

          <StatTiles
            testID="iphone-health-hero"
            arrive
            tiles={[stepsTile(period, figuresFor('steps', period, read, now), accent)]}
          />

          <StatTiles
            testID="iphone-health-activity"
            title="Activity"
            arrive
            firstIndex={1}
            tiles={[
              measureTile('distance', figuresFor('distance', period, read, now)),
              measureTile('flights', figuresFor('flights', period, read, now)),
            ]}
          />

          <View style={styles.part}>
            <View style={styles.partHead}>
              <Text style={styles.partTitle} accessibilityRole="header">
                Mobility
              </Text>
              <Text style={styles.partNote}>From how you walk with your iPhone in a pocket</Text>
            </View>
            <StatTiles
              testID="iphone-health-mobility"
              arrive
              firstIndex={3}
              tiles={[
                measureTile('walkingSpeed', figuresFor('walkingSpeed', period, read, now)),
                steadinessTile(read, now),
                measureTile('asymmetry', figuresFor('asymmetry', period, read, now)),
                measureTile('doubleSupport', figuresFor('doubleSupport', period, read, now)),
              ]}
            />
          </View>
          <Text style={styles.footnote}>
            Read from Apple Health on this iPhone, never stored. Changes are against the days
            before, never judged good or bad.
          </Text>
        </>
      )}

      {onAddDevice ? (
        <Pressable
          testID="iphone-health-add-device"
          onPress={onAddDevice}
          accessibilityRole="button"
          style={({ pressed }) => [styles.addRow, pressed && styles.pressed]}
        >
          <Glyph icon="plus-circle" size={16} color={accent} />
          <Text style={styles.addText}>Add a watch</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: spacing.xl,
  },
  loading: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  periods: {
    gap: spacing.xs,
  },
  periodCaption: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
  },
  // The steps ring beside its figure, what it measures under it.
  ringBlock: {
    width: 96,
    alignItems: 'center',
    gap: spacing.xs,
  },
  ringValue: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  ringCaption: {
    ...typeScale.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  part: {
    gap: spacing.sm,
  },
  partHead: {
    gap: 2,
  },
  partTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  partNote: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  footnote: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  addText: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
});
