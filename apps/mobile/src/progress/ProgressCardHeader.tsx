import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { progressStyles as styles } from './progressStyles';

interface Props {
  title: string;
  subtitle?: string;
  subtitleTestID?: string;
  /** A link at the right ("Sort: Recent"). */
  action?: ReactNode;
}

/**
 * The heading of a part of a Progress tab (Meet Day): its title plain (title3, never capitals and
 * never an icon in a tinted well), a muted line under it, and a link beside it where it has one.
 */
export function ProgressCardHeader({ title, subtitle, subtitleTestID, action }: Props) {
  return (
    <View style={styles.overviewCardHeader}>
      <View style={styles.overviewCardTitleColumn}>
        <Text style={styles.overviewCardTitle} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text testID={subtitleTestID} style={styles.overviewCardSubtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}
