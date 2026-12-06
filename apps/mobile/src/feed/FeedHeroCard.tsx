import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../design/Button';
import { Card } from '../design/Card';
import { Glow } from '../design/Glow';
import { RecordSweep } from '../design/RecordSweep';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import type { WorkoutPreview } from './useNextWorkoutPreview';
import { WorkoutPlanPreview } from './WorkoutPlanPreview';

interface Props {
  testID: string;
  /** Across its top, over a hairline: Feed's greeting, with today's steps (FeedGreeting). */
  greeting?: ReactNode;
  title: string;
  /** Over the title, as an amber pill: the day up next, or a workout under way. */
  status?: 'next' | 'live' | null;
  /** One line under the title: its muscles, or when it started. */
  detail?: string | null;
  /** The next day's plan, each exercise with last time's sets in its attempt boxes. */
  preview?: WorkoutPreview | null;
  unit?: 'kg' | 'lb';
  /** The button's label: "Start Workout", "Resume Workout". */
  actionLabel: string;
  onPress: () => void;
  accessibilityLabel: string;
}

/** How long the pill's light waits before it crosses: the card's arrival first. */
const SWEEP_DELAY_MS = 350;

/**
 * What the card is, over its title (Harbir's pick, 2026-12-05 -- "Up next" bigger and standing
 * out): an amber pill, a lit dot and the words in the accent, a light sweeping across "Up next"
 * once as Feed shows it (none under Reduce Motion).
 */
function StatusPill({
  status,
  accent,
  testID,
}: {
  status: 'next' | 'live';
  accent: string;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      style={[
        styles.pill,
        { backgroundColor: withAlpha(accent, 0.16), borderColor: withAlpha(accent, 0.45) },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: accent, shadowColor: accent }]} />
      <Text style={[styles.pillText, { color: accent }]}>
        {status === 'next' ? 'Up next' : 'In progress'}
      </Text>
      {status === 'next' ? <RecordSweep color={accent} delay={SWEEP_DELAY_MS} /> : null}
    </View>
  );
}

/**
 * Feed's one hero (Meet Day): the raised card a screen may have. The next workout -- the amber
 * "Up next" pill, its name large, its muscles, and its plan as an attempt card: each exercise with
 * a box per planned set and last time's figure faint inside -- or, while one is going, that one
 * to resume ("In progress"). The whole card is the one tap target; its button is shown for the
 * eye, its own touches off. With a `greeting` (Harbir's call, 2026-12-06: the greeting and the
 * workout "one aesthetic piece"), that's across the top over a hairline -- its steps a button of
 * their own -- so VoiceOver reads the greeting, the steps and the workout as three, the workout
 * still opening it.
 */
export function FeedHeroCard({
  testID,
  greeting,
  title,
  status,
  detail,
  preview,
  unit = 'kg',
  actionLabel,
  onPress,
  accessibilityLabel,
}: Props) {
  const { accent } = useAppTheme();
  const body = (
    <>
      {status ? (
        <StatusPill
          status={status}
          accent={accent.accent}
          testID={`${testID}-${status === 'next' ? 'up-next' : 'live'}`}
        />
      ) : null}
      <Text style={[styles.title, status ? styles.titleUnderPill : null]} numberOfLines={2}>
        {title}
      </Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}

      {preview ? (
        <WorkoutPlanPreview testID={`${testID}-plan`} preview={preview} unit={unit} />
      ) : null}

      <View
        style={styles.action}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* The one action on Feed, breathing a faint amber glow (off under Reduce Motion). */}
        <Glow testID={`${testID}-glow`} color={accent.accent}>
          <PrimaryButton label={actionLabel} onPress={() => undefined} />
        </Glow>
      </View>
    </>
  );
  if (!greeting) {
    return (
      <Card hero testID={testID} onPress={onPress} accessibilityLabel={accessibilityLabel}>
        {body}
      </Card>
    );
  }
  // The card holds a button of its own (the steps), so it isn't one element: the workout is.
  return (
    <Card hero testID={testID} onPress={onPress} accessible={false}>
      {greeting}
      <View style={styles.rule} />
      <View
        testID={`${testID}-body`}
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate') onPress();
        }}
      >
        {body}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // Between the greeting and the workout: one piece, two parts.
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
    marginVertical: spacing.lg,
  },
  // The status pill: its light sweeps across inside it, clipped to its round ends.
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  // A lit dot, glowing faintly in its own colour.
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  pillText: {
    ...typeScale.headline,
  },
  title: {
    ...typeScale.largeTitle,
    color: colors.textPrimary,
  },
  titleUnderPill: {
    marginTop: spacing.md,
  },
  detail: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  action: {
    marginTop: spacing.lg,
  },
});
