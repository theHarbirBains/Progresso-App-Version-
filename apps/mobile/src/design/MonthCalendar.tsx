import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { haptic } from './haptics';
import { Text } from './Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from './theme';
import { addMonths, buildMonthGrid, MONTH_LABELS, WEEKDAY_LABELS } from './calendarGrid';

interface Props {
  testID?: string;
  year: number;
  month: number;
  /** Dates that get a dot beneath them -- a completed workout, a day with a
   * food log, whatever the caller's domain marks a day by. */
  markedDateKeys: Set<string>;
  /** Describes what a marked day's dot means, appended to its accessible
   * name (e.g. "workout completed", "food logged"). */
  markedDescription: string;
  /**
   * How a marked day shows: a small dot in the accent (the default), or `light` -- one of the
   * judges' lights in chalk, a day trained (Workout History, Meet Day).
   */
  markStyle?: 'dot' | 'light';
  /** Dates that get a small moon beneath them instead -- Workout History's rest days. */
  restDateKeys?: Set<string>;
  /** What a moon means, appended to its day's accessible name. */
  restDescription?: string;
  selectedDateKey: string | null;
  todayKey: string;
  accentColor: string;
  onAccentColor: string;
  onSelectDate: (dateKey: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  /**
   * The month follows the finger sideways (Workout History, Harbir's pick): let go past a third
   * of the way, or thrown, it turns to the month beside it; and the arrows slide it too.
   */
  swipeable?: boolean;
}

// "September 5" / "September 5, workout completed" / "September 5, rest day" -- a day's
// accessible name.
function describeDay(dateKey: string, description: string | null): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const label = new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
  });
  return description ? `${label}, ${description}` : label;
}

/** How far (a share of the calendar's width) a month must go, or be thrown, to turn. */
const TURN_AT = 1 / 3;
/** How long a month takes to slide the rest of the way, or in from the arrows. */
const SLIDE_MS = 220;

/** Where a throw would come to rest -- Apple's projection, as a scroll's. */
function projected(position: number, velocity: number): number {
  'worklet';
  const rate = 0.998;
  return position + ((velocity / 1000) * rate) / (1 - rate);
}

type GridProps = Pick<
  Props,
  | 'testID'
  | 'year'
  | 'month'
  | 'markedDateKeys'
  | 'markedDescription'
  | 'restDateKeys'
  | 'restDescription'
  | 'selectedDateKey'
  | 'todayKey'
  | 'accentColor'
  | 'onAccentColor'
  | 'onSelectDate'
> & { markStyle: 'dot' | 'light'; restDescription: string; width?: number; hidden?: boolean };

