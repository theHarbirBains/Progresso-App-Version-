import { Feather } from '@expo/vector-icons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SecondaryButton } from '../../design/Button';
import { SegmentedControl } from '../../design/SegmentedControl';
import { Text } from '../../design/Text';
import { colors, fonts, radii, spacing, typeScale, widgetGap } from '../../design/theme';
import { withAlpha } from '../../theme/accentColor';
import { Columns, Ring } from '../preview/healthCharts';
import {
  anythingRead,
  figuresFor,
  METRIC_INFO,
  PERIOD_CAPTION,
  steadinessWhen,
  type Change,
  type HealthPeriod,
  type MetricKey,
  type PeriodFigures,
} from './iphoneHealthFigures';
import type { IPhoneHealthRead } from './iphoneHealthRead';
import { useIPhoneHealth, type IPhoneHealth as IPhoneHealthState } from './useIPhoneHealth';

// iPhone-only Health (Harbir's brief, 2026-11-27, approved as a design; made real in Phase 5): what
// Health shows someone whose only device is an iPhone -- what an iPhone measures by itself, at a
// glance. Activity (steps, walking and running distance, flights climbed) and Mobility (walking
// speed, steadiness, asymmetry, double support time), each in its own widget with a large figure,
// a compact chart and how it compares with the days before -- for today, the last 7 days or the
// last 30. Read from Apple Health on the phone, never stored (useIPhoneHealth). No sleep and no
// heart: an iPhone alone can't measure them reliably. A figure that isn't there says why, never 0.

type FeatherName = ComponentProps<typeof Feather>['name'];

const PERIODS: { label: string; value: HealthPeriod }[] = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
];

/**
 * A widget: a raised tile, as the rest of Health's are -- Health sits inside Progress's own card,
 * and a card never holds another. The steps widget, the one hero, has the accent's edge.
 */
function Widget({
  children,
  hero,
  accent,
  testID,
}: {
  children: ReactNode;
  hero?: boolean;
  accent: string;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={[
        styles.widget,
        hero && { backgroundColor: withAlpha(accent, 0.07), borderColor: withAlpha(accent, 0.3) },
      ]}
    >
      {children}
    </View>
  );
}

