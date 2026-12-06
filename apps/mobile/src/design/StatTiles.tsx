import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useAppTheme } from '../theme/appThemeContext';
import { TextButton } from './Button';
import { Press } from './Press';
import { RollingNumber } from './RollingNumber';
import { Text } from './Text';
import { colors, radii, spacing, typeScale } from './theme';
import { springs } from './motion';

/** One square widget: what it is, its figure, and a quiet line on what it's against. */
export interface StatTile {
  key: string;
  /** What it is, a word or three ("Workouts", "Avg pace"). */
  label: string;
  /** The figure, already formatted ("4", "1h 20m", "100 × 8"), in mono -- or "—" with none. */
  value: string;
  /** A quieter unit after it ("kg", "steps", " of 5"). */
  unit?: string;
  /** Under the figure: what it's against or when ("3 last week", "Within your usual"). */
  note?: string | null;
  /** The one figure on a page that matters most, in the accent. */
  accent?: boolean;
  /** Across both columns, the height of one square: a hero, or a figure that needs the room. */
  wide?: boolean;
  /** Something drawn beside a wide tile's figure (a ring). */
  beside?: ReactNode;
  /** Opens what it's about; a tile that opens nothing is still. */
  onPress?: () => void;
  /** What VoiceOver says, where the label, figure and note don't read well together. */
  accessibilityLabel?: string;
  /** A tile that gives way to another in place (Overview's Top Sets): its opacity as it does. */
  fade?: Animated.Value;
  testID?: string;
}

/** How far apart each tile starts as a grid arrives, and the most any waits. */
const STEP_MS = 55;
const MOST_MS = 440;
/** Where a tile rises from as it arrives. */
const RISE = 14;
/** A pair's height: just its label, figure and note, never room left over. */
const TILE_MIN_HEIGHT = 92;
/** An even tile's one height: its label, figure and note, a line each, and its padding. */
const TILE_EVEN_HEIGHT = 104;

/**
 * Widgets (Harbir's asks, 2026-12-05: "relevant and related stats in the form of square widgets
 * ... instead of a list going down" -- then "the square widgets are super empty ... fill in the
 * pages without empty spots"): two to a row, each a quiet raised block only as tall as what it
 * holds -- its label at the top, its figure in mono with its note under it -- the pair in a row
 * always the same height. A widget alone in its row (a wide one, or an odd one out) takes the whole
 * row, its words on the left and its figure on the right, so no half-row is ever left bare.
 * `arrive`: the grid's first showing rises in, a tile at a time, its figures rolling into place
 * (Health's load-in); under Reduce Motion they're simply there.
 */
export function StatTiles({
  tiles,
  title,
  action,
  arrive = false,
  firstIndex = 0,
  even = false,
  testID,
}: {
  tiles: readonly StatTile[];
  /** A heading over the grid (title3), where the page has more than one. */
  title?: string;
  /** A link beside the heading ("All"), to what the widgets are a part of. */
  action?: { label: string; onPress: () => void; testID?: string };
  arrive?: boolean;
  /** Where this grid's tiles come in a page's arrival, so a second grid follows the first. */
  firstIndex?: number;
  /**
   * Every tile one fixed size, its label and note a line each (Overview's Top Sets, Harbir's ask,
   * 2026-12-05: "even rectangles ... that never lose their shape" as what's in them changes).
   */
  even?: boolean;
  testID?: string;
}) {
  if (tiles.length === 0) return null;
  // Rows: a wide tile alone, the rest two by two.
  const rows: StatTile[][] = [];
  for (const tile of tiles) {
    const last = rows[rows.length - 1];
    if (tile.wide || !last || last.length === 2 || last[0]!.wide) rows.push([tile]);
    else last.push(tile);
  }
  let index = firstIndex;
  return (
    <View testID={testID} style={styles.grid}>
      {title ? (
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {action ? (
            <TextButton testID={action.testID} label={action.label} onPress={action.onPress} />
          ) : null}
        </View>
      ) : null}
      {rows.map((row) => (
        <View key={row.map((tile) => tile.key).join('+')} style={styles.row}>
          {row.map((tile) => (
            <Arrive key={tile.key} index={index++} arrive={arrive} style={styles.cell}>
              {tile.fade ? (
                <Animated.View style={[styles.cell, { opacity: tile.fade }]}>
                  <Tile tile={tile} roll={arrive} alone={row.length === 1} even={even} />
                </Animated.View>
              ) : (
                <Tile tile={tile} roll={arrive} alone={row.length === 1} even={even} />
              )}
            </Arrive>
          ))}
        </View>
      ))}
    </View>
  );
}

