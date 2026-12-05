import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SegmentedControl } from '../../design/SegmentedControl';
import { HeroFigure } from '../../design/StatStrip';
import { Text } from '../../design/Text';
import { colors, typeScale } from '../../design/theme';
import { USUAL_MIN_DAYS } from '../data/baselines';
import { saveHealthPreference } from '../data/healthQueries';
import {
  averageBefore,
  averageOf,
  type HealthSummary,
  latestIndex,
  metricInfo,
  readingFor,
  seriesOf,
  shortDay,
  sourceChoice,
  sourceName,
} from '../data/healthSummary';
import { type MetricKey, METRICS } from '../preview/healthCatalog';
import { Columns } from '../preview/healthCharts';
import { HealthNote, HealthPart, HealthPrompt, SourceTag, TrendChip } from '../preview/healthParts';
import { type PageProps, pageStyles } from './pageParts';

// A metric's own page (Health's deeper pages): the latest against its usual, its 7, 30 or 90
// days, which device it's shown from, and what it is.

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
    <HealthPart title="Shown from" testID="health-metric-source">
      <SegmentedControl
        testID="health-metric-source-choice"
        options={choice.sources.map((source) => ({ value: source, label: sourceName(source) }))}
        value={saving ?? choice.shown}
        onChange={(source) => void choose(source)}
        disabled={saving !== null}
        accentColor={accent}
        stretch
      />
      <HealthNote>
        {METRICS[metric].oura
          ? 'Your watch and your ring measure this differently, so one is shown at a time, never mixed.'
          : 'More than one of your devices measured this. Health shows the one you choose, everywhere.'}
      </HealthNote>
      {error ? (
        <Text testID="health-metric-source-error" style={pageStyles.error}>
          {error}
        </Text>
      ) : null}
    </HealthPart>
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
    return <HealthPrompt testID="health-metric-none" title="Nothing kept yet" />;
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
      {/* The one big figure: the latest, with its usual (or how it compares) under it. */}
      <View testID="health-metric-hero" style={pageStyles.hero}>
        <HeroFigure
          testID="health-metric-value"
          value={reading.value ?? '—'}
          tail={reading.value && info.unit ? ` ${info.unit}` : undefined}
          label={
            <View style={styles.heroLines}>
              {lines.map((line) => (
                <Text key={line} testID="health-metric-usual" style={styles.heroLine}>
                  {line}
                </Text>
              ))}
              <TrendChip reading={reading} />
            </View>
          }
        />
      </View>

      <HealthPart testID="health-metric-chart">
        <SegmentedControl
          testID="health-metric-period"
          options={[...PERIODS]}
          value={period}
          onChange={setPeriod}
          accentColor={accent}
          stretch
          sliding
        />
        {values.some((v) => v !== null) ? (
          <Columns
            values={values}
            highlight={values.length - 1}
            height={120}
            color={accent}
            band={band}
            bandReplay={period}
            gap={days === 30 ? 2 : 6}
            testID="health-metric-columns"
          />
        ) : (
          <HealthNote>Nothing in these days.</HealthNote>
        )}
        <View style={styles.spread}>
          <Text style={pageStyles.footnote}>
            {days === 90 ? '12 weeks ago' : `${days} days ago`}
          </Text>
          <Text style={pageStyles.footnote}>
            {days === 90 ? 'Weekly averages' : band ? 'Each day · shaded: your usual' : 'Each day'}
          </Text>
          <Text style={pageStyles.footnote}>Today</Text>
        </View>
      </HealthPart>

      <ShownFrom metric={key} summary={summary} accent={accent} reload={reload} />

      <HealthPart title="About">
        <Text style={pageStyles.lineBright}>{info.about}</Text>
        <View>
          <View style={pageStyles.listRow}>
            <Text style={[pageStyles.listLabel, pageStyles.flex]}>Source</Text>
            <SourceTag label={reading.source} />
          </View>
          <View style={[pageStyles.listRow, pageStyles.divider]}>
            <Text style={[pageStyles.listLabel, pageStyles.flex]}>Last measured</Text>
            <Text style={pageStyles.listFigure}>
              {at < 0 ? '—' : at === last ? 'Today' : shortDay(summary.days[at]!, today)}
            </Text>
          </View>
        </View>
        <HealthNote>For general fitness, not medical advice.</HealthNote>
      </HealthPart>
    </>
  );
}

const styles = StyleSheet.create({
  heroLines: {
    gap: 2,
  },
  heroLine: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
