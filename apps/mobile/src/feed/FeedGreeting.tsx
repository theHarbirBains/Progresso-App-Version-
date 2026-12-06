import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { colors, typeScale } from '../design/theme';
import { feedStyles as styles } from '../screens/feedStyles';
import { firstName, greetingFor } from './greeting';

/** The room between the headline and the line under it. */
export const GREETING_LINE_GAP = 2;

/**
 * The top of Feed: a greeting for the time of day, with the person's first name, and a short
 * push under it (feed/greeting.ts). `inCard`, it's the top of Feed's hero, over the workout up next
 * (Harbir's call, 2026-12-06: "one aesthetic piece"); otherwise -- with no hero to sit in -- plain
 * on the background. Anything given as `aside` (the Daily Steps widget) sits to its right, the
 * words taking the rest of the row, handed the headline's height so it can line up with both lines.
 */
export function FeedGreeting({
  displayName,
  aside,
  inCard = false,
  now = new Date(),
}: {
  displayName: string | null;
  /** Beside the greeting, on its right, given the headline's height. */
  aside?: (headlineHeight: number) => ReactNode;
  inCard?: boolean;
  /** The moment to greet, for tests; otherwise now. */
  now?: Date;
}) {
  const { headline, line } = greetingFor(now, firstName(displayName));
  // One line until it's measured; two where a long one wraps.
  const [headlineHeight, setHeadlineHeight] = useState<number>(typeScale.title3.lineHeight);
  return (
    <View
      testID="feed-greeting"
      style={[inCard ? null : styles.greeting, aside ? styles.greetingRow : null]}
    >
      <View style={styles.greetingWords}>
        <View
          style={styles.greetingHeadlineRow}
          onLayout={(event) => setHeadlineHeight(event.nativeEvent.layout.height)}
        >
          <Text
            testID="feed-greeting-headline"
            accessibilityRole="header"
            style={[styles.greetingHeadline, { color: colors.textPrimary }]}
          >
            {headline}
          </Text>
        </View>
        <Text
          style={[
            styles.greetingLine,
            { marginTop: GREETING_LINE_GAP },
            { color: inCard ? colors.textSecondary : colors.textPrimary },
          ]}
        >
          {line}
        </Text>
      </View>
      {aside?.(headlineHeight)}
    </View>
  );
}