function Tile({
  tile,
  roll,
  alone,
  even,
}: {
  tile: StatTile;
  roll: boolean;
  alone: boolean;
  even: boolean;
}) {
  // An even tile's words are a line each, so it never grows as they change.
  const lines = even ? 1 : 2;
  const accent = useAppTheme().accent.accent;
  const valueStyle = [styles.value, tile.accent && { color: accent }];
  const spoken =
    tile.accessibilityLabel ??
    [tile.label, `${tile.value}${tile.unit ? ` ${tile.unit.trim()}` : ''}`, tile.note]
      .filter(Boolean)
      .join(', ');
  const figure = (
    <View style={styles.figureRow}>
      {roll ? (
        <RollingNumber
          testID={tile.testID ? `${tile.testID}-value` : undefined}
          value={tile.value}
          style={valueStyle}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        />
      ) : (
        <Text
          testID={tile.testID ? `${tile.testID}-value` : undefined}
          style={valueStyle}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {tile.value}
        </Text>
      )}
      {tile.unit ? (
        <Text style={styles.unit} numberOfLines={1}>
          {tile.unit}
        </Text>
      ) : null}
    </View>
  );
  const note = tile.note ? (
    <Text
      testID={tile.testID ? `${tile.testID}-note` : undefined}
      style={styles.note}
      numberOfLines={lines}
    >
      {tile.note}
    </Text>
  ) : null;
  // Alone in its row with nothing drawn beside it: its words on the left, its figure on the right.
  const across = alone && !tile.beside;
  const body = across ? (
    <View style={styles.across}>
      <View style={styles.acrossWords}>
        <Text style={styles.label} numberOfLines={lines}>
          {tile.label}
        </Text>
        {note}
      </View>
      {figure}
    </View>
  ) : (
    <>
      <Text style={styles.label} numberOfLines={lines}>
        {tile.label}
      </Text>
      <View style={tile.beside ? styles.footWide : undefined}>
        <View style={styles.foot}>
          {figure}
          {note}
        </View>
        {tile.beside}
      </View>
    </>
  );
  return tile.onPress ? (
    <Press
      testID={tile.testID}
      onPress={tile.onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={[styles.tile, across && styles.tileAcross, even && styles.tileEven]}
    >
      {body}
    </Press>
  ) : (
    <View
      testID={tile.testID}
      style={[styles.tile, across && styles.tileAcross, even && styles.tileEven]}
      accessible
      accessibilityLabel={spoken}
    >
      {body}
    </View>
  );
}

/**
 * Something that rises into place the first time it shows, `index` steps after a page's first
 * (Health's load-in: its hero, then each widget in turn) -- critically damped, never bouncing.
 * Where `arrive` is false, or under Reduce Motion, it's simply there.
 */
export function Arrive({
  index,
  arrive = true,
  style,
  children,
}: {
  index: number;
  arrive?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduceMotion = useReduceMotionPreference();
  const moves = arrive && !reduceMotion;
  const shown = useRef(new Animated.Value(moves ? 0 : 1)).current;
  useEffect(() => {
    if (!moves) return undefined;
    // Critically damped: it settles, never bounces -- nothing was thrown.
    const rise = Animated.spring(shown, {
      toValue: 1,
      delay: Math.min(index * STEP_MS, MOST_MS),
      ...springs.arrive,
      useNativeDriver: true,
    });
    rise.start();
    return () => rise.stop();
    // Once, as the grid first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        style,
        moves && {
          opacity: shown.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] }) },
            { scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: spacing.sm,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  // A pair shares the row, stretched to the taller of the two.
  cell: {
    flex: 1,
  },
  tile: {
    flex: 1,
    minHeight: TILE_MIN_HEIGHT,
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceLift,
  },
  // One size whatever it holds: a label, a figure and a note, a line each.
  tileEven: {
    height: TILE_EVEN_HEIGHT,
    minHeight: 0,
  },
  tileAcross: {
    minHeight: 0,
    justifyContent: 'center',
  },
  across: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  acrossWords: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...typeScale.footnote,
    fontFamily: typeScale.label.fontFamily,
    color: colors.textSecondary,
  },
  footWide: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  foot: {
    flexShrink: 1,
    gap: 2,
  },
  figureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  value: {
    ...typeScale.figureL,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  unit: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
