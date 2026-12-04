import type { ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { AppCard } from '../../design/AppCard';
import { PrimaryButton, SecondaryButton, TextButton } from '../../design/Button';
import { Text } from '../../design/Text';
import { colors, fonts, spacing, typeScale } from '../../design/theme';
import { useHealthSetup } from '../data/useHealthSetup';
import { DeviceIcon } from '../preview/DeviceChoices';
import { NO_DEVICES, type ConnectionState } from '../preview/healthCatalog';
import { StatusPill } from '../preview/healthParts';
import { syncedAgo } from '../sync/AppleHealthSyncCard';
import { formatHealthValue } from '../sync/appleHealthMetrics';
import { localDayKey } from '../sync/sleepNights';
import { SyncHistory } from '../sync/SyncHistory';
import {
  connectOura,
  disconnectOura,
  ouraConnected,
  syncOura,
  useOura,
  type OuraState,
} from './ouraStore';

// The Oura Ring as it really is (Phase 4, development builds only for now) -- the connection, its
// last sync and what came in -- on Health's Devices page.

const NAMES: Record<string, string> = {
  oura_readiness: 'Oura Readiness',
  hrv_rmssd_ms: 'HRV',
  resting_hr_bpm: 'Resting Heart Rate',
  respiratory_rate: 'Respiratory Rate',
  temp_deviation_c: 'Temperature Deviation',
  spo2_pct: 'Blood Oxygen',
  steps: 'Steps',
  distance_m: 'Distance',
  active_energy_kcal: 'Active Calories',
  sleep_asleep_s: 'Time Asleep',
  sleep_in_bed_s: 'Time in Bed',
};

/** The order "What came in" lists them: the night's first. */
const ORDER = Object.keys(NAMES);

/** The connection's state as Health shows it. */
export function ouraConnectionState(oura: OuraState): ConnectionState {
  if (oura.phase === 'connecting' || oura.phase === 'syncing') return 'syncing';
  const connection = oura.connection;
  if (!connection || connection.status === 'disconnected') return 'notConnected';
  if (connection.status === 'syncing') return 'syncing';
  if (connection.status === 'permission_required') return 'permission';
  if (connection.status === 'error') return 'issue';
  return 'connected';
}

/**
 * Says what's read and how it's kept, then connects: Oura's own sign-in, where they choose what to
 * share. Shared by Devices, Set Up Health and the welcome.
 */
export function askToConnectOura(onDone?: (connected: boolean) => void): void {
  Alert.alert(
    'Connect Oura',
    'You’ll sign in to Oura and choose what to share. Progresso reads your sleep, readiness, HRV, resting heart rate, breathing rate, blood oxygen and activity, keeps them in your account and shows them only to you. It never writes to Oura.',
    [
      { text: 'Not Now', style: 'cancel', onPress: () => onDone?.(false) },
      {
        text: 'Continue',
        onPress: () => {
          void connectOura().then((connected) => onDone?.(connected));
        },
      },
    ],
  );
}

function confirmDisconnect(): void {
  Alert.alert(
    'Disconnect Oura?',
    'Progresso’s access is withdrawn at Oura, and everything kept from your ring is deleted.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => void disconnectOura() },
    ],
  );
}

