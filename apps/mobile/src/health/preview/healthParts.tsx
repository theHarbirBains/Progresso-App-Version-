import { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { TextButton } from '../../design/Button';
import { Glyph } from '../../design/Glyph';
import { Text } from '../../design/Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../../design/theme';
import { STANDING_WORDS } from '../data/baselines';
import type { MetricReading } from '../data/healthSummary';
import type { HealthInsight } from '../data/insights';
import type { ConnectionState } from './healthCatalog';

// Health's small shared pieces (Meet Day): a part of a page on a hairline, a trend, a source, a
// connection state, a metric's row, an insight. Rows on hairlines and figures in mono -- never
// tiles, cards or icons in tinted wells.

type FeatherName = ComponentProps<typeof Feather>['name'];

/**
 * A metric against its usual or the days before ("Within usual", "+4 ms"), with an arrow of the way
 * it went -- never coloured as good or bad.
 */
export function TrendChip({ reading }: { reading: MetricReading; accent?: string }) {
  if (!reading.change) return null;
  const icon: FeatherName =
    reading.direction === 'up'
      ? 'arrow-up-right'
      : reading.direction === 'down'
        ? 'arrow-down-right'
        : 'minus';
  return (
    <View style={styles.trend}>
      <Glyph icon={icon} size={12} color={colors.textSecondary} />
      <Text style={styles.trendText}>{reading.change}</Text>
    </View>
  );
}

/** Where a figure came from ("Apple Watch"), as a quiet line. */
export function SourceTag({ label }: { label: string | null }) {
  if (!label) return null;
  return <Text style={styles.sourceText}>{label}</Text>;
}

const STATE_LOOK: Record<
  ConnectionState,
  { label: string; icon: FeatherName; tone: 'accent' | 'muted' | 'warn' }
> = {
  connected: { label: 'Connected', icon: 'check-circle', tone: 'accent' },
  syncing: { label: 'Syncing…', icon: 'refresh-cw', tone: 'accent' },
  permission: { label: 'Permission needed', icon: 'lock', tone: 'warn' },
  issue: { label: 'Connection issue', icon: 'alert-triangle', tone: 'warn' },
  notConnected: { label: 'Not connected', icon: 'circle', tone: 'muted' },
};

/** A connection's state as a short line: its glyph and its word, the accent only while it's working. */
export function StatusPill({ state, accent }: { state: ConnectionState; accent: string }) {
  const look = STATE_LOOK[state];
  const color =
    look.tone === 'accent' ? accent : look.tone === 'warn' ? colors.textPrimary : colors.textMuted;
  return (
    <View testID={`status-${state}`} style={styles.status}>
      <Glyph icon={look.icon} size={13} color={color} />
      <Text style={[styles.statusText, { color }]}>{look.label}</Text>
    </View>
  );
}

/** A part's heading: its title plain (title3, never capitals), and a quiet link on the right. */
export function BlockTitle({
  title,
  action,
  onAction,
  actionTestID,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  actionTestID?: string;
  accent?: string;
}) {
  return (
    <View style={styles.blockTitle}>
      <Text style={styles.blockTitleText} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <TextButton
          testID={actionTestID}
          label={action}
          onPress={onAction}
          accessibilityLabel={`${action}, ${title}`}
        />
      ) : null}
    </View>
  );
}

/**
 * A part of a Health page (Meet Day): a section on a hairline with its heading plain, as
 * Progress's parts are -- never a card. The first on a page has no line above it (`first`).
 */
export function HealthPart({
  title,
  action,
  onAction,
  actionTestID,
  first,
  children,
  testID,
}: {
  title?: string;
  action?: string;
  onAction?: () => void;
  actionTestID?: string;
  first?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.part, !first && styles.partRule]}>
      {title ? (
        <BlockTitle title={title} action={action} onAction={onAction} actionTestID={actionTestID} />
      ) : null}
      {children}
    </View>
  );
}

/** One quiet line under a part or a figure: never a paragraph. */
export function HealthNote({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Text testID={testID} style={styles.note}>
      {children}
    </Text>
  );
}

/** A raised, tappable block inside a card or page -- never a card inside a card. */
export function Tile({
  children,
  onPress,
  testID,
  style,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed, style]}
    >
      {children}
    </Pressable>
  );
}

/** What a screen reader hears for a metric: its name, figure, day and how it compares. */
export function readingLabel(reading: MetricReading): string {
  if (reading.value === null) return `${reading.name}, not measured yet`;
  const unit = reading.unit ? ` ${reading.unit}` : '';
  const day = reading.asOf ? `, ${reading.asOf}` : '';
  const change =
    reading.standing !== null
      ? `, ${STANDING_WORDS[reading.standing]}`
      : !reading.change
        ? ''
        : reading.compared === 'previous'
          ? `, ${reading.change} since the reading before`
          : `, ${reading.change} against the 7 days before`;
  return `${reading.name}, ${reading.value}${unit}${day}${change}`;
}

