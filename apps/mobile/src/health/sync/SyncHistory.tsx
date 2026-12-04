import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TextButton } from '../../design/Button';
import { Text } from '../../design/Text';
import { colors, fonts, spacing, typeScale } from '../../design/theme';
import { supabase } from '../../lib/supabase';
import { localDayKey } from './sleepNights';

// The last few syncs of a connection (Phase 7), on Devices under its card: when each ran, what
// started it and what it saved -- so a sync that's failing is seen, never silent. Read from
// health_sync_runs (their own rows, kept 90 days) each time the card shows and again after a sync.

/** How many syncs are listed. */
export const SYNCS_SHOWN = 4;

export interface SyncRun {
  trigger: string;
  startedAt: string;
  status: 'succeeded' | 'failed';
  saved: number;
  error: string | null;
}

const TRIGGERS: Record<string, string> = {
  connect: 'Connected',
  app_open: 'App opened',
  background: 'In the background',
  webhook: 'Oura update',
  manual: 'Sync Now',
  backfill: 'History',
  nightly: 'Nightly',
};

export function triggerName(trigger: string): string {
  return TRIGGERS[trigger] ?? 'Sync';
}

/** "Today 9:41 AM", "Yesterday 7:02 AM", "Dec 1 6:15 PM". */
export function whenRan(at: string, now = new Date()): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = localDayKey(date);
  if (day === localDayKey(now)) return `Today ${time}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day === localDayKey(yesterday)) return `Yesterday ${time}`;
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${time}`;
}

export async function fetchSyncRuns(provider: string): Promise<SyncRun[]> {
  const { data, error } = await supabase
    .from('health_sync_runs')
    .select('trigger, started_at, status, rows_upserted, error')
    .eq('provider', provider)
    .order('started_at', { ascending: false })
    .limit(SYNCS_SHOWN);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    trigger: String(row.trigger),
    startedAt: String(row.started_at),
    status: row.status === 'failed' ? 'failed' : 'succeeded',
    saved: Number(row.rows_upserted ?? 0),
    error: typeof row.error === 'string' ? row.error : null,
  }));
}

export function SyncHistory({
  provider,
  refreshKey,
}: {
  provider: 'apple_health' | 'oura';
  /** Changes whenever a sync lands, so the list is read again. */
  refreshKey: string | null;
}) {
  const [runs, setRuns] = useState<SyncRun[] | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const read = useCallback(async () => {
    const attempt = ++latest.current;
    setFailed(false);
    try {
      const found = await fetchSyncRuns(provider);
      if (attempt === latest.current) setRuns(found);
    } catch {
      if (attempt === latest.current) setFailed(true);
    }
  }, [provider]);

  useEffect(() => {
    void read();
  }, [read, refreshKey]);

  let body;
  if (failed) {
    body = (
      <View style={styles.failed}>
        <Text style={styles.note}>The sync history couldn’t be read.</Text>
        <TextButton testID={`sync-history-${provider}-retry`} label="Try Again" onPress={read} />
      </View>
    );
  } else if (runs === null) {
    body = <Text style={styles.note}>Checking…</Text>;
  } else if (runs.length === 0) {
    body = <Text style={styles.note}>No syncs yet.</Text>;
  } else {
    body = runs.map((run, i) => {
      const what =
        run.status === 'failed'
          ? (run.error ?? 'Didn’t sync')
          : `${run.saved.toLocaleString('en-US')} saved`;
      return (
        <View
          key={`${run.startedAt}-${i}`}
          testID={`sync-history-${provider}-${i}`}
          style={[styles.row, i > 0 && styles.divider]}
          accessible
          accessibilityLabel={`${whenRan(run.startedAt)}, ${triggerName(run.trigger)}, ${what}`}
        >
          <View style={styles.flex}>
            <Text style={styles.when}>{whenRan(run.startedAt)}</Text>
            <Text style={styles.note}>{triggerName(run.trigger)}</Text>
          </View>
          <Text style={[styles.what, run.status === 'failed' && styles.failure]} numberOfLines={2}>
            {what}
          </Text>
        </View>
      );
    });
  }

  return (
    <View testID={`sync-history-${provider}`}>
      <Text style={styles.kicker}>RECENT SYNCS</Text>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    letterSpacing: 1,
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
    borderTopColor: colors.divider,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  when: {
    ...typeScale.callout,
    color: colors.textPrimary,
  },
  note: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  what: {
    ...typeScale.secondary,
    color: colors.textPrimary,
    textAlign: 'right',
    maxWidth: '55%',
  },
  failure: {
    color: colors.destructive,
  },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
});
