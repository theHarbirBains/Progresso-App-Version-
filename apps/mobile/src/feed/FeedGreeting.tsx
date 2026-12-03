import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { feedStyles as styles } from '../screens/feedStyles';
import { firstName, greetingFor } from './greeting';

/**
 * The top of Feed: a greeting for the time of day, with the person's first name, and a short
 * push under it (feed/greeting.ts). Plain text on the background, not a card, in
 * `textPrimary`. Anything given as `aside` (the Daily Steps widget) sits to its right, the words
 * taking the rest of the row.
 */
export function FeedGreeting({
  displayName,
  aside,
  now = new Date(),
}: {
  displayName: string | null;
  /** Beside the greeting, on its right. */
  aside?: ReactNode;
  /** The moment to greet, for tests; otherwise now. */
  now?: Date;
}) {
  const { headline, line } = greetingFor(now, firstName(displayName));
  return (
    <View testID="feed-greeting" style={[styles.greeting, aside ? styles.greetingRow : null]}>
      <View style={styles.greetingWords}>
        <View style={styles.greetingHeadlineRow}>
          <Text
            testID="feed-greeting-headline"
            accessibilityRole="header"
            style={[styles.greetingHeadline, { color: colors.textPrimary }]}
          >
            {headline}
          </Text>
        </View>
        <Text style={[styles.greetingLine, { color: colors.textPrimary }]}>{line}</Text>
      </View>
      {aside}
    </View>
  );
}
