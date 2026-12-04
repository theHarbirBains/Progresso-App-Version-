import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';

type Glyph = keyof typeof Feather.glyphMap;

interface Point {
  key: string;
  icon: Glyph;
  title: string;
  line: string;
}

/** What Progresso does with what's logged -- each line true of the app as it is. */
const POINTS: Point[] = [
  {
    key: 'log',
    icon: 'edit-3',
    title: 'Log as you train',
    line: 'Every set saves as you type, with what you did last time beside it.',
  },
  {
    key: 'prs',
    icon: 'award',
    title: 'PRs and 1 rep maxes',
    line: "Beat your best top set and it's a PR. A 1 rep max is a set of exactly 1 -- never an estimate.",
  },
  {
    key: 'top-sets',
    icon: 'trending-up',
    title: 'Top sets in your rep range',
    line: "Each workout's top set is your heaviest within your range, and Progresso tells you when to go up.",
  },
  {
    key: 'muscles',
    icon: 'user',
    title: 'Your muscle map',
    line: 'See which muscles are fatigued, worked, fresh or neglected, from what you log.',
  },
];

const FOOD: Point = {
  key: 'food',
  icon: 'coffee',
  title: 'Food against your targets',
  line: 'Log food by search, barcode or description, against your calories and macros.',
};

const FRIENDS: Point = {
  key: 'friends',
  icon: 'users',
  title: 'Train with friends',
  line: 'Follow friends, like and comment on their workouts, and train together live.',
};

const COACHING: Point = {
  key: 'coaching',
  icon: 'clipboard',
  title: 'Coach your clients',
  line: "Log your clients' workouts, live or after, and see how they're progressing.",
};

/**
 * Onboarding's How Progresso works (Harbir's call, 2026-12-03 -- the questions should show what
 * the app is for): what it does with everything logged, as rows on hairlines with plain glyphs --
 * food only with Nutrition in the membership, coaching only with Everything. The onboarding screen
 * follows it with ranks (RankClimb). Each line says only what the app does.
 */
export function HowProgressoWorks({
  testID,
  nutrition,
  coaching,
}: {
  testID: string;
  nutrition: boolean;
  coaching: boolean;
}) {
  const points = [
    ...POINTS,
    ...(nutrition ? [FOOD] : []),
    FRIENDS,
    ...(coaching ? [COACHING] : []),
  ];
  return (
    <View testID={testID} style={styles.list}>
      {points.map((point, index) => (
        <View
          key={point.key}
          testID={`${testID}-${point.key}`}
          style={[styles.point, index > 0 && styles.divider]}
          accessible
        >
          <View style={styles.glyph}>
            <Feather name={point.icon} size={20} color={colors.textSecondary} />
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>{point.title}</Text>
            <Text style={styles.line}>{point.line}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  glyph: {
    width: 28,
    alignItems: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
});
