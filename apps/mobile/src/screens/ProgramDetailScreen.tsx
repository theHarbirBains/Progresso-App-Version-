import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ListRow } from '../design/ListRow';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { SegmentedControl } from '../design/SegmentedControl';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgramHost } from '../programs/programHost';
import { meets, needLabel, variationNeeds } from '../programs/homeEquipment';
import { Badge, CheckLine, ProgramExerciseList, programPartStyles } from '../programs/ProgramParts';
import {
  equipmentLabel,
  focusSummary,
  GUIDANCE_TOPICS,
  levelsLabel,
  musclesText,
  programById,
  REST_BETWEEN_SETS,
  schedulesOf,
  variationById,
  variationLabel,
  variationsOn,
  weekText,
} from '../programs/programs';
import { sameSwaps, useProgramSwaps } from '../programs/programSwaps';
import type { ProgramDay, WorkoutProgram } from '../programs/programTypes';
import { useAppTheme } from '../theme/appThemeContext';
import { SPLITS_GUTTER, workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'ProgramDetail'>;

/** "Chest, Shoulders, Triceps · 5 exercises · 15 sets". */
function dayLine(day: ProgramDay): string {
  const sets = day.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const count = day.exercises.length;
  return [
    musclesText(day.muscleGroups),
    `${count} ${count === 1 ? 'exercise' : 'exercises'}`,
    `${sets} ${sets === 1 ? 'set' : 'sets'}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * One program, as one plain page (Harbir's call, 2026-12-04 -- the Browse Splits area made simple,
 * no body diagrams): what it is and what it needs, its schedules to switch between (and a
 * schedule's variations, where it has more than one), how its week runs, Use Program, then the
 * whole split -- each day under its name with what it trains and its exercises as planned, each
 * opening its page and swappable for one of its alternatives before it's used -- then why to
 * choose it and the program's own guidance, where it has them, and Use Program again. The
 * variation shown is the route's, so it holds when coming back; Use Program uses that one.
 */
export function ProgramDetailScreen({ navigation, route }: Props) {
  const program = programById(route.params.programId);
  if (!program) {
    return (
      <Screen
        contentContainerStyle={splitStyles.page}
        header={<AppHeader title="Program" onBack={() => navigation.goBack()} />}
      >
        <EmptyState
          testID="program-detail-missing"
          title="This program isn't here"
          description="It may have been taken out of the library."
        />
      </Screen>
    );
  }
  return <ProgramDetail program={program} navigation={navigation} route={route} />;
}

function ProgramDetail({ program, navigation, route }: Props & { program: WorkoutProgram }) {
  const host = useProgramHost();
  const { accent } = useAppTheme();
  const [using, setUsing] = useState(false);

  const variation = variationById(program, route.params.variationId);
  const schedules = schedulesOf(program);
  const onSchedule = variationsOn(program, variation.schedule);
  // The program as written: its pages show each exercise's alternatives, never a Swap (Harbir's
  // call, 2026-12-04) -- once it's theirs, a split day's plan offers them in its place.
  const swaps = useProgramSwaps(program.id, variation.id);
  const chosen =
    host.chosen?.programId === program.id &&
    host.chosen.variationId === variation.id &&
    sameSwaps(host.chosen.swaps, swaps);
  // A home program: the equipment its exercises need, and which of it they haven't said they have.
  const home = program.setting === 'home';
  const owned = host.preferences.homeEquipment;
  const needs = home ? variationNeeds(variation) : [];
  const lacking = owned.length > 0 ? needs.filter((need) => !meets(need, owned)) : [];
  // What it is in a line: its focus (where there's no Variation row to say it), the levels it suits
  // where the catalogue says, and -- at a gym -- what it needs. Never who it's written for (Harbir's
  // call, 2026-12-04: a split isn't said to be for men or women).
  const meta = [
    onSchedule.length > 1 ? null : variation.focus,
    variation.levels.length > 0 ? levelsLabel(variation.levels) : null,
    home ? null : equipmentLabel(variation.equipment),
  ]
    .filter(Boolean)
    .join(' · ');
  const week = weekText(variation) ?? `${variation.daysPerWeek} days a week`;
  const guidance = GUIDANCE_TOPICS.filter(
    (topic) => (program.guidance?.[topic.topic]?.length ?? 0) > 0,
  );
  const tags = program.tags ?? [];
  const description = variation.description ?? program.description;

  function showVariation(variationId: string) {
    navigation.setParams({ variationId });
  }

  async function applyProgram() {
    setUsing(true);
    try {
      const splitId = await host.use({ programId: program.id, variationId: variation.id, swaps });
      navigation.navigate('ProgramAdded', {
        programId: program.id,
        variationId: variation.id,
        splitId,
      });
    } catch (err) {
      Alert.alert(
        "The program couldn't be added",
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setUsing(false);
    }
  }

  function confirmUse() {
    if (host.mode === 'onboarding') {
      void applyProgram();
      return;
    }
    Alert.alert(
      `Use ${program.name}?`,
      'It becomes a split of your own and your active split. Your other splits, workouts and records stay as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Use Program', onPress: () => void applyProgram() },
      ],
    );
  }

  // At the top and again after the split, which can be a long read.
  const useButton = (place: 'top' | 'end') => {
    const suffix = place === 'end' ? '-end' : '';
    return chosen ? (
      <SecondaryButton
        testID={`program-detail-chosen${suffix}`}
        label="Chosen"
        icon="check"
        onPress={() => host.finish?.()}
      />
    ) : (
      <PrimaryButton
        testID={`program-detail-use${suffix}`}
        label="Use Program"
        icon="plus-circle"
        loading={using}
        onPress={confirmUse}
        accentColor={accent.accent}
        onAccentColor={accent.onAccent}
      />
    );
  };

  return (
    <Screen
      contentContainerStyle={[splitStyles.page, styles.content]}
      testID="program-detail"
      header={<AppHeader title={program.name} onBack={() => navigation.goBack()} />}
    >
      <View testID="program-detail-head" style={styles.head}>
        {variation.tagline ? (
          <Text testID="program-detail-tagline" style={styles.tagline}>
            {variation.tagline}
          </Text>
        ) : null}
        {meta ? (
          <Text testID="program-detail-meta" style={styles.meta}>
            {meta}
          </Text>
        ) : null}
        {focusSummary(variation) ? (
          <Text testID="program-detail-focus" style={[styles.meta, { color: accent.accent }]}>
            {focusSummary(variation)}
          </Text>
        ) : null}
        {description ? (
          <Text testID="program-detail-description" style={styles.description}>
            {description}
          </Text>
        ) : null}
        {program.badge || tags.length > 0 ? (
          <View style={styles.tags}>
            {program.badge ? <Badge label={program.badge} /> : null}
            {tags.map((tag) => (
              <View key={tag} style={programPartStyles.tag}>
                <Text style={programPartStyles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {home ? (
          <View style={styles.needs}>
            <Text testID="program-detail-equipment" style={styles.need}>
              <Text style={styles.needLabel}>Equipment Needed: </Text>
              {needs.length > 0 ? needs.map((need) => needLabel(need)).join(', ') : 'None'}
            </Text>
            {lacking.length > 0 ? (
              <Text testID="program-detail-equipment-missing" style={styles.need}>
                <Text style={styles.needLabel}>{"You Don't Have: "}</Text>
                {`${lacking.map((need) => needLabel(need)).join(', ')} -- its exercises that need it are marked.`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {schedules.length > 1 ? (
        <SegmentedControl
          testID="program-detail-schedule"
          stretch
          options={schedules.map((s) => ({
            value: s.schedule,
            label: s.note ? `${s.schedule} (${s.note})` : s.schedule,
          }))}
          value={variation.schedule}
          onChange={(schedule) => showVariation(variationsOn(program, schedule)[0]!.id)}
          accentColor={accent.accent}
          onAccentColor={accent.onAccent}
        />
      ) : null}

      <View style={styles.week}>
        {onSchedule.length > 1 ? (
          <ListRow
            testID="program-detail-variation"
            icon="sliders"
            title="Variation"
            value={variationLabel(variation)}
            onPress={() =>
              navigation.navigate('ProgramVariations', {
                programId: program.id,
                variationId: variation.id,
              })
            }
          />
        ) : null}
        <Text testID="program-detail-week" style={styles.weekText}>
          {week}
        </Text>
        {variation.note ? (
          <Text testID="program-detail-note" style={styles.note}>
            {variation.note}
          </Text>
        ) : null}
        <Text testID="program-detail-rest" style={styles.note}>
          {REST_BETWEEN_SETS}
        </Text>
      </View>

      {useButton('top')}

      {variation.days.map((day, d) => (
        <Part key={`${day.name}-${d}`} testID={`program-detail-day-${d}`}>
          <View style={styles.dayHead}>
            <Text accessibilityRole="header" style={styles.dayName}>
              {day.name}
            </Text>
            <Text style={styles.dayLine}>{dayLine(day)}</Text>
          </View>
          <ProgramExerciseList
            testID={`program-detail-day-${d}-exercise`}
            day={day}
            owned={home ? owned : null}
            gutter={SPLITS_GUTTER}
            onOpen={(exerciseIndex) =>
              navigation.navigate('ProgramExercise', {
                slug: day.exercises[exerciseIndex]!.slug,
                programId: program.id,
                variationId: variation.id,
                dayIndex: d,
                exerciseIndex,
              })
            }
          />
        </Part>
      ))}

      {program.benefits && program.benefits.length > 0 ? (
        <Part title="Why Choose This Split?" testID="program-detail-benefits">
          <View style={styles.benefits}>
            {program.benefits.map((benefit) => (
              <CheckLine key={benefit} text={benefit} />
            ))}
          </View>
        </Part>
      ) : null}

      {guidance.length > 0 ? (
        <Part title="Guidance" testID="program-detail-guidance">
          <View>
            {guidance.map((topic, i) => (
              <ListRow
                key={topic.topic}
                testID={`program-detail-guidance-${topic.topic}`}
                icon={topic.icon}
                title={topic.title}
                subtitle={topic.summary}
                divider={i > 0}
                onPress={() =>
                  navigation.navigate('ProgramGuidance', {
                    programId: program.id,
                    topic: topic.topic,
                  })
                }
              />
            ))}
          </View>
        </Part>
      ) : null}

      <View style={styles.end}>{useButton('end')}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  head: {
    gap: spacing.sm,
  },
  // Its one-liner, the page's first words under the name.
  tagline: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  meta: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  description: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  needs: {
    gap: spacing.xs,
  },
  need: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  needLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  week: {
    gap: spacing.xs,
  },
  weekText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  dayHead: {
    gap: 2,
  },
  dayName: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  dayLine: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  benefits: {
    gap: spacing.md,
  },
  end: {
    paddingTop: spacing.sm,
  },
});
