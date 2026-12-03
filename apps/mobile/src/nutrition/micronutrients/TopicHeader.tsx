import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../design/Text';
import { colors, spacing, typeScale } from '../../design/theme';

/**
 * What a part of the Micronutrients pages is about (Meet Day): its title in title3, a short muted
 * line under it, and anything on the right (a figure) -- no glyph well. Each topic on the pages --
 * the week, the vitamins, what a nutrient does, too little, too much -- leads with one, on its
 * part's hairline.
 */
export function TopicHeader({
  title,
  detail,
  right,
  testID,
}: {
  title: string;
  detail?: string | null;
  right?: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {detail ? (
          <Text testID={testID ? `${testID}-detail` : undefined} style={styles.detail}>
            {detail}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  detail: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
});
