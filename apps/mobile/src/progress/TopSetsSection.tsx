import { NO_RANGES, type RangeFor } from '../workouts/topSetRule';
import { useMemo, useState } from 'react';
import { Animated, View } from 'react-native';
import { spacing } from '../design/theme';
import { TextInput } from '../design/TextInput';
import { MuscleGroupChips } from '../exercises/MuscleGroupChips';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { fromKg, roundWeight } from '../lib/units';
import type { RootStackScreenProps } from '../navigation/types';
import type { HistoricalSetWithExercise } from '../workouts/allExerciseHistoryQueries';
import { ProgressEmptyState } from './ProgressEmptyState';
import { useSectionScroll, useSectionsInline } from './progressPage';
import { progressStyles as styles } from './progressStyles';
import { computeTopSets, type TopSetRow as TopSet } from './topSets';
import { TopSetRow } from './TopSetRow';

type Navigation = RootStackScreenProps<'ProgressOverview'>['navigation'];

interface Props {
  history: HistoricalSetWithExercise[];
  /** The person's rep ranges, which each top set is judged in (topSetRanges.ts). */
  rangeFor?: RangeFor;
  weightUnit: 'kg' | 'lb';
  accentColor: string;
  onAccentColor: string;
  navigation: Navigation;
  /** Opens a top set to fix it (EditTopSetSheet); without it, top sets can't be edited here. */
  onEdit?: (topSet: TopSet) => void;
  /**
   * Whether tapping a row opens the exercise's own Progress page -- the signed-in person's.
   * A trainer's view of a client turns it off: that page would show the trainer's own sets.
   */
  opensExercise?: boolean;
}

const ItemSeparator = () => <View style={styles.separator} />;

// One row per exercise -- its single best qualifying set (see topSets.ts),
// alphabetical by exercise name, searchable and filterable by the same
// muscle-group taxonomy the Exercise Library already uses (MuscleGroupChips,
// not a second/coarser grouping invented for this page). Exercises with no
// qualifying set never appear -- no fabricated rows.
export function TopSetsSection({
  history,
  rangeFor = NO_RANGES,
  weightUnit,
  accentColor,
  onAccentColor,
  navigation,
  onEdit,
  opensExercise = true,
}: Props) {
  const [search, setSearch] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | null>(null);

  const rows = useMemo(() => computeTopSets(history, rangeFor), [history, rangeFor]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (muscleGroup && r.muscleGroup !== muscleGroup) return false;
      if (query && !r.exerciseName.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [rows, search, muscleGroup]);
  // On Progress's page, under its title and tabs (folding the title); a trainer's view as before.
  const scroll = useSectionScroll({ paddingBottom: spacing.xxl });
  const inline = useSectionsInline();

  // One list: its title, search and muscle chips at its top, so all of it scrolls together.
  const heading = (
    <View>
      {rows.length > 0 ? (
        <>
          <View style={styles.searchWrap}>
            <TextInput
              testID="progress-topsets-search"
              placeholder="Search exercises..."
              accessibilityLabel="Search exercises"
              value={search}
              onChangeText={setSearch}
            />
          </View>
          <MuscleGroupChips
            value={muscleGroup}
            onChange={setMuscleGroup}
            includeAll
            accentColor={accentColor}
            onAccentColor={onAccentColor}
          />
          <View style={{ height: spacing.sm }} />
        </>
      ) : null}
    </View>
  );

  const empty =
    rows.length === 0 ? (
      <ProgressEmptyState
        testID="progress-topsets-empty"
        title="No top sets yet. Each exercise's best set shows here once it's logged."
        icon="trending-up"
      />
    ) : (
      <ProgressEmptyState testID="progress-topsets-no-results" title="No matching exercises" />
    );
  const row = (item: (typeof filtered)[number]) => (
    <TopSetRow
      testID={`progress-topset-row-${item.exerciseId}`}
      exerciseName={item.exerciseName}
      muscleGroupLabel={MUSCLE_GROUP_LABELS[item.muscleGroup]}
      photoUrl={item.photoUrl}
      gym={item.gym}
      grip={item.grip}
      attachment={item.attachment}
      weightDisplay={roundWeight(fromKg(item.weightKg, weightUnit))}
      reps={item.reps}
      unit={weightUnit}
      accentColor={accentColor}
      onPress={
        opensExercise
          ? () =>
              navigation.navigate('ProgressExerciseDetail', {
                exerciseId: item.exerciseId,
                exerciseName: item.exerciseName,
              })
          : undefined
      }
      onEdit={onEdit ? () => onEdit(item) : undefined}
    />
  );

  // Inside a page that scrolls itself (a trainer's view of a client): the rows in place, never a
  // list inside its scroll.
  if (inline) {
    return (
      <View testID={rows.length > 0 ? 'progress-topsets-list' : undefined}>
        {heading}
        {filtered.length === 0
          ? empty
          : filtered.map((item, index) => (
              <View key={item.exerciseId}>
                {index > 0 ? <ItemSeparator /> : null}
                {row(item)}
              </View>
            ))}
      </View>
    );
  }

  return (
    <Animated.FlatList
      keyboardDismissMode="on-drag"
      testID={rows.length > 0 ? 'progress-topsets-list' : undefined}
      style={styles.sectionFill}
      showsVerticalScrollIndicator={false}
      {...scroll}
      data={filtered}
      keyExtractor={(item) => item.exerciseId}
      ItemSeparatorComponent={ItemSeparator}
      ListHeaderComponent={heading}
      ListEmptyComponent={empty}
      renderItem={({ item }) => row(item)}
    />
  );
}
