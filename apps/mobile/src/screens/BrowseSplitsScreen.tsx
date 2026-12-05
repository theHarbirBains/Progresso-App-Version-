import { Feather } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { CrossFade } from '../design/CrossFade';
import { EmptyState } from '../design/EmptyState';
import { Screen } from '../design/Screen';
import { SegmentedControl } from '../design/SegmentedControl';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProfile } from '../profile/ProfileProvider';
import { WORKOUT_PROGRAMS } from '../programs/programCatalog';
import { exercisesPerWorkout, openingDays, programsByDays, weekText } from '../programs/programs';
import { PROGRAMS_OPEN } from '../programs/programsAvailability';
import type { ProgramVariation, WorkoutProgram } from '../programs/programTypes';
import { useAppTheme } from '../theme/appThemeContext';
import { SplitDayChips } from '../workouts/SplitDayChips';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'BrowseSplits'>;

/** One complete split to open: its name (and focus), its one-liner, its days in
 * order, then how long its workouts are and how its week runs where the days go
 * round more than once. */
function SplitCard({
  program,
  variation,
  onPress,
  testID,
}: {
  program: WorkoutProgram;
  variation: ProgramVariation;
  onPress: () => void;
  testID: string;
}) {
  const { accent } = useAppTheme();
  // Never who it's written for (Harbir's call, 2026-12-04: a split isn't said to be for men or
  // women).
  const meta = exercisesPerWorkout(variation);
  const week = weekText(variation);
  const days = variation.days.map((day) => day.name);
  // Its one-liner leads (Harbir's ask, 2026-12-04); its full description is on its page -- a split
  // with no line yet shows that instead.
  const line = variation.tagline ?? variation.description ?? program.description;
  const footer = [meta, week].filter(Boolean).join(' · ');
  return (
    <AppCard
      testID={testID}
      onPress={onPress}
      accessibilityLabel={[
        program.name,
        variation.focus,
        line,
        `Days: ${days.join(', ')}`,
        meta,
        week,
      ]
        .filter(Boolean)
        .join('. ')}
    >
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.words}>
            <Text style={styles.name} numberOfLines={2}>
              {program.name}
            </Text>
            {variation.focus ? (
              <Text style={[styles.focus, { color: accent.accent }]}>{variation.focus}</Text>
            ) : null}
          </View>
          <Feather name="chevron-right" size={20} color={colors.textMuted} style={styles.chevron} />
        </View>
        {line ? (
          <Text testID={`browse-splits-line-${program.id}-${variation.id}`} style={styles.line}>
            {line}
          </Text>
        ) : null}
        <SplitDayChips names={days} />
        {footer ? <Text style={styles.footer}>{footer}</Text> : null}
      </View>
    </AppCard>
  );
}

/**
 * Browse Splits, off Workout Splits (Harbir's call, 2026-12-04: "really simplify" it): only the
 * complete splits he has written -- every program's variations whose days and exercises are all in
 * (programs/programAssembly.ts) -- by how many days a week they take, and nothing else: no
 * filters, sections or ready-made splits. One days a week at a time (his ask, 2026-12-04: a more
 * user-friendly way to view them by days than one long list): a Days per Week switch held under
 * the header -- the Split Library's -- opening on the days a Workout Splits tile asked for, else the
 * person's own (`openingDays`), and that
 * many days' splits under it, how many there are first. A split opens its program's page on that
 * variation.
 */
export function BrowseSplitsScreen({ navigation, route }: Props) {
  const { profile } = useProfile();
  const groups = useMemo(() => (PROGRAMS_OPEN ? programsByDays(WORKOUT_PROGRAMS) : []), []);
  const counts = groups.map((group) => group.daysPerWeek);
  // What they picked here (or Workout Splits' tile did), and the side it came in from; until then,
  // their own days.
  const [picked, setPicked] = useState<{ days: number; from?: 'left' | 'right' } | null>(() =>
    route.params?.days !== undefined ? { days: route.params.days } : null,
  );
  const days =
    picked && counts.includes(picked.days)
      ? picked.days
      : openingDays(counts, profile?.workoutFrequencyDays ?? null);
  const group = groups.find((entry) => entry.daysPerWeek === days);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const pick = (next: number) => {
    if (days === null || next === days) return;
    setPicked({ days: next, from: next > days ? 'right' : 'left' });
    // Each days a week starts from its first split.
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <Screen
      testID="browse-splits"
      scrollRef={scrollRef}
      contentContainerStyle={splitStyles.page}
      header={
        <View>
          <AppHeader title="Browse Splits" onBack={() => navigation.goBack()} />
          {/* Held under the header, so another days a week is always a tap away. */}
          {group ? (
            <View style={[splitStyles.page, styles.picker]}>
              <Text style={styles.kicker}>DAYS PER WEEK</Text>
              <SegmentedControl
                testID="browse-splits-picker"
                sliding
                stretch
                options={counts.map((count) => ({
                  value: `${count}`,
                  label: String(count),
                  accessibilityLabel: `${count} days a week`,
                }))}
                value={`${days}`}
                onChange={(value) => pick(Number(value))}
              />
            </View>
          ) : null}
        </View>
      }
    >
      {!group ? (
        <EmptyState
          testID="browse-splits-empty"
          title="Workout programs are on their way"
          description="Each program is listed here once its workouts are written."
        />
      ) : (
        <CrossFade
          swapKey={`${group.daysPerWeek}`}
          from={picked?.from}
          testID={`browse-splits-days-${group.daysPerWeek}`}
          style={styles.group}
        >
          <Text testID="browse-splits-count" accessibilityRole="header" style={styles.count}>
            {`${group.entries.length} ${group.entries.length === 1 ? 'split' : 'splits'} for ${
              group.daysPerWeek
            } ${group.daysPerWeek === 1 ? 'day' : 'days'} a week`}
          </Text>
          {group.entries.map(({ program, variation }) => (
            <SplitCard
              key={`${program.id}/${variation.id}`}
              testID={`browse-splits-split-${program.id}-${variation.id}`}
              program={program}
              variation={variation}
              onPress={() =>
                navigation.navigate('ProgramDetail', {
                  programId: program.id,
                  variationId: variation.id,
                })
              }
            />
          ))}
        </CrossFade>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  picker: {
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    letterSpacing: 0.8,
  },
  group: {
    gap: spacing.md,
  },
  count: {
    ...typeScale.callout,
    color: colors.textSecondary,
  },
  card: {
    gap: spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  name: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  // Centred on the name's first line (title3's 24pt line).
  chevron: {
    marginTop: 2,
  },
  focus: {
    ...typeScale.footnote,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  footer: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