function formatValue(metric: MetricKey, value: number): string {
  const { digits } = METRIC_INFO[metric];
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** How it compares: an arrow and a few words, never coloured as good or bad. */
function ChangeLine({ change, testID }: { change: Change; testID?: string }) {
  const icon: FeatherName =
    change.direction === 'up'
      ? 'arrow-up-right'
      : change.direction === 'down'
        ? 'arrow-down-right'
        : 'minus';
  return (
    <View testID={testID} style={styles.change}>
      <Feather name={icon} size={12} color={colors.textSecondary} />
      <Text style={styles.changeText} numberOfLines={2}>
        {change.text}
      </Text>
    </View>
  );
}

/** A chart's start, middle and end, under it. */
function Axis({ labels }: { labels: [string, string, string] }) {
  return (
    <View style={styles.axis}>
      {labels.map((label, i) => (
        <Text
          key={i}
          style={[styles.axisLabel, i === 1 && styles.axisMiddle, i === 2 && styles.axisEnd]}
          numberOfLines={1}
        >
          {label}
        </Text>
      ))}
    </View>
  );
}

function WidgetHead({ metric, accent }: { metric: MetricKey; accent: string }) {
  const info = METRIC_INFO[metric];
  return (
    <View style={styles.head}>
      <View style={[styles.headIcon, { backgroundColor: withAlpha(accent, 0.14) }]}>
        <Feather name={info.icon} size={13} color={accent} />
      </View>
      <Text style={styles.headName} numberOfLines={1}>
        {info.name}
      </Text>
    </View>
  );
}

/** Where a figure isn't: a dash and why -- never a 0. */
function NotMeasured({ reason, testID }: { reason: string; testID?: string }) {
  return (
    <View testID={testID} style={styles.notMeasured}>
      <Text style={styles.dash}>—</Text>
      <View style={styles.notMeasuredLine}>
        <Feather name="clock" size={12} color={colors.textMuted} />
        <Text style={styles.notMeasuredText} numberOfLines={3}>
          {reason}
        </Text>
      </View>
    </View>
  );
}

/** Whether a chart has anything to draw. */
function drawable(chart: (number | null)[]): boolean {
  return chart.some((v) => v !== null && v > 0);
}

// --- Activity ---------------------------------------------------------------------------------

/** Steps: the one hero -- the figure, a ring against the days before, and the period's columns. */
function StepsHero({
  period,
  figures,
  accent,
}: {
  period: HealthPeriod;
  figures: PeriodFigures;
  accent: string;
}) {
  const percent = figures.ratio !== null ? Math.round(figures.ratio * 100) : null;
  return (
    <Widget accent={accent} hero testID="iphone-health-steps">
      <View style={styles.heroBody}>
        <View style={styles.heroTop}>
          <View style={styles.flex}>
            <WidgetHead metric="steps" accent={accent} />
            {figures.value === null ? (
              <NotMeasured reason={figures.missing ?? 'Not measured yet'} />
            ) : (
              <>
                <Text
                  testID="iphone-health-steps-value"
                  style={styles.heroValue}
                  accessibilityLabel={`${formatValue('steps', figures.value)} steps${period === 'day' ? ' today' : ' a day'}`}
                >
                  {formatValue('steps', figures.value)}
                </Text>
                <Text style={styles.unit}>
                  {period === 'day' ? 'steps today' : 'steps a day'}
                  {figures.total !== undefined
                    ? ` · ${figures.total.toLocaleString('en-US')} in all`
                    : ''}
                </Text>
              </>
            )}
          </View>
          {figures.value !== null && figures.ratio !== null && percent !== null ? (
            <Ring
              testID="iphone-health-steps-ring"
              size={84}
              stroke={8}
              progress={Math.min(1, figures.ratio)}
              color={accent}
            >
              <Text style={styles.ringValue}>{percent}%</Text>
            </Ring>
          ) : null}
        </View>
        {figures.value !== null ? (
          <>
            {percent !== null ? (
              <Text style={styles.ringCaption}>
                {percent}% {figures.ratioLabel}
              </Text>
            ) : null}
            {drawable(figures.chart) ? (
              <>
                <Columns
                  testID="iphone-health-steps-chart"
                  values={figures.chart}
                  highlight={figures.chart.length - 1}
                  band={figures.band}
                  height={64}
                  color={accent}
                  gap={period === 'month' ? 2 : period === 'day' ? 3 : 8}
                />
                <Axis labels={figures.axis} />
              </>
            ) : null}
            {figures.change ? (
              <ChangeLine change={figures.change} testID="iphone-health-steps-change" />
            ) : null}
          </>
        ) : null}
      </View>
    </Widget>
  );
}

/** Distance and flights: half a row each -- the figure, mini columns and the comparison. */
function ActivityTile({
  metric,
  period,
  figures,
  accent,
}: {
  metric: 'distance' | 'flights';
  period: HealthPeriod;
  figures: PeriodFigures;
  accent: string;
}) {
  const info = METRIC_INFO[metric];
  return (
    <View style={styles.half}>
      <Widget accent={accent} testID={`iphone-health-${metric}`}>
        <View style={styles.tileBody}>
          <WidgetHead metric={metric} accent={accent} />
          {figures.value === null ? (
            <NotMeasured reason={figures.missing ?? 'Not measured yet'} />
          ) : (
            <>
              <Text testID={`iphone-health-${metric}-value`} style={styles.tileValue}>
                {formatValue(metric, figures.value)}
                <Text style={styles.tileUnit}> {info.unit}</Text>
              </Text>
              {drawable(figures.chart) ? (
                <Columns
                  values={figures.chart}
                  highlight={figures.chart.length - 1}
                  band={figures.band}
                  height={30}
                  color={accent}
                  gap={period === 'week' ? 4 : 1}
                />
              ) : null}
              {figures.change ? <ChangeLine change={figures.change} /> : null}
            </>
          )}
        </View>
      </Widget>
    </View>
  );
}

// --- Mobility ---------------------------------------------------------------------------------

/** Walking speed, asymmetry, double support: the figure, the period's columns and the comparison. */
function MobilityTile({
  metric,
  figures,
  accent,
}: {
  metric: 'walkingSpeed' | 'asymmetry' | 'doubleSupport';
  figures: PeriodFigures;
  accent: string;
}) {
  const info = METRIC_INFO[metric];
  return (
    <View style={styles.half}>
      <Widget accent={accent} testID={`iphone-health-${metric}`}>
        <View style={styles.tileBody}>
          <WidgetHead metric={metric} accent={accent} />
          <Text style={styles.what} numberOfLines={1}>
            {info.what}
          </Text>
          {figures.value === null ? (
            <NotMeasured
              reason={figures.missing ?? 'Not measured yet'}
              testID={`iphone-health-${metric}-missing`}
            />
          ) : (
            <>
              <Text testID={`iphone-health-${metric}-value`} style={styles.tileValue}>
                {formatValue(metric, figures.value)}
                <Text style={styles.tileUnit}>{info.unit === '%' ? '%' : ` ${info.unit}`}</Text>
              </Text>
              {drawable(figures.chart) ? (
                <Columns
                  values={figures.chart}
                  highlight={figures.chart.length - 1}
                  band={figures.band}
                  height={30}
                  color={accent}
                  gap={figures.chart.length > 7 ? 1 : 4}
                />
              ) : null}
              {figures.change ? <ChangeLine change={figures.change} /> : null}
            </>
          )}
        </View>
      </Widget>
    </View>
  );
}

/**
 * Walking steadiness: Apple's own figure and when it was worked out (about weekly). Apple's three
 * levels aren't shown: the library offers no way to ask Apple for them, and Progresso never guesses
 * Apple's cut-offs.
 */
function SteadinessTile({
  read,
  now,
  accent,
}: {
  read: IPhoneHealthRead;
  now: Date;
  accent: string;
}) {
  const info = METRIC_INFO.steadiness;
  const steadiness = read.steadiness;
  return (
    <View style={styles.half}>
      <Widget accent={accent} testID="iphone-health-steadiness">
        <View style={styles.tileBody}>
          <WidgetHead metric="steadiness" accent={accent} />
          <Text style={styles.what} numberOfLines={1}>
            {info.what}
          </Text>
          {steadiness === null ? (
            <NotMeasured
              reason="Needs a few weeks of walking with your iPhone in a pocket"
              testID="iphone-health-steadiness-missing"
            />
          ) : (
            <>
              <Text testID="iphone-health-steadiness-value" style={styles.tileValue}>
                {Math.round(steadiness.pct)}
                <Text style={styles.tileUnit}>%</Text>
              </Text>
              <View style={styles.change}>
                <Feather name="calendar" size={12} color={colors.textSecondary} />
                <Text style={styles.changeText} numberOfLines={1}>
                  {steadinessWhen(steadiness.at, now)}
                </Text>
              </View>
            </>
          )}
        </View>
      </Widget>
    </View>
  );
}

// --- The page ---------------------------------------------------------------------------------

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {note ? <Text style={styles.sectionNote}>{note}</Text> : null}
    </View>
  );
}

