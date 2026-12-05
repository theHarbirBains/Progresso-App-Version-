import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../../design/Button';
import { Text } from '../../design/Text';
import { radii } from '../../design/theme';
import { withAlpha } from '../../theme/accentColor';
import type { ConnectionState } from '../preview/healthCatalog';
import { appleHealthMetricName } from './appleHealthMetrics';
import {
  connectedHere,
  disconnectAppleHealthSync,
  syncAppleHealth,
  useAppleHealthSync,
  type AppleHealthSyncState,
} from './appleHealthSyncStore';
import {
  LatestReadings,
  SyncActions,
  SyncCard,
  syncCardStyles as styles,
  syncedAgo,
} from './syncCardParts';
import { SyncHistory } from './SyncHistory';

// Apple Health as it really is -- the connection, its sync and what came in -- on Health's Devices
// page (Phase 3, development builds only), above the prototype's sample devices.

/** The connection's state as Health shows it. */
export function appleHealthState(sync: AppleHealthSyncState): ConnectionState {
  if (sync.phase === 'syncing') return 'syncing';
  if (!sync.connection || sync.connection.status === 'disconnected') return 'notConnected';
  if (sync.asked === false) return 'permission';
  if (sync.error || sync.connection.status === 'error') return 'issue';
  return 'connected';
}

function confirmDisconnect(): void {
  Alert.alert(
    'Disconnect Apple Health?',
    'Progresso stops reading Apple Health. To stop iPhone sharing it too, turn Progresso off in the Health app.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Keep History', onPress: () => void disconnectAppleHealthSync(false) },
      {
        text: 'Delete History',
        style: 'destructive',
        onPress: () => void disconnectAppleHealthSync(true),
      },
    ],
  );
}

export function AppleHealthSyncCard({
  accent,
  onConnect,
}: {
  accent: string;
  onConnect: () => void;
}) {
  const sync = useAppleHealthSync();
  const state = appleHealthState(sync);
  const here = connectedHere(sync);
  const error =
    sync.error ?? (sync.connection?.status === 'error' ? sync.connection.lastError : null);

  let body: ReactNode;
  if (sync.available === false) {
    body = (
      <Text testID="apple-health-sync-unavailable" style={styles.note}>
        Apple Health isn’t available here: it needs an iPhone and a development build (Expo Go
        doesn’t have it).
      </Text>
    );
  } else if (!sync.loaded) {
    body = <Text style={styles.note}>Checking…</Text>;
  } else if (!here) {
    const elsewhere = sync.connection && sync.connection.status !== 'disconnected';
    body = (
      <>
        <Text style={styles.note}>
          {elsewhere
            ? 'Connected on another iPhone. Connect here to keep it syncing.'
            : sync.connection
              ? 'Disconnected. Connect again any time.'
              : 'Bring your sleep, heart and activity into Progresso.'}
        </Text>
        <PrimaryButton
          testID="apple-health-sync-connect"
          label="Connect Apple Health"
          icon="heart"
          accentColor={accent}
          onPress={onConnect}
        />
      </>
    );
  } else {
    const connection = sync.connection!;
    body = (
      <>
        <View style={styles.facts}>
          <Text testID="apple-health-sync-synced" style={styles.fact}>
            {sync.phase === 'syncing'
              ? 'Syncing…'
              : connection.lastSyncedAt
                ? `Synced ${syncedAgo(connection.lastSyncedAt)}`
                : 'Not synced yet'}
          </Text>
          {connection.devices.length > 0 ? (
            <Text testID="apple-health-sync-devices" style={styles.note}>
              {connection.devices.join(' · ')}
            </Text>
          ) : null}
          {sync.lastSync ? (
            <Text testID="apple-health-sync-last" style={styles.note}>
              Last sync: {sync.lastSync.upserted.toLocaleString('en-US')} saved
              {sync.lastSync.refused > 0 ? ` · ${sync.lastSync.refused} refused` : ''}
            </Text>
          ) : null}
        </View>

        <LatestReadings
          testID="apple-health-sync-latest"
          rowTestIDPrefix="apple-health-sync-value"
          rows={sync.latest}
          nameOf={appleHealthMetricName}
          empty="Nothing from the last week yet."
        />

        <SyncHistory
          provider="apple_health"
          refreshKey={sync.lastSync?.at ?? connection.lastSyncedAt}
        />

        <SyncActions
          syncTestID="apple-health-sync-now"
          disconnectTestID="apple-health-sync-disconnect"
          syncing={sync.phase === 'syncing'}
          disconnectDisabled={sync.phase !== 'idle'}
          onSync={() => void syncAppleHealth('manual')}
          onDisconnect={confirmDisconnect}
        />
      </>
    );
  }

  return (
    <SyncCard
      testID="apple-health-sync"
      icon={
        <View style={[local.icon, { backgroundColor: withAlpha(accent, 0.14) }]}>
          <Feather name="heart" size={16} color={accent} />
        </View>
      }
      title="Apple Health"
      subtitle="Your real data"
      state={state}
      accent={accent}
      error={error}
      errorTestID="apple-health-sync-error"
    >
      {body}
    </SyncCard>
  );
}

const local = StyleSheet.create({
  icon: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
