import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Badge } from '../../design/Badge';
import { colors, spacing } from '../../design/theme';
import { AnswerRow } from '../../onboarding/AnswerRow';
import {
  DEVICES,
  isComingSoon,
  NO_DEVICES,
  type DeviceKey,
  type DeviceSetup,
} from './healthCatalog';

/**
 * A device's glyph as a plain mark beside its name (Meet Day: never in a well), in
 * `textSecondary` -- or `color` where it stands for something chosen.
 */
export function DeviceIcon({
  device,
  size = 22,
  color = colors.textSecondary,
}: {
  device: DeviceKey;
  size?: number;
  color?: string;
}) {
  return (
    <MaterialCommunityIcons
      name={DEVICES[device].icon}
      size={size}
      color={color}
      importantForAccessibility="no"
      accessibilityElementsHidden
    />
  );
}

const CHOICES: { key: DeviceKey; title: string; detail: string }[] = [
  { key: 'appleWatch', title: 'Apple Watch', detail: 'Sleep, heart, VO₂ Max' },
  { key: 'oura', title: 'Oura Ring', detail: 'Readiness, sleep, temperature' },
  { key: 'otherWatch', title: 'Another Watch', detail: 'Garmin, Fitbit, WHOOP…' },
  { key: 'iphone', title: 'Just My iPhone', detail: 'Steps and how you walk' },
];

/**
 * What someone uses, as answer rows (Meet Day, as every onboarding question's): everything they
 * have, or None of these. Oura is listed with Coming Soon and can't be picked outside development
 * builds (Phase 4 -- Harbir's call, 2026-12-04; isComingSoon). Shared by Set Up Health and
 * onboarding's question; `edge` is how far the screen's edge is beyond the content (both 16pt).
 */
export function DeviceChoices({
  chosen,
  none,
  onChange,
  edge = spacing.lg,
}: {
  chosen: DeviceSetup;
  none: boolean;
  onChange: (next: { chosen: DeviceSetup; none: boolean }) => void;
  edge?: number;
}) {
  return (
    <View>
      {CHOICES.map((choice, i) => {
        const soon = isComingSoon(choice.key);
        return (
          <AnswerRow
            key={choice.key}
            testID={`health-setup-${choice.key}`}
            first={i === 0}
            edge={edge}
            title={choice.title}
            description={soon ? undefined : choice.detail}
            extra={
              soon ? (
                <View style={styles.soon}>
                  <Badge
                    testID={`health-setup-${choice.key}-coming-soon`}
                    label="Coming Soon"
                    color={colors.textMuted}
                    backgroundColor={colors.surfaceRaised}
                  />
                </View>
              ) : undefined
            }
            leading={<DeviceIcon device={choice.key} />}
            selected={!soon && chosen[choice.key]}
            disabled={soon}
            accessibilityLabel={
              soon ? `${choice.title}. Coming soon` : `${choice.title}. ${choice.detail}`
            }
            onPress={() =>
              onChange({
                none: false,
                chosen: { ...chosen, [choice.key]: !chosen[choice.key] },
              })
            }
          />
        );
      })}
      <AnswerRow
        testID="health-setup-none"
        edge={edge}
        title="None of these"
        description="Health still uses your training"
        selected={none}
        accessibilityLabel="None of these"
        onPress={() => onChange({ none: !none, chosen: NO_DEVICES })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  soon: {
    alignItems: 'flex-start',
    marginTop: spacing.xs,
  },
});
