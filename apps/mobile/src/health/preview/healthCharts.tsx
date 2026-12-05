import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '../../design/Text';
import { colors, radii, spacing, typeScale } from '../../design/theme';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';
import { withAlpha } from '../../theme/accentColor';

// Health's charts: a ring, columns, a stacked bar and a sleep-window strip -- bars and rings only,
// as Progress has no line graphs. Meet Day: an amount in chalk, and only what's now (the latest day,
// last night) in the theme's accent; nothing decorative.

/** An amount: chalk, as every bar in the app. */
export const CHALK_BAR = withAlpha(colors.chalk, 0.45);
/** A ring's or a strip's empty track. */
const TRACK = withAlpha(colors.chalk, 0.1);

/** How the shaded "your usual" eases in once the columns are drawn (Harbir's pick). */
const BAND_DELAY_MS = 120;
const BAND_FADE_MS = 420;

/** A ring filled to `progress` (0-1) in the accent on a faint track, with its middle free. */
export function Ring({
  size,
  stroke,
  progress,
  color,
  children,
  testID,
}: {
  size: number;
  stroke: number;
  progress: number;
  color: string;
  children?: ReactNode;
  testID?: string;
}) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, progress)) * circumference;
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={TRACK} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.ringMiddle]}>{children}</View>
    </View>
  );
}

/**
 * The person's usual range behind the columns, a faint chalk band that eases in once they're drawn
 * and again whenever `replay` changes (a new period) -- there at once under Reduce Motion.
 */
function UsualBand({
  bottom,
  height,
  replay,
}: {
  bottom: number;
  height: number;
  replay?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      shown.setValue(1);
      return undefined;
    }
    shown.setValue(0);
    const ease = Animated.timing(shown, {
      toValue: 1,
      delay: BAND_DELAY_MS,
      duration: BAND_FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    ease.start();
    return () => ease.stop();
  }, [reduceMotion, replay, shown]);
  return (
    <Animated.View
      testID="health-usual-band"
      pointerEvents="none"
      style={[styles.band, { bottom, height, opacity: shown }]}
    />
  );
}

/**
 * Columns, one per value: chalk, the highlighted one (usually the latest) in `color` -- the accent;
 * a faint band for the person's usual range where given. A day with nothing (null) is an empty
 * slot -- never a column of 0. Labels under, if any.
 */
