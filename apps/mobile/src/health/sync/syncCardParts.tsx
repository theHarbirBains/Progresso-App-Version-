import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SecondaryButton, TextButton } from '../../design/Button';
import { Text } from '../../design/Text';
import { colors, fonts, spacing, typeScale } from '../../design/theme';
import type { ConnectionState } from '../preview/healthCatalog';
import { StatusPill } from '../preview/healthParts';
import { formatHealthValue } from './appleHealthMetrics';
import type { LatestHealthValue } from './appleHealthSyncStore';
import { localDayKey } from './sleepNights';

// What a connection's part of Health's Devices page is made of -- Apple Health's and the Oura
// Ring's alike (Meet Day: a section on a hairline, never a card): its head (what it is, its state
// and any problem), what came in, its recent syncs (SyncHistory) and Sync Now / Disconnect.

/** "Today" or "Yesterday" for a day (a day key, the phone's own day); null for one before. */
export function nearDayName(day: string, now = new Date()): 'Today' | 'Yesterday' | null {
  if (day === localDayKey(now)) return 'Today';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return day === localDayKey(yesterday) ? 'Yesterday' : null;
}

/** "Today", "Yesterday", else "Tue, Dec 1": the day a reading is from. */
function readingDayName(day: string, now = new Date()): string {
  const near = nearDayName(day, now);
  if (near) return near;
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** "just now", "12 min ago", "3 h ago", else "Dec 1": how long ago a connection last synced. */
export function syncedAgo(at: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(at).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * A connection's part of the page: its glyph, name and line, its state, a problem where there is
 * one, then what's in it -- a section on a hairline (none above the page's first, `first`).
 */
export function SyncCard({
  testID,
  icon,
  title,
  subtitle,
  state,
  accent,
  error,
  errorTestID,
  first,
  children,
}: {
  testID: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  state: ConnectionState;
  accent: string;
  error: string | null | undefined;
  errorTestID: string;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <View testID={testID} style={[syncCardStyles.block, !first && syncCardStyles.rule]}>
      <View style={syncCardStyles.head}>
        {icon}
        <View style={syncCardStyles.flex}>
          <Text style={syncCardStyles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={syncCardStyles.subtitle}>{subtitle}</Text>
        </View>
      </View>
      <StatusPill state={state} accent={accent} />
      {error ? (
        <Text testID={errorTestID} style={syncCardStyles.error}>
          {error}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** What came in: each metric's latest reading, the day it's from beside it. */
export function LatestReadings({
  testID,
  rowTestIDPrefix,
  rows,
  nameOf,
  empty,
}: {
  testID: string;
  /** Each row's testID, before its metric. */
  rowTestIDPrefix: string;
  rows: readonly LatestHealthValue[];
  nameOf: (metric: string) => string;
  /** What's said with nothing in. */
  empty: string;
}) {
  return (
    <View testID={testID}>
      <Text style={syncCardStyles.subheading} accessibilityRole="header">
        What came in
      </Text>
      {rows.length === 0 ? (
        <Text style={syncCardStyles.note}>{empty}</Text>
      ) : (
        rows.map((row, i) => (
          <View
            key={row.metric}
            testID={`${rowTestIDPrefix}-${row.metric}`}
            style={[syncCardStyles.row, i > 0 && syncCardStyles.divider]}
          >
            <Text style={syncCardStyles.rowName}>{nameOf(row.metric)}</Text>
            <Text style={syncCardStyles.rowValue}>{formatHealthValue(row.metric, row.value)}</Text>
            <Text style={syncCardStyles.rowDay}>{readingDayName(row.day)}</Text>
          </View>
        ))
      )}
    </View>
  );
}

/** Sync Now and Disconnect, at a connected card's foot. */
export function SyncActions({
  syncTestID,
  disconnectTestID,
  syncing,
  syncDisabled,
  disconnectDisabled,
  onSync,
  onDisconnect,
}: {
  syncTestID: string;
  disconnectTestID: string;
  syncing: boolean;
  syncDisabled?: boolean;
  disconnectDisabled: boolean;
  onSync: () => void;
  onDisconnect: () => void;
}) {
  return (
    <View style={syncCardStyles.actions}>
      <SecondaryButton
        testID={syncTestID}
        label="Sync Now"
        icon="refresh-cw"
        size="md"
        loading={syncing}
        disabled={syncDisabled}
        onPress={onSync}
      />
      <TextButton
        testID={disconnectTestID}
        label="Disconnect"
        destructive
        disabled={disconnectDisabled}
        onPress={onDisconnect}
      />
    </View>
  );
}

export const syncCardStyles = StyleSheet.create({
  block: {
    gap: spacing.md,
  },
  // A part on a hairline (Meet Day), more room above it than inside.
  rule: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  note: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  error: {
    ...typeScale.subhead,
    color: colors.destructive,
  },
  facts: {
    gap: 2,
  },
  fact: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  // A heading inside a part, as the Exercise Guide's: headline, quieter than the part's own.
  subheading: {
    ...typeScale.headline,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowName: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flex: 1,
  },
  rowValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  rowDay: {
    ...typeScale.footnote,
    color: colors.textMuted,
    width: 88,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
});
