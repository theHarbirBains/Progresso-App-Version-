import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SecondaryButton } from '../../design/Button';
import { Glyph } from '../../design/Glyph';
import { Text } from '../../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../../design/theme';
import { type HealthSummary } from '../data/healthSummary';
import { DeviceIcon } from '../preview/DeviceChoices';
import {
  type DeviceKey,
  DEVICES,
  type DeviceSetup,
  type MetricKey,
} from '../preview/healthCatalog';
import { HealthPrompt } from '../preview/healthParts';
import { type HealthPage } from '../preview/healthPreview';

// Health's deeper pages (real data since Phase 5; Meet Day since 2026-12-05), each made for the
// devices someone said they use -- a page never lists what their devices can't give -- and each
// laid out to be read at a glance: its one figure where it has one, then sections on hairlines,
// rows, figures in mono and bars in chalk. A figure is read against its usual (Phase 6: the 30 days
// before it), the 7 days before while that's learned; recovery's signals are named, never scored;
// insights say what happened, never why or what to do.
//
// This file holds what the pages share: what a page is given, a device as a row and what it
// brings, the prompt where these devices give a page nothing, and the styles more than one uses.

export interface PageProps {
  /** What they said they use; null if they've never set Health up. */
  setup: DeviceSetup | null;
  /** What Health keeps for them; null where nothing's been read (no watch connected). */
  summary: HealthSummary | null;
  accent: string;
  open: (page: HealthPage, metric?: MetricKey) => void;
  /** Opens Connect Apple Health (sync). */
  connectAppleHealth?: () => void;
  /** Reads what Health keeps again (after a change made on the page). */
  reload?: () => void;
}

/** What a device brings, its own data marked. */
export function DeviceData({ device, accent }: { device: DeviceKey; accent: string }) {
  const info = DEVICES[device];
  return (
    <View style={pageStyles.chips}>
      {info.unique.map((item) => (
        <View
          key={item}
          style={pageStyles.chip}
          accessibilityLabel={`${item}, only from ${info.name}`}
        >
          <Glyph icon="star" size={10} color={accent} />
          <Text style={[pageStyles.chipText, pageStyles.chipOwn]}>{item}</Text>
        </View>
      ))}
      {info.provides.map((item) => (
        <View key={item} style={pageStyles.chip}>
          <Text style={pageStyles.chipText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** A device as a row: its glyph, its name and a line under it, and anything at its right. */
export function DeviceRow({
  device,
  line,
  divider,
  right,
}: {
  device: DeviceKey;
  line: string;
  divider?: boolean;
  right?: ReactNode;
}) {
  return (
    <View style={[pageStyles.deviceRow, divider && pageStyles.divider]}>
      <DeviceIcon device={device} />
      <View style={pageStyles.flex}>
        <Text style={pageStyles.rowName}>{DEVICES[device].name}</Text>
        <Text style={pageStyles.footnote}>{line}</Text>
      </View>
      {right}
    </View>
  );
}

/** Where a page has nothing to show for these devices: what it needs, and the way to it. */
export function Needs({
  title,
  label,
  onPress,
  testID,
}: {
  title: string;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <HealthPrompt testID={testID} title={title}>
      <SecondaryButton label={label} onPress={onPress} />
    </HealthPrompt>
  );
}

export const pageStyles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  hero: {
    gap: spacing.sm,
  },
  body: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  lineBright: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  footnote: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  pageNote: {
    marginTop: spacing.lg,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
  },
  listLabel: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  listFigure: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  error: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  chipText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  chipOwn: {
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
});
