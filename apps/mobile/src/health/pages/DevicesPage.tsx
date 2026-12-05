import { View } from 'react-native';
import { Badge } from '../../design/Badge';
import { PrimaryButton } from '../../design/Button';
import { colors } from '../../design/theme';
import { OuraCard } from '../oura/OuraCard';
import { OURA_OPEN } from '../oura/ouraAvailability';
import {
  anyDevice,
  DEVICE_ORDER,
  DEVICES,
  needsAppleHealthSync,
  phoneOnly,
} from '../preview/healthCatalog';
import { HealthPart, HealthPrompt } from '../preview/healthParts';
import { AppleHealthSyncCard } from '../sync/AppleHealthSyncCard';
import { APPLE_HEALTH_SYNC_ENABLED } from '../sync/appleHealthSyncAvailability';
import { DeviceData, DeviceRow, type PageProps } from './pageParts';

// Devices (Health's deeper pages): Apple Health's sync, an iPhone's own reading, what they use
// and Oura (Coming Soon outside development builds).

/**
 * Oura, connected directly (Phase 4): the real card in development builds (OURA_OPEN), else listed
 * Coming Soon, nothing to tap.
 */
function OuraDevice({ accent }: { accent: string }) {
  return OURA_OPEN ? <OuraCard accent={accent} /> : <OuraSoon />;
}

function OuraSoon() {
  return (
    <HealthPart testID="health-device-oura">
      <DeviceRow
        device="oura"
        line="Connecting Oura directly is on its way"
        right={
          <Badge
            testID="health-device-oura-coming-soon"
            label="Coming Soon"
            color={colors.textMuted}
            backgroundColor={colors.surfaceRaised}
          />
        }
      />
    </HealthPart>
  );
}

export function DevicesPage({ setup, accent, open, connectAppleHealth }: PageProps) {
  if (!setup || !anyDevice(setup)) {
    return (
      <>
        <HealthPrompt
          testID="health-devices-none"
          title="You don’t need a wearable"
          body="Health starts from your training. Add your iPhone, a watch or a ring any time for steps, sleep, heart and recovery."
        >
          <PrimaryButton
            testID="health-devices-set-up"
            label="Set Up Health"
            onPress={() => open('setup')}
            accentColor={accent}
          />
        </HealthPrompt>
        <OuraDevice accent={accent} />
      </>
    );
  }
  const mine = DEVICE_ORDER.filter((key) => setup[key]);
  const onConnect =
    APPLE_HEALTH_SYNC_ENABLED && needsAppleHealthSync(setup) ? connectAppleHealth : undefined;
  const syncs = onConnect !== undefined;
  return (
    <>
      {onConnect ? <AppleHealthSyncCard accent={accent} onConnect={onConnect} /> : null}
      {phoneOnly(setup) ? (
        <HealthPart first={!syncs} testID="health-device-iphone">
          <DeviceRow device="iphone" line="Read from Apple Health on this phone, never stored" />
          <DeviceData device="iphone" accent={accent} />
        </HealthPart>
      ) : null}

      <HealthPart
        first={!syncs && !phoneOnly(setup)}
        title="What you use"
        action="Change"
        onAction={() => open('setup')}
        testID="health-devices-mine"
      >
        <View>
          {mine.map((device, i) => (
            <DeviceRow
              key={device}
              device={device}
              line={`Through ${DEVICES[device].via}`}
              divider={i > 0}
            />
          ))}
        </View>
      </HealthPart>

      <OuraDevice accent={accent} />
    </>
  );
}