// One month's days: a 7-column grid of fixed-size cells, each deriving its state
// (today/selected/marked/dimmed) from plain booleans -- no per-cell wrapper beyond the one
// TouchableOpacity and its mark. Each day is named for assistive tech.
function MonthGrid({
  testID,
  year,
  month,
  markedDateKeys,
  markedDescription,
  markStyle,
  restDateKeys,
  restDescription,
  selectedDateKey,
  todayKey,
  accentColor,
  onAccentColor,
  onSelectDate,
  width,
  hidden = false,
}: GridProps) {
  const days = buildMonthGrid(year, month);
  return (
    <View
      style={[styles.grid, width ? { width } : null]}
      // A month either side of the one shown, ready to slide in: not there for VoiceOver.
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={hidden}
    >
      {days.map((day) => {
        const isToday = day.dateKey === todayKey;
        const isSelected = day.dateKey === selectedDateKey;
        const isMarked = markedDateKeys.has(day.dateKey);
        const isRest = !isMarked && day.inCurrentMonth && restDateKeys?.has(day.dateKey) === true;
        const id = hidden ? undefined : testID;

        return (
          <TouchableOpacity
            key={day.dateKey}
            testID={hidden ? undefined : `calendar-day-${day.dateKey}`}
            style={styles.dayCell}
            onPress={() => onSelectDate(day.dateKey)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={describeDay(
              day.dateKey,
              isMarked ? markedDescription : isRest ? restDescription : null,
            )}
            accessibilityState={{ selected: isSelected }}
          >
            <View
              style={[
                styles.dayCircle,
                isToday && { backgroundColor: accentColor },
                isSelected && !isToday && { borderWidth: 1, borderColor: accentColor },
              ]}
            >
              <Text
                style={[
                  styles.dayText,
                  !day.inCurrentMonth && styles.dayTextDim,
                  isToday && { color: onAccentColor, fontFamily: fonts.display },
                ]}
              >
                {day.day}
              </Text>
            </View>
            {/* Under the day: its mark (a dot in the accent, or a chalk light for a day
                trained), or a quiet moon for a rest day -- one fixed-height slot either way, so
                the rows never shift. */}
            <View style={styles.markSlot}>
              {isRest ? (
                <Feather
                  testID={id ? `${id}-rest-${day.dateKey}` : undefined}
                  name="moon"
                  size={REST_SIZE}
                  color={colors.textMuted}
                />
              ) : markStyle === 'light' ? (
                <View
                  testID={id ? `${id}-dot-${day.dateKey}` : undefined}
                  style={[styles.light, isMarked && styles.lightOn]}
                />
              ) : (
                <View
                  testID={id ? `${id}-dot-${day.dateKey}` : undefined}
                  style={[styles.dot, isMarked && { backgroundColor: accentColor, opacity: 1 }]}
                />
              )}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// A month calendar: the month's name between 44pt arrows, the weekdays, then its days. Shared by
// Workout History and Nutrition History (markedDateKeys/markedDescription are what each domain
// plugs in); nothing else here is domain-specific. `swipeable` puts the month on a sideways track
// with the months either side of it, so the next one comes in under the finger (Gesture Handler
// and Reanimated: the page's own scroll keeps the up-and-down); under Reduce Motion it still
// follows the finger, but turns without sliding.
export function MonthCalendar({
  testID,
  year,
  month,
  markedDateKeys,
  markedDescription,
  markStyle = 'dot',
  restDateKeys,
  restDescription = 'rest day',
  selectedDateKey,
  todayKey,
  accentColor,
  onAccentColor,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  swipeable = false,
}: Props) {
  const reduceMotion = useReduceMotionPreference();
  const width = useSharedValue(0);
  const x = useSharedValue(0);
  // The arrows turn the month at once; the one left behind then slides out as the new one comes in.
  const entering = useRef<1 | -1 | 0>(0);
  // The window's width, once measured: until then only the month shown is drawn.
  const [frame, setFrame] = useState(0);
  const widthRef = useRef(0);

  function turn(direction: 1 | -1) {
    haptic('selection');
    if (direction === 1) onNextMonth();
    else onPrevMonth();
  }

  function arrow(direction: 1 | -1) {
    if (swipeable && !reduceMotion && widthRef.current > 0) entering.current = direction;
    if (direction === 1) onNextMonth();
    else onPrevMonth();
  }

  // A new month shown: back on the middle of the track -- coming in from the side the arrow
  // pointed, or already there after a swipe.
  useLayoutEffect(() => {
    const direction = entering.current;
    entering.current = 0;
    if (direction === 0) {
      x.value = 0;
      return;
    }
    x.value = direction * widthRef.current;
    x.value = withTiming(0, { duration: SLIDE_MS });
  }, [year, month, x]);

  const pan = usePanGesture({
    testID: testID ? `${testID}-month-swipe` : undefined,
    enabled: swipeable,
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onUpdate: (event) => {
      'worklet';
      x.value = event.translationX;
    },
    onDeactivate: (event) => {
      'worklet';
      const end = projected(x.value, event.velocityX);
      const direction = end <= -width.value * TURN_AT ? 1 : end >= width.value * TURN_AT ? -1 : 0;
      if (direction === 0 || width.value === 0) {
        x.value = reduceMotion
          ? 0
          : withSpring(0, { stiffness: 420, damping: 38, mass: 1, velocity: event.velocityX });
        return;
      }
      if (reduceMotion) {
        scheduleOnRN(turn, direction);
        return;
      }
      x.value = withTiming(-direction * width.value, { duration: SLIDE_MS }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(turn, direction);
      });
    },
  });

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value - width.value }],
  }));

  const grid = {
    testID,
    markedDateKeys,
    markedDescription,
    markStyle,
    restDateKeys,
    restDescription,
    selectedDateKey,
    todayKey,
    accentColor,
    onAccentColor,
    onSelectDate,
  };
  const before = addMonths(year, month, -1);
  const after = addMonths(year, month, 1);

  return (
    <View testID={testID} style={styles.container}>
      <View style={styles.monthRow}>
        <TouchableOpacity
          testID="calendar-prev-month"
          style={styles.navButton}
          onPress={() => arrow(-1)}
          accessibilityLabel="Previous month"
          accessibilityRole="button"
        >
          <Feather name="chevron-left" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.monthLabel}>
          {MONTH_LABELS[month - 1]} {year}
        </Text>
        <TouchableOpacity
          testID="calendar-next-month"
          style={styles.navButton}
          onPress={() => arrow(1)}
          accessibilityLabel="Next month"
          accessibilityRole="button"
        >
          <Feather name="chevron-right" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((label) => (
          <Text key={label} style={styles.weekdayLabel}>
            {label}
          </Text>
        ))}
      </View>

      {swipeable ? (
        <View
          testID={testID ? `${testID}-track` : undefined}
          style={styles.window}
          onLayout={(event) => {
            const measured = event.nativeEvent.layout.width;
            widthRef.current = measured;
            width.value = measured;
            setFrame(measured);
          }}
        >
          <GestureDetector gesture={pan}>
            <Animated.View style={frame > 0 ? [styles.track, trackStyle] : null}>
              {frame > 0 ? <MonthGrid {...grid} {...before} width={frame} hidden /> : null}
              <MonthGrid {...grid} year={year} month={month} width={frame || undefined} />
              {frame > 0 ? <MonthGrid {...grid} {...after} width={frame} hidden /> : null}
            </Animated.View>
          </GestureDetector>
        </View>
      ) : (
        <MonthGrid {...grid} year={year} month={month} />
      )}
    </View>
  );
}

const CELL_SIZE = 36;
const REST_SIZE = 10;
const LIGHT_SIZE = 6;

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  navButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    ...typeScale.caption,
    color: colors.textMuted,
  },
  // The swipe's window onto the track of three months, the middle one shown.
  window: {
    overflow: 'hidden',
  },
  track: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  dayCircle: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    ...typeScale.callout,
    color: colors.textPrimary,
  },
  dayTextDim: {
    color: colors.textMuted,
  },
  markSlot: {
    height: REST_SIZE,
    marginTop: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    opacity: 0,
  },
  // A day trained: one of the judges' lights, chalk (Meet Day's lights); nothing otherwise.
  light: {
    width: LIGHT_SIZE,
    height: LIGHT_SIZE,
    borderRadius: LIGHT_SIZE / 2,
  },
  lightOn: {
    backgroundColor: colors.chalk,
  },
});
