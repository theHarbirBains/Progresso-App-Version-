import { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../design/Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../../design/theme';
import { withAlpha } from '../../theme/accentColor';
import { STANDING_WORDS } from '../data/baselines';
import type { MetricReading } from '../data/healthSummary';
import type { HealthInsight } from '../data/insights';
import type { ConnectionState } from './healthCatalog';

// Health's small shared pieces: a trend, a source, a connection state, a metric's tile and row,
// an insight, and a block's heading.

type FeatherName = ComponentProps<typeof Feather>['name'];

/**
 * A metric against its usual or the days before, its arrow coloured only where better has a
 * direction.
 */
export function TrendChip({ reading, accent }: { reading: MetricReading; accent: string }) {
  if (!reading.change) return null;
  const icon: FeatherName =
    reading.direction === 'up'
      ? 'arrow-up-right'
      : reading.direction === 'down'
        ? 'arrow-down-right'
        : 'minus';
  const good =
    (reading.better === 'higher' && reading.direction === 'up') ||
    (reading.better === 'lower' && reading.direction === 'down');
  const color = good ? accent : colors.textSecondary;
  return (
    <View style={styles.trend}>
      <Feather name={icon} size={12} color={color} />
      <Text style={[styles.trendText, { color }]}>{reading.change}</Text>
    </View>
  );
}

/** Where a figure came from: a dot and the source's name ("Apple Watch"). */
export function SourceTag({ label }: { label: string | null }) {
  if (!label) return null;
  return (
    <View style={styles.source}>
      <View style={styles.sourceDot} />
      <Text style={styles.sourceText}>{label}</Text>
    </View>
  );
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

/** A connection's state, as a small pill. */
export function StatusPill({ state, accent }: { state: ConnectionState; accent: string }) {
  const look = STATE_LOOK[state];
  const color =
    look.tone === 'accent' ? accent : look.tone === 'warn' ? colors.textPrimary : colors.textMuted;
  const fill =
    look.tone === 'accent'
      ? withAlpha(accent, 0.14)
      : look.tone === 'warn'
        ? withAlpha(colors.textPrimary, 0.08)
        : colors.surfaceLift;
  return (
    <View testID={`status-${state}`} style={[styles.pill, { backgroundColor: fill }]}>
      <Feather name={look.icon} size={12} color={color} />
      <Text style={[styles.pillText, { color }]}>{look.label}</Text>
    </View>
  );
}

/** A block's heading inside a page: a title, and a link on the right. */
export function BlockTitle({
  title,
  action,
  onAction,
  accent,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  accent: string;
}) {
  return (
    <View style={styles.blockTitle}>
      <Text style={styles.blockTitleText} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.blockAction, { color: accent }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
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
  style?: object;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed, style]}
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

/** One insight: what the person's own data shows, and what it's drawn from -- never good or bad. */
export function InsightRow({
  insight,
  accent,
  divider,
  testID,
}: {
  insight: HealthInsight;
  accent: string;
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
      <View style={[styles.rowIcon, { backgroundColor: withAlpha(accent, 0.12) }]}>
        <Feather name={insight.icon} size={16} color={accent} />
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
            {reading.unit ? <Text style={styles.metricTileUnit}> {reading.unit}</Text> : null}
          </Text>
          <TrendChip reading={reading} accent={accent} />
          {reading.asOf ? <Text style={styles.asOf}>{reading.asOf}</Text> : null}
        </>
      ) : (
        <Text style={styles.unavailable}>Not measured yet</Text>
      )}
    </Tile>
  );
}

/** A metric as a row: its icon, name and source, its value and change, and a chevron. */
export function MetricRow({
  reading,
  accent,
  onPress,
  divider,
  testID,
}: {
  reading: MetricReading;
  accent: string;
  onPress?: () => void;
  divider?: boolean;
  testID?: string;
}) {
  const measured = reading.value !== null;
  return (
    <Pressable
      testID={testID}
      onPress={measured ? onPress : undefined}
      disabled={!measured}
      accessibilityRole="button"
      accessibilityLabel={readingLabel(reading)}
      style={({ pressed }) => [styles.row, divider && styles.rowDivider, pressed && styles.pressed]}
    >
      <View
        style={[styles.rowIcon, { backgroundColor: withAlpha(accent, measured ? 0.12 : 0.05) }]}
      >
        <Feather name={reading.icon} size={16} color={measured ? accent : colors.textMuted} />
      </View>
      <View style={styles.rowWords}>
        <Text style={styles.rowName}>{reading.name}</Text>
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
            {reading.unit ? <Text style={styles.metricTileUnit}> {reading.unit}</Text> : null}
          </Text>
          <TrendChip reading={reading} accent={accent} />
        </View>
      ) : null}
      {measured ? <Feather name="chevron-right" size={16} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export const healthStyles = StyleSheet.create({
  bigValue: {
    fontFamily: fonts.monoBold,
    fontSize: 34,
    color: colors.textPrimary,
  },
  bigUnit: {
    ...typeScale.body,
    color: colors.textSecondary,
  },
  caption: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  secondary: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  label: {
    ...typeScale.label,
    color: colors.textSecondaryBright,
  },
  gap: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});

const styles = StyleSheet.create({
  trend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  trendText: {
    ...typeScale.caption,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sourceDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.textMuted,
  },
  sourceText: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  pillText: {
    ...typeScale.caption,
  },
  blockTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  blockTitleText: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  blockAction: {
    ...typeScale.label,
  },
  tile: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
  },
  pressed: {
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
  metricTileUnit: {
    ...typeScale.caption,
    fontFamily: fonts.body,
    color: colors.textMuted,
  },
  asOf: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  unavailable: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + 12,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  insight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  insightTitle: {
    ...typeScale.callout,
    color: colors.textPrimary,
  },
  insightBasis: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowName: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  rowFigures: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowValue: {
    fontFamily: fonts.monoBold,
    fontSize: 16,
    color: colors.textPrimary,
  },
});