/**
 * One card in place of a page of empty widgets: not connected yet (Connect asks Apple Health), not
 * here at all, or connected with nothing come back -- Apple never says whether reading was
 * allowed, so that last one says where to check.
 */
function OneCard({ accent, health }: { accent: string; health: IPhoneHealthState }) {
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
    <Widget accent={accent} hero testID="iphone-health-nothing">
      <View style={styles.nothing}>
        <View style={[styles.nothingIcon, { backgroundColor: withAlpha(accent, 0.14) }]}>
          <Feather name="smartphone" size={22} color={accent} />
        </View>
        <Text style={styles.nothingTitle}>{title}</Text>
        <Text style={styles.nothingBody}>{body}</Text>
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
      </View>
    </Widget>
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
        <View testID="iphone-health-error" style={styles.error}>
          <Text style={styles.errorText}>{health.error}</Text>
          <SecondaryButton label="Try Again" size="md" onPress={health.retry} />
        </View>
      ) : null}

      {health.access === null || (health.loading && read === null && health.access === 'asked') ? (
        <View testID="iphone-health-loading" style={styles.loading}>
          <Text style={styles.periodCaption}>Reading Apple Health…</Text>
        </View>
      ) : !showPage ? (
        health.error && health.access === 'asked' ? null : (
          <OneCard accent={accent} health={health} />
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
            />
            <Text testID="iphone-health-period-caption" style={styles.periodCaption}>
              {PERIOD_CAPTION[period]}
            </Text>
          </View>

          <SectionTitle title="Activity" />
          <StepsHero
            period={period}
            figures={figuresFor('steps', period, read, now)}
            accent={accent}
          />
          <View style={styles.row}>
            <ActivityTile
              metric="distance"
              period={period}
              figures={figuresFor('distance', period, read, now)}
              accent={accent}
            />
            <ActivityTile
              metric="flights"
              period={period}
              figures={figuresFor('flights', period, read, now)}
              accent={accent}
            />
          </View>

          <SectionTitle title="Mobility" note="From how you walk with your iPhone in a pocket" />
          <View style={styles.row}>
            <MobilityTile
              metric="walkingSpeed"
              figures={figuresFor('walkingSpeed', period, read, now)}
              accent={accent}
            />
            <SteadinessTile read={read} now={now} accent={accent} />
          </View>
          <View style={styles.row}>
            <MobilityTile
              metric="asymmetry"
              figures={figuresFor('asymmetry', period, read, now)}
              accent={accent}
            />
            <MobilityTile
              metric="doubleSupport"
              figures={figuresFor('doubleSupport', period, read, now)}
              accent={accent}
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
          <Feather name="plus-circle" size={16} color={accent} />
          <Text style={styles.addText}>Add a watch</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: spacing.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  error: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  errorText: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  loading: {
    paddingVertical: spacing.xl,
  },
  footnote: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  periods: {
    gap: spacing.xs,
  },
  periodCaption: {
    ...typeScale.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  section: {
    gap: 2,
    paddingTop: spacing.sm,
  },
  widget: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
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
  pressed: {
    opacity: 0.75,
  },
  sectionTitle: {
    ...typeScale.sectionHeading,
    color: colors.textSecondary,
  },
  sectionNote: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    gap: widgetGap,
  },
  half: {
    flex: 1,
    minWidth: 0,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headIcon: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headName: {
    ...typeScale.label,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  what: {
    ...typeScale.caption,
    color: colors.textMuted,
    marginTop: -spacing.xs,
  },
  heroBody: {
    gap: spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroValue: {
    fontFamily: fonts.monoBold,
    fontSize: 44,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  unit: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  ringValue: {
    ...typeScale.statSmall,
    color: colors.textPrimary,
  },
  ringCaption: {
    ...typeScale.caption,
    color: colors.textMuted,
    marginTop: -spacing.sm,
  },
  tileBody: {
    gap: spacing.sm,
  },
  tileValue: {
    ...typeScale.statLarge,
    fontSize: 28,
    color: colors.textPrimary,
  },
  tileUnit: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  change: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeText: {
    ...typeScale.caption,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  axis: {
    flexDirection: 'row',
    marginTop: -spacing.xs,
  },
  axisLabel: {
    ...typeScale.caption,
    color: colors.textMuted,
    flex: 1,
  },
  axisMiddle: {
    textAlign: 'center',
  },
  axisEnd: {
    textAlign: 'right',
  },
  notMeasured: {
    gap: spacing.xs,
  },
  dash: {
    ...typeScale.statLarge,
    fontSize: 28,
    color: colors.textMuted,
  },
  notMeasuredLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
  },
  notMeasuredText: {
    ...typeScale.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  nothing: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  nothingIcon: {
    width: 48,
    height: 48,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  nothingTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  nothingBody: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
});