/**
 * One insight: what the person's own data shows, and what it's drawn from -- never good or bad. Its
 * topic's glyph a plain mark beside it, never in a well.
 */
export function InsightRow({
  insight,
  divider,
  testID,
}: {
  insight: HealthInsight;
  accent?: string;
  divider?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${insight.title} ${insight.basis}.`}
      style={[styles.insight, divider && styles.rowDivider]}
    >
      <View style={styles.insightGlyph}>
        <Glyph icon={insight.icon} size={18} />
      </View>
      <View style={styles.rowWords}>
        <Text style={styles.insightTitle}>{insight.title}</Text>
        <Text style={styles.insightBasis}>{insight.basis}</Text>
      </View>
    </View>
  );
}

/** A metric in a small tile: its name, value and unit, the day it's from if earlier, its change. */
export function MetricTile({
  reading,
  accent,
  onPress,
  testID,
}: {
  reading: MetricReading;
  accent: string;
  onPress?: () => void;
  testID?: string;
}) {
  const measured = reading.value !== null;
  return (
    <Tile
      testID={testID}
      onPress={measured ? onPress : undefined}
      style={styles.metricTile}
      accessibilityLabel={readingLabel(reading)}
    >
      <View style={styles.metricTileTop}>
        <Feather name={reading.icon} size={14} color={measured ? accent : colors.textMuted} />
        <Text style={styles.metricTileName} numberOfLines={1}>
          {reading.short}
        </Text>
      </View>
      {measured ? (
        <>
          <Text style={styles.metricTileValue} numberOfLines={1}>
            {reading.value}
            {reading.unit ? <Text style={styles.unit}> {reading.unit}</Text> : null}
          </Text>
          <TrendChip reading={reading} />
          {reading.asOf ? <Text style={styles.asOf}>{reading.asOf}</Text> : null}
        </>
      ) : (
        <Text style={styles.unavailable}>Not measured yet</Text>
      )}
    </Tile>
  );
}

/**
 * A metric as a row on a hairline (Meet Day): its name over where it's from, its figure in mono
 * over how it compares, and a chevron where it opens. Lights while pressed.
 */
export function MetricRow({
  reading,
  onPress,
  divider,
  testID,
}: {
  reading: MetricReading;
  accent?: string;
  onPress?: () => void;
  divider?: boolean;
  testID?: string;
}) {
  const measured = reading.value !== null;
  const opens = measured && !!onPress;
  return (
    <Pressable
      testID={testID}
      onPress={opens ? onPress : undefined}
      disabled={!opens}
      accessibilityRole="button"
      accessibilityLabel={readingLabel(reading)}
      style={({ pressed }) => [
        styles.row,
        divider && styles.rowDivider,
        pressed && opens && styles.rowPressed,
      ]}
    >
      <View style={styles.rowWords}>
        <Text style={styles.rowName} numberOfLines={1}>
          {reading.name}
        </Text>
        {measured ? (
          <SourceTag
            label={reading.asOf ? `${reading.source} · ${reading.asOf}` : reading.source}
          />
        ) : (
          <Text style={styles.unavailable}>Not measured yet</Text>
        )}
      </View>
      {measured ? (
        <View style={styles.rowFigures}>
          <Text style={styles.rowValue}>
            {reading.value}
            {reading.unit ? <Text style={styles.unit}> {reading.unit}</Text> : null}
          </Text>
          <TrendChip reading={reading} />
        </View>
      ) : null}
      {opens ? <Glyph icon="chevron-right" size={16} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  trendText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  sourceText: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusText: {
    ...typeScale.footnote,
    fontFamily: fonts.semibold,
  },
  blockTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  blockTitleText: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  // A part: a section on a hairline (Meet Day), more room above its heading than under it.
  part: {
    gap: spacing.sm,
  },
  partRule: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  tile: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
  },
  tilePressed: {
    opacity: 0.75,
  },
  metricTile: {
    flex: 1,
    gap: 4,
    minHeight: 92,
  },
  metricTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricTileName: {
    ...typeScale.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  metricTileValue: {
    fontFamily: fonts.monoBold,
    fontSize: 20,
    color: colors.textPrimary,
  },
  unit: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  asOf: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  unavailable: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + 12,
    paddingVertical: spacing.sm,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  insight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  // The glyph sits on the sentence's first line.
  insightGlyph: {
    paddingTop: 2,
  },
  insightTitle: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  insightBasis: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowFigures: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
});
