import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Badge } from '../../design/Badge';
import { ChoiceTile } from '../../design/ChoiceTile';
import { Text } from '../../design/Text';
import { colors, fonts, radii, spacing, typeScale, widgetGap } from '../../design/theme';
import { withAlpha } from '../../theme/accentColor';
import {
  DEVICES,
  isComingSoon,
  NO_DEVICES,
  type DeviceKey,
  type DeviceSetup,
} from './healthCatalog';

/** A device's icon in its well. */
export function DeviceIcon({
  device,
  accent,
  size = 42,
}: {
  device: DeviceKey;
  accent: string;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.deviceIcon,
        { width: size, height: size, backgroundColor: withAlpha(accent, 0.12) },
      ]}
    >
      <MaterialCommunityIcons name={DEVICES[device].icon} size={size * 0.48} color={accent} />
    </View>
  );
}

const CHOICES: { key: DeviceKey; title: string; detail: string }[] = [
  { key: 'appleWatch', title: 'Apple Watch', detail: 'Sleep, heart, VO₂ Max' },
  { key: 'oura', title: 'Oura Ring', detail: 'Readiness, sleep, temperature' },
  { key: 'otherWatch', title: 'Another Watch', detail: 'Garmin, Fitbit, WHOOP…' },
  { key: 'iphone', title: 'Just My iPhone', detail: 'Steps and how you walk' },
];

/**
 * What someone uses, as tiles: everything they have, or None of these. Oura is listed with
 * Coming Soon and can't be picked outside development builds (Phase 4 -- Harbir's call,
 * 2026-12-04; isComingSoon). Shared by Set Up Health and onboarding's question.
 */
export function DeviceChoices({
  chosen,
  none,
  onChange,
  accent,
}: {
  chosen: DeviceSetup;
  none: boolean;
  onChange: (next: { chosen: DeviceSetup; none: boolean }) => void;
  accent: string;
}) {
  return (
    <View style={styles.grid}>
      {[CHOICES.slice(0, 2), CHOICES.slice(2, 4)].map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((choice) => {
            const soon = isComingSoon(choice.key);
            return (
              <ChoiceTile
                key={choice.key}
                testID={`health-setup-${choice.key}`}
                selected={!soon && chosen[choice.key]}
                disabled={soon}
                accessibilityLabel={
                  soon ? `${choice.title}. Coming soon` : `${choice.title}. ${choice.detail}`
                }
                accentColor={accent}
                style={[styles.choice, soon && styles.soon]}
                onPress={() =>
                  onChange({
                    none: false,
                    chosen: { ...chosen, [choice.key]: !chosen[choice.key] },
                  })
                }
              >
                <DeviceIcon device={choice.key} accent={accent} size={36} />
                <Text style={styles.title}>{choice.title}</Text>
                {soon ? (
                  <Badge
                    testID={`health-setup-${choice.key}-coming-soon`}
                    label="Coming Soon"
                    color={colors.textMuted}
                    backgroundColor={colors.surfaceRaised}
                  />
                ) : (
                  <Text style={styles.detail}>{choice.detail}</Text>
                )}
              </ChoiceTile>
            );
          })}
        </View>
      ))}
      <ChoiceTile
        testID="health-setup-none"
        selected={none}
        accessibilityLabel="None of these"
        accentColor={accent}
        onPress={() => onChange({ none: !none, chosen: NO_DEVICES })}
      >
        <Text style={styles.title}>None of these</Text>
        <Text style={styles.detail}>Health still uses your training</Text>
      </ChoiceTile>
    </View>
  );
}

const styles = StyleSheet.create({
  deviceIcon: {
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    gap: widgetGap,
  },
  row: {
    flexDirection: 'row',
    gap: widgetGap,
  },
  choice: {
    flex: 1,
    gap: spacing.xs,
    minHeight: 124,
  },
  soon: {
    opacity: 0.5,
  },
  title: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  detail: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
});