export function Columns({
  values,
  labels,
  height,
  color,
  highlight,
  band,
  bandReplay,
  gap = 4,
  testID,
}: {
  values: (number | null)[];
  labels?: string[];
  height: number;
  /** The highlighted column's colour: the accent. */
  color: string;
  /** Which column is now (usually the latest); none for all in chalk. */
  highlight?: number;
  /** Their usual range, in the values' own terms. */
  band?: [number, number];
  /** Changes when the band should ease in again (a new period). */
  bandReplay?: string;
  gap?: number;
  testID?: string;
}) {
  const present = values.filter((value): value is number => value !== null);
  const top = Math.max(...present, band ? band[1] : 0) * 1.08;
  const bottom = band ? Math.min(...present, band[0]) * 0.85 : 0;
  const span = Math.max(top - bottom, 1e-6);
  const at = (value: number) => ((value - bottom) / span) * height;
  return (
    <View testID={testID}>
      <View style={[styles.columns, { height, gap }]}>
        {band ? (
          <UsualBand
            bottom={at(band[0])}
            height={Math.max(2, at(band[1]) - at(band[0]))}
            replay={bandReplay}
          />
        ) : null}
        {values.map((value, i) => (
          <View key={i} style={styles.columnSlot}>
            {value === null ? null : (
              <View
                style={[
                  styles.column,
                  {
                    height: Math.max(3, at(value)),
                    backgroundColor: i === highlight ? color : CHALK_BAR,
                  },
                ]}
              />
            )}
          </View>
        ))}
      </View>
      {labels ? (
        <View style={[styles.columnLabels, { gap }]}>
          {labels.map((label, i) => (
            <Text
              key={i}
              style={[styles.columnLabel, i === highlight && styles.columnLabelNow]}
              numberOfLines={1}
            >
              {label}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Sleep's stages in shades of chalk (Harbir's pick, 2026-12-05 -- an amount is chalk in Meet Day,
 * the accent kept for now): deep fullest, then core / light, REM, and awake the faintest.
 */
export const STAGE_COLORS: Record<'deep' | 'light' | 'rem' | 'awake', string> = {
  deep: colors.chalk,
  light: withAlpha(colors.chalk, 0.6),
  rem: withAlpha(colors.chalk, 0.35),
  awake: withAlpha(colors.chalk, 0.14),
};

/** The night's stages as the bar draws them -- only the ones its source gave. */
export function stageParts(night: {
  awakeS: number | null;
  remS: number | null;
  lightS: number | null;
  deepS: number | null;
}): { key: keyof typeof STAGE_COLORS; value: number; color: string }[] {
  return (
    [
      ['deep', night.deepS],
      ['light', night.lightS],
      ['rem', night.remS],
      ['awake', night.awakeS],
    ] as const
  )
    .filter(([, seconds]) => seconds !== null && seconds > 0)
    .map(([key, seconds]) => ({ key, value: seconds!, color: STAGE_COLORS[key] }));
}

/** A bar split into parts by share, each in its own shade -- sleep's stages. */
export function StackedBar({
  parts,
  height = 14,
  testID,
}: {
  parts: { key: string; value: number; color: string }[];
  height?: number;
  testID?: string;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0) || 1;
  return (
    <View testID={testID} style={[styles.stacked, { height, borderRadius: height / 2 }]}>
      {parts.map((part) => (
        <View key={part.key} style={{ flex: part.value / total, backgroundColor: part.color }} />
      ))}
    </View>
  );
}

/**
 * Each night as a bar from bedtime to waking on one clock -- 6 PM on the left, noon on the right --
 * so a steady routine lines up at a glance. Chalk, last night in `color` (the accent).
 */
export function SleepWindows({
  nights,
  color,
  testID,
}: {
  nights: { day: string; bed: number; wake: number }[];
  color: string;
  testID?: string;
}) {
  const hours = 18;
  return (
    <View testID={testID} style={styles.windows}>
      {nights.map((night, i) => (
        <View key={`${night.day}${i}`} style={styles.windowRow}>
          <Text style={styles.windowDay}>{night.day}</Text>
          <View style={styles.windowTrack}>
            <View
              style={[
                styles.windowBar,
                {
                  left: `${(night.bed / hours) * 100}%`,
                  width: `${((night.wake - night.bed) / hours) * 100}%`,
                  backgroundColor: i === nights.length - 1 ? color : CHALK_BAR,
                },
              ]}
            />
          </View>
        </View>
      ))}
      <View style={styles.windowAxis}>
        {['6 PM', '10 PM', '2 AM', '6 AM', '10 AM'].map((label) => (
          <Text key={label} style={styles.windowAxisLabel}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const WINDOW_DAY_WIDTH = 32;

const styles = StyleSheet.create({
  ringMiddle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  columnSlot: {
    flex: 1,
    justifyContent: 'flex-end',
    height: '100%',
  },
  column: {
    borderRadius: 2,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: withAlpha(colors.chalk, 0.07),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.chalk, 0.22),
  },
  columnLabels: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  columnLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flex: 1,
    textAlign: 'center',
  },
  columnLabelNow: {
    color: colors.textPrimary,
  },
  stacked: {
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 2,
  },
  windows: {
    gap: spacing.sm,
  },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  windowDay: {
    ...typeScale.footnote,
    color: colors.textMuted,
    width: WINDOW_DAY_WIDTH,
  },
  windowTrack: {
    flex: 1,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: TRACK,
  },
  windowBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: radii.pill,
  },
  windowAxis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginLeft: WINDOW_DAY_WIDTH + spacing.sm,
  },
  windowAxisLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
