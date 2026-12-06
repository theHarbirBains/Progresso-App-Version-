import { Feather } from '@expo/vector-icons';
import { View } from 'react-native';
import { EmptyState } from '../design/EmptyState';
import { Part } from '../design/Part';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors } from '../design/theme';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import type { ExerciseBest } from '../lib/api';
import { personProfileStyles as styles } from './personProfileStyles';
import { setText } from './setText';
import { Press } from '../design/Press';

/** Past this many exercises, the PRs tab offers a search. */
const LIFT_SEARCH_FROM = 6;

/**
 * A profile's PRs tab list (PersonProfilePage): every exercise they've done, the most-done first,
 * each with its best set and opening its top sets and records -- searchable once there are more
 * than a few. With none, an empty state, unless `quietWhenEmpty` (your full records below say so).
 */
export function ProfileLifts({
  exercises,
  isSelf,
  first,
  query,
  onQueryChange,
  weightUnit,
  quietWhenEmpty,
  onOpen,
}: {
  exercises: ExerciseBest[];
  isSelf: boolean;
  /** The first part on the tab (no display case above it). */
  first: boolean;
  /** The search, kept by the page so it stays as tabs are switched. */
  query: string;
  onQueryChange: (query: string) => void;
  weightUnit: 'kg' | 'lb';
  quietWhenEmpty: boolean;
  onOpen: (lift: ExerciseBest) => void;
}) {
  if (exercises.length === 0) {
    return quietWhenEmpty ? null : (
      <EmptyState
        testID="person-profile-no-lifts"
        title="No lifts yet"
        description={`${isSelf ? 'Your' : 'Their'} best set on each exercise shows here.`}
      />
    );
  }
  const typed = query.trim().toLowerCase();
  const shown = typed
    ? exercises.filter((lift) =>
        [lift.exerciseName, machineLine(lift)].some((text) => text?.toLowerCase().includes(typed)),
      )
    : exercises;
  return (
    <Part testID="person-profile-lifts" title="Every Exercise" first={first}>
      {exercises.length > LIFT_SEARCH_FROM ? (
        <View style={styles.liftSearch}>
          <TextInput
            testID="person-profile-lift-search"
            placeholder="Search exercises"
            accessibilityLabel="Search exercises"
            value={query}
            onChangeText={onQueryChange}
            autoCapitalize="none"
            leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
          />
        </View>
      ) : null}
      {shown.length === 0 ? (
        <Text testID="person-profile-lift-none" style={styles.liftNone}>
          No exercise matches &quot;{query.trim()}&quot;.
        </Text>
      ) : null}
      {shown.map((lift, index) => {
        const machine = machineLine(
          lift,
          `${lift.workouts} ${lift.workouts === 1 ? 'workout' : 'workouts'}`,
        );
        const best = setText(lift, lift.measurementType, weightUnit);
        return (
          <Press
            lit
            key={lift.exerciseId}
            testID={`person-profile-lift-${lift.exerciseId}`}
            style={[styles.lift, index > 0 && styles.liftDivider]}
            onPress={() => onOpen(lift)}
            accessibilityRole="button"
            accessibilityLabel={`${lift.exerciseName}, best ${best}. See every top set and record`}
          >
            <ExercisePhoto
              testID={`person-profile-lift-${lift.exerciseId}-photo`}
              uri={lift.photoUrl}
              name={lift.exerciseName}
              size={40}
            />
            <View style={styles.liftText}>
              <Text style={styles.liftName} numberOfLines={1}>
                {lift.exerciseName}
              </Text>
              {machine ? (
                <Text style={styles.liftMachine} numberOfLines={1}>
                  {machine}
                </Text>
              ) : null}
            </View>
            <Text style={styles.liftValue}>{best}</Text>
            <Feather name="chevron-right" size={16} color={colors.textMuted} />
          </Press>
        );
      })}
    </Part>
  );
}
