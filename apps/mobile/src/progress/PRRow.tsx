import { Pressable, View } from 'react-native';
import { RecordMark } from '../design/RecordMark';
import { Text } from '../design/Text';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { recordValueText, type PRFeedRow } from './prFeed';
import { progressStyles as styles } from './progressStyles';
import { formatWeight, fromKg, roundWeight } from '../lib/units';
import type { RootStackParamList } from '../navigation/types';
import { formatMonthDay } from '../workouts/workoutFormat';

interface Props {
  exerciseName: string;
  /** The exercise's machine photo -- else its first letter -- and opens full-screen when tapped. */
  photoUrl?: string | null;
  /** Its gym and handle, under its name as in the Exercise Library: which machine it's on. */
  gym?: string | null;
  grip?: string | null;
  attachment?: string | null;
  weightDisplay: number;
  /** null for a true-1RM record (a 1RM isn't described by a rep count the way a rep-count PR is). */
  reps: number | null;
  unit: 'kg' | 'lb';
  /** A bodyweight or timed record's value ("25 reps", "1:30"), shown in place of the weight. */
  value?: string;
  achievedAt: string;
  /** "1RM", "N-Rep PR", "Most Reps" or "Longest" -- the record-type distinction the spec asks for, exactly as the data supports it. */
  recordType: string;
  accentColor: string;
  onPress?: () => void;
  showDivider?: boolean;
  testID?: string;
}

/**
 * One record as a row on a hairline (Meet Day) -- a rep-count PR, a true 1RM, or a most-reps /
 * longest record, all real database-maintained records: the exercise's photo (or its first
 * letter), its name, its gym and handle, what kind of record and when, and the figure in mono with
 * its record mark (PR, or 1RM) right after it. A row that opens its exercise lights on press.
 */
export function PRRow({
  exerciseName,
  photoUrl,
  gym,
  grip,
  attachment,
  weightDisplay,
  reps,
  unit,
  value,
  achievedAt,
  recordType,
  accentColor,
  onPress,
  showDivider,
  testID,
}: Props) {
  const machine = machineLine({ gym, grip, attachment });
  return (
    <Pressable
      testID={testID}
      style={({ pressed }) => [
        styles.recordRow,
        showDivider && styles.recordRowDivider,
        pressed && !!onPress && styles.rowPressed,
      ]}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {/* The exercise's own photo when it has one, so it's clear which exercise or machine the
          record is on -- tapping it opens it full-screen (the rest of the row still opens the
          exercise) -- else its first letter, as the Exercise Library shows it. */}
      <ExercisePhoto
        uri={photoUrl}
        name={exerciseName}
        size={40}
        testID={testID ? `${testID}-photo` : undefined}
      />
      <View style={styles.recordRowBody}>
        <Text style={styles.recordRowTitle} numberOfLines={2}>
          {exerciseName}
        </Text>
        {machine ? (
          <Text
            testID={testID ? `${testID}-machine` : undefined}
            style={styles.recordRowMeta}
            numberOfLines={1}
          >
            {machine}
          </Text>
        ) : null}
        <Text style={styles.recordRowMeta}>
          {recordType} · {formatMonthDay(achievedAt)}
        </Text>
      </View>
      <View style={styles.recordRowFigure}>
        <Text style={styles.recordRowValue}>
          {value ?? (
            <>
              {formatWeight(weightDisplay)}
              {unit}
              {reps !== null ? ` × ${reps}` : ''}
            </>
          )}
        </Text>
        <RecordMark
          testID={testID ? `${testID}-mark` : undefined}
          kind={recordType === '1RM' ? '1RM' : 'PR'}
          color={accentColor}
        />
      </View>
    </Pressable>
  );
}

// Only the route a record opens -- any screen's navigation satisfies it (see PRsSection's own).
type RecordNavigation = {
  navigate<RouteName extends 'ProgressExerciseDetail'>(
    screen: RouteName,
    params: RootStackParamList[RouteName],
  ): void;
};

interface FeedRowProps {
  item: PRFeedRow;
  weightUnit: 'kg' | 'lb';
  accentColor: string;
  showDivider: boolean;
  navigation: RecordNavigation;
  testID: string;
}

/**
 * A record from the PR feed (prFeed's mergeAndSortPRs) as a row -- the PRs page's and Overview's
 * Recent Milestones -- with its exercise's photo, gym and handle, opening its exercise's
 * progress. Exercise progress charts weights, so a most-reps or longest record has none to open.
 */
export function PRFeedRecordRow({
  item,
  weightUnit,
  accentColor,
  showDivider,
  navigation,
  testID,
}: FeedRowProps) {
  return (
    <PRRow
      testID={testID}
      exerciseName={item.exerciseName}
      photoUrl={item.photoUrl}
      gym={item.gym}
      grip={item.grip}
      attachment={item.attachment}
      weightDisplay={roundWeight(fromKg(item.weightKg ?? 0, weightUnit))}
      reps={item.reps}
      unit={weightUnit}
      value={recordValueText(item, weightUnit)}
      achievedAt={item.achievedAt}
      recordType={item.recordType}
      accentColor={accentColor}
      showDivider={showDivider}
      onPress={
        item.measurementType === 'weight_reps'
          ? () =>
              navigation.navigate('ProgressExerciseDetail', {
                exerciseId: item.exerciseId,
                exerciseName: item.exerciseName,
              })
          : undefined
      }
    />
  );
}
