import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ListRow, type ListRowProps } from '../design/ListRow';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';

/**
 * A group of Settings rows (Meet Day, section 8 -- Harbir's pick): a quiet heading in the page's
 * gutter, then its rows reaching the screen's edges on hairlines -- no card, no capitals. What
 * isn't a row (a line on what it's for, a button) sits in the gutter (`SettingsNote`).
 */
export function SettingsGroup({
  title,
  children,
  testID,
}: {
  title?: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID}>
      {title ? (
        <Text accessibilityRole="header" style={styles.heading}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Words, a button or a field inside a group: in the page's gutter. */
export function SettingsNote({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={styles.note}>
      {children}
    </View>
  );
}

/**
 * A Settings row: a plain muted glyph (no well), its name and the line under it, reaching the
 * screen's edges with the gutter inside (so a pressed row lights edge to edge), a hairline above
 * all but the first in its group (`first`).
 */
export function SettingsRow({
  glyph,
  first = false,
  bleed = false,
  style,
  ...row
}: Omit<ListRowProps, 'icon' | 'divider'> & {
  glyph?: keyof typeof Feather.glyphMap;
  first?: boolean;
  /** Inside a page's 16pt gutter (a Part on a form page): it reaches out to the screen's edges. */
  bleed?: boolean;
}) {
  return (
    <ListRow
      {...row}
      leading={
        glyph ? (
          <View style={styles.glyph}>
            <Feather
              name={glyph}
              size={20}
              color={row.destructive ? colors.destructive : colors.textSecondary}
            />
          </View>
        ) : (
          row.leading
        )
      }
      style={[styles.row, bleed && styles.bleed, !first && styles.divider, style]}
    />
  );
}

export const settingsListStyles = StyleSheet.create({
  // The rhythm of a Settings page whose rows reach its edges: groups apart, no gutter of its own.
  page: {
    gap: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  // A Settings page of Parts (a form): the 16pt gutter, its Parts apart; rows inside `bleed`.
  form: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
});

const styles = StyleSheet.create({
  heading: {
    ...typeScale.headline,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  note: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  row: {
    paddingHorizontal: spacing.lg,
  },
  bleed: {
    marginHorizontal: -spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  glyph: {
    width: 28,
    alignItems: 'center',
  },
});