function dayName(day: string, now = new Date()): string {
  const today = localDayKey(now);
  const yesterday = localDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (day === today) return 'Today';
  if (day === yesterday) return 'Yesterday';
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function OuraCard({ accent }: { accent: string }) {
  const oura = useOura();
  const health = useHealthSetup();
  // A ring connected here is one they use: Health is tailored to it from then on.
  const connect = () =>
    askToConnectOura((connected) => {
      if (!connected || health.setup?.oura === true) return;
      void health.save({ ...(health.setup ?? NO_DEVICES), oura: true }).catch(() => undefined);
    });
  const state = ouraConnectionState(oura);
  const connection = oura.connection;
  const busy = oura.phase !== 'idle';
  const problem =
    oura.error ??
    (connection && (connection.status === 'error' || connection.status === 'permission_required')
      ? connection.lastError
      : null);

  let body: ReactNode;
  if (!oura.loaded) {
    body = <Text style={styles.note}>Checking…</Text>;
  } else if (!ouraConnected(oura) || connection?.status === 'permission_required') {
    const again = connection?.status === 'permission_required';
    body = (
      <>
        <Text style={styles.note}>
          {again
            ? 'Connect again to keep your ring syncing.'
            : connection
              ? 'Disconnected. Connect again any time.'
              : 'Bring your ring’s sleep, readiness and heart into Progresso.'}
        </Text>
        <PrimaryButton
          testID="oura-connect"
          label={again ? 'Reconnect Oura' : 'Connect Oura'}
          loading={oura.phase === 'connecting'}
          disabled={busy}
          accentColor={accent}
          onPress={connect}
        />
      </>
    );
  } else {
    const firstSync = connection!.status === 'syncing' || oura.phase === 'connecting';
    const latest = [...oura.latest].sort(
      (a, b) => ORDER.indexOf(a.metric) - ORDER.indexOf(b.metric),
    );
    body = (
      <>
        <View style={styles.facts}>
          <Text testID="oura-synced" style={styles.fact}>
            {firstSync
              ? 'Bringing in your last 90 days…'
              : oura.phase === 'syncing'
                ? 'Syncing…'
                : connection!.lastSyncedAt
                  ? `Synced ${syncedAgo(connection!.lastSyncedAt)}`
                  : 'Not synced yet'}
          </Text>
          {connection!.devices.length > 0 ? (
            <Text testID="oura-devices" style={styles.note}>
              {connection!.devices.join(' · ')}
            </Text>
          ) : null}
        </View>

        <View testID="oura-latest">
          <Text style={styles.kicker}>WHAT CAME IN</Text>
          {latest.length === 0 ? (
            <Text style={styles.note}>
              Nothing from the last week yet. Open the Oura app to sync your ring.
            </Text>
          ) : (
            latest.map((row, i) => (
              <View
                key={row.metric}
                testID={`oura-value-${row.metric}`}
                style={[styles.row, i > 0 && styles.divider]}
              >
                <Text style={styles.rowName}>{NAMES[row.metric] ?? row.metric}</Text>
                <Text style={styles.rowValue}>{formatHealthValue(row.metric, row.value)}</Text>
                <Text style={styles.rowDay}>{dayName(row.day)}</Text>
              </View>
            ))
          )}
        </View>

        <SyncHistory
          provider="oura"
          refreshKey={`${oura.lastSyncAt ?? ''}|${connection!.lastSyncedAt ?? ''}|${connection!.status}`}
        />

        <View style={styles.actions}>
          <SecondaryButton
            testID="oura-sync-now"
            label="Sync Now"
            icon="refresh-cw"
            size="md"
            loading={oura.phase === 'syncing'}
            disabled={busy || firstSync}
            onPress={() => void syncOura('manual')}
          />
          <TextButton
            testID="oura-disconnect"
            label="Disconnect"
            destructive
            disabled={busy}
            onPress={confirmDisconnect}
          />
        </View>
      </>
    );
  }

  return (
    <AppCard testID="health-device-oura">
      <View style={styles.block}>
        <View style={styles.head}>
          <DeviceIcon device="oura" accent={accent} size={36} />
          <View style={styles.flex}>
            <Text style={styles.title}>Oura Ring</Text>
            <Text style={styles.note}>Through Oura, read by Progresso’s server</Text>
          </View>
          <StatusPill state={state} accent={accent} />
        </View>
        {problem ? (
          <Text testID="oura-error" style={styles.error}>
            {problem}
          </Text>
        ) : null}
        {body}
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.md,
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
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  note: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  error: {
    ...typeScale.secondary,
    color: colors.destructive,
  },
  facts: {
    gap: 2,
  },
  fact: {
    ...typeScale.label,
    color: colors.textPrimary,
  },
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
  rowName: {
    ...typeScale.callout,
    color: colors.textPrimary,
    flex: 1,
  },
  rowValue: {
    ...typeScale.statSmall,
    color: colors.textPrimary,
  },
  rowDay: {
    ...typeScale.caption,
    color: colors.textMuted,
    width: 84,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
});
