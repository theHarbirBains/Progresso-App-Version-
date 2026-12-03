import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '../design/IconButton';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { WorkoutTimer } from './WorkoutTimer';

interface Props {
  name: string;
  /** Null before the workout has started: the clock reads 00:00 rather than ticking. */
  performedAt: string | null;
  /** Ticks only while the workout is open. */
  active: boolean;
  /** Sets done so far, warm-ups and drops not counted. */
  totalSets: number;
  /** Opt-in: a Back before the name (a group workout, which can be left and come back to). */
  onBack?: () => void;
  testID?: string;
}

/**
 * The live workout's slim bar (Meet Day, Harbir's pick over the stats card): the workout's name
 * on the left, and on the right the clock and the sets done, in mono -- one line, so the
 * exercises get the room. It pads for the status bar itself, as a header does.
 */
export function LiveWorkoutBar({ name, performedAt, active, totalSets, onBack, testID }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      style={[styles.bar, { paddingTop: insets.top + 8 }, onBack ? styles.barWithBack : null]}
    >
      {onBack ? (
        <IconButton
          testID={testID ? `${testID}-back` : undefined}
          icon="arrow-left"
          onPress={onBack}
          accessibilityLabel="Back"
          color={colors.textPrimary}
          bare
        />
      ) : null}
      <Text style={styles.barName} numberOfLines={1} accessibilityRole="header">
        {name}
      </Text>
      <View testID={testID ? `${testID}-summary` : undefined} style={styles.barFigures}>
        {performedAt ? (
          <WorkoutTimer
            testID="workout-summary-duration"
            performedAt={performedAt}
            active={active}
            style={styles.barClock}
          />
        ) : (
          <Text testID="workout-summary-duration" style={styles.barClock}>
            00:00
          </Text>
        )}
        <Text style={styles.barSets}>
          <Text testID="workout-summary-total-sets">{totalSets}</Text>
          {totalSets === 1 ? ' set' : ' sets'}
        </Text>
      </View>
    </View>
  );
}
