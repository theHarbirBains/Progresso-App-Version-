import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { TextButton } from './Button';
import { balancedLines, Text } from './Text';
import { colors, minTouchTarget, spacing, typeScale } from './theme';

interface Props {
  title?: string;
  /** testID for the title text itself. */
  titleTestID?: string;
  /** One quiet text action on the heading's right ("Edit", "View All"). */
  action?: { label: string; onPress: () => void; testID?: string; accessibilityLabel?: string };
  /** The page's first part: no hairline above it. */
  first?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Meet Day's part of a page (the design system Harbir approved): a titled group of content on a
 * hairline -- never a card, and its title plain in title3, never capitals. What `Section` is to
 * the widget pages, this is to the pages moved to Meet Day, section by section.
 */
export function Part({ title, titleTestID, action, first, children, style, testID }: Props) {
  return (
    <View testID={testID} style={[styles.part, first && styles.first, style]}>
      {title || action ? (
        <View style={styles.head}>
          {title ? (
            <Text
              testID={titleTestID}
              accessibilityRole="header"
              style={styles.title}
              numberOfLines={2}
              {...balancedLines}
            >
              {title}
            </Text>
          ) : (
            <View />
          )}
          {action ? (
            <TextButton
              testID={action.testID}
              label={action.label}
              onPress={action.onPress}
              accessibilityLabel={action.accessibilityLabel}
            />
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  first: {
    paddingTop: 0,
    borderTopWidth: 0,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: minTouchTarget - spacing.md,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flexShrink: 1,
  },
});
