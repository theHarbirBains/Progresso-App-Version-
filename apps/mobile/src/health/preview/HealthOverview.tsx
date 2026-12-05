import { Pressable } from 'react-native';
import { PrimaryButton } from '../../design/Button';
import { Glyph } from '../../design/Glyph';
import { Text } from '../../design/Text';
import { useHealthSetup } from '../data/useHealthSetup';
import { IPhoneHealth } from '../iphone/IPhoneHealth';
import { WearableOverview } from './WearableOverview';
import { anyDevice, hasWearable, type MetricKey, phoneOnly } from './healthCatalog';
import { HealthFailed, HealthPrompt } from './healthParts';
import { type HealthPage } from './healthPreview';
import { Loading, overviewStyles, Page, TrainingPart } from './overviewParts';

type Open = (page: HealthPage, metric?: MetricKey, onboarding?: boolean) => void;

/**
 * Health's overview (Phase 5: real data; Meet Day since 2026-12-05), made for each person's
 * devices -- what they said they use (Set Up Health): only what those devices give is shown, never
 * a list of "not available". A watch brings recovery signals, sleep and the heart, from what Apple
 * Health sync keeps; a phone alone is iPhone-only Health, read on the phone; with nothing set up,
 * Health starts from their own training with Set Up Health a tap away. A setup can always be
 * changed (Devices).
 */
export function HealthOverview({
  accent,
  onOpen,
  connectAppleHealth,
}: {
  accent: string;
  onOpen: Open;
  /** Opens Connect Apple Health (sync). */
  connectAppleHealth: () => void;
}) {
  const health = useHealthSetup();
  const open = (page: HealthPage, metric?: MetricKey) => onOpen(page, metric);

  if (!health.loaded) {
    return (
      <Page>
        <Loading testID="health-setup-loading" />
      </Page>
    );
  }
  if (health.error) {
    return (
      <Page>
        <HealthFailed
          style={overviewStyles.failed}
          testID="health-setup-error"
          message={health.error}
          onRetry={health.retry}
        />
      </Page>
    );
  }
  const setup = health.setup;

  if (setup && phoneOnly(setup)) {
    return (
      <Page>
        <IPhoneHealth accent={accent} onAddDevice={() => open('setup')} />
      </Page>
    );
  }

  if (setup && hasWearable(setup)) {
    return (
      <WearableOverview
        setup={setup}
        accent={accent}
        open={open}
        connectAppleHealth={connectAppleHealth}
      />
    );
  }

  // Never set up, or nothing to connect: Health starts from their training.
  return (
    <Page>
      {setup === null ? (
        <HealthPrompt
          testID="health-set-up"
          title="Bring in your health data"
          body="Tell Health what you use -- your iPhone, a watch or ring, or nothing at all. Your training is already here."
        >
          <PrimaryButton
            testID="health-set-up-button"
            label="Set Up Health"
            onPress={() => open('setup')}
            accentColor={accent}
          />
        </HealthPrompt>
      ) : null}
      <TrainingPart
        accent={accent}
        wearable={false}
        first={setup !== null}
        onOpen={() => open('training')}
      />
      {setup !== null && !anyDevice(setup) ? (
        <Pressable
          testID="health-add-wearable"
          onPress={() => open('setup')}
          accessibilityRole="button"
          style={({ pressed }) => [overviewStyles.footRow, pressed && overviewStyles.pressed]}
        >
          <Glyph icon="plus-circle" size={16} color={accent} />
          <Text style={overviewStyles.footText}>Add your iPhone, a watch or a ring</Text>
        </Pressable>
      ) : null}
    </Page>
  );
}
