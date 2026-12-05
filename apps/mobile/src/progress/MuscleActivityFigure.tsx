import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { figureSexFor } from '../exercises/MuscleBrowseStrip';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { analyticsColors } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useProfileIfAny } from '../profile/profileContext';
import { ACTIVITY_LEVEL_LABELS, type ActivityLevel, type GroupActivity } from './muscleActivity';
import { MUSCLE_HEATMAP, TAP_CODES, type HeatmapSide } from './muscleHeatmap.generated';

export type FigureSide = 'front' | 'back';

/**
 * Each level's colour (analyticsColors): coral for Fatigued, amber for Worked, a muted teal for
 * Fresh, slate for Not Trained -- the same on every figure, a man's or a
 * woman's, and in the legend, the rows and their bars. On the figure, a muscle with no recent
 * training keeps the body's own grey (no colour, no glow -- a glow means training), unless chosen.
 */
export const LEVEL_COLORS: Record<ActivityLevel, string> = {
  recent: analyticsColors.recent,
  frequent: analyticsColors.frequent,
  less: analyticsColors.less,
  none: analyticsColors.none,
};

/** How far round a tap in a gap between muscles looks for one, in tap-map cells. */
const TAP_REACH = 2;
/** The other muscles' colour while one is chosen: still there, but quiet. */
const DIMMED = 0.3;
/** How long a period's new colours take to fade in over the old (Harbir's pick, section 4). */
const CROSS_FADE_MS = 320;
/** How long the other muscles take to ease down (or back up) as one is chosen. */
const EASE_MS = 220;

/** How strongly a group's colour shows, with `selected` the group chosen (or none). */
function strength(group: MuscleGroup, selected: MuscleGroup | null): number {
  return selected && group !== selected ? DIMMED : 1;
}

/** Harbir's figure for the person's sex, or the other's where that one isn't drawn yet. */
export function heatmapFor(sex: 'male' | 'female'): Record<FigureSide, HeatmapSide> | null {
  return MUSCLE_HEATMAP[sex] ?? MUSCLE_HEATMAP.male ?? MUSCLE_HEATMAP.female ?? null;
}

/**
 * The muscle group at a point of the figure (0-1 across and down), from its tap map: the group
 * there, or -- in a gap between muscles -- the nearest within a cell or two.
 */
export function groupAt(side: HeatmapSide, x: number, y: number): MuscleGroup | null {
  const rows = side.tapRows;
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const row = Math.floor(y * height);
  const col = Math.floor(x * width);
  const at = (r: number, c: number) =>
    r >= 0 && r < height && c >= 0 && c < width ? rows[r]![c]! : '.';
  for (let reach = 0; reach <= TAP_REACH; reach += 1) {
    for (let dr = -reach; dr <= reach; dr += 1) {
      for (let dc = -reach; dc <= reach; dc += 1) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== reach) continue;
        const code = at(row + dr, col + dc);
        if (code !== '.') return TAP_CODES[code] ?? null;
      }
    }
  }
  return null;
}

/**
 * Muscle Activity's heat map, from the front or behind: Harbir's figure (a man's or a woman's, by
 * the person's sex), the body in grey with each muscle group's muscles over it in the colour of its
 * level (LEVEL_COLORS), a soft glow round them; a group chosen stands out -- in its colour, or
 * slate if it's had no recent training -- the rest ease down, quieter; with `onSelect`, a tap on a
 * muscle chooses its group (the Muscles tab's coin has none: just for show). Turning it round plays a short turn -- narrowing and fading out, then back in from the
 * other side -- and a new period's colours cross-fade over the old ones, the body staying put
 * (Harbir's pick, section 4); none of it under Reduce Motion.
 */
export function MuscleActivityFigure({
  activity,
  side,
  selected,
  onSelect,
  height,
  testID = 'muscle-activity-figure',
}: {
  activity: readonly GroupActivity[];
  side: FigureSide;
  selected: MuscleGroup | null;
  /** A tap on a muscle chooses its group; without it the figure is just for show. */
  onSelect?: (group: MuscleGroup) => void;
  height: number;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const art = heatmapFor(figureSexFor(useProfileIfAny()?.gender));
  const levelOf = useMemo(
    () => new Map(activity.map((group) => [group.group, group.level])),
    [activity],
  );

  // The side drawn, which follows `side` once the turn is halfway.
  const [shown, setShown] = useState<FigureSide>(side);
  const turn = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (side === shown) return;
    if (reduceMotion) {
      setShown(side);
      return;
    }
    Animated.timing(turn, {
      toValue: 0,
      duration: 130,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setShown(side);
      Animated.timing(turn, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [side, shown, reduceMotion, turn]);

  // A new period's colours cross-fade over the old ones: the old layers fade out on top as the new
  // ones fade in under them, the body untouched. The levels shown, and the ones they came from.
  const [levels, setLevels] = useState<{
    from: Map<MuscleGroup, ActivityLevel> | null;
    to: Map<MuscleGroup, ActivityLevel>;
  }>({ from: null, to: levelOf });
  if (levels.to !== levelOf) setLevels({ from: reduceMotion ? null : levels.to, to: levelOf });
  const fade = useMemo(() => new Animated.Value(levels.from ? 0 : 1), [levels]);
  useEffect(() => {
    if (!levels.from) return undefined;
    const animation = Animated.timing(fade, {
      toValue: 1,
      duration: CROSS_FADE_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setLevels((now) => (now.from ? { from: null, to: now.to } : now));
    });
    return () => animation.stop();
  }, [levels, fade]);

  // A muscle chosen: the others ease down to quiet (and back up when it's let go).
  const [choice, setChoice] = useState<{ from: MuscleGroup | null; to: MuscleGroup | null }>({
    from: selected,
    to: selected,
  });
  if (choice.to !== selected)
    setChoice({ from: reduceMotion ? selected : choice.to, to: selected });
  const ease = useMemo(() => new Animated.Value(choice.from !== choice.to ? 0 : 1), [choice]);
  useEffect(() => {
    if (choice.from === choice.to) return undefined;
    const animation = Animated.timing(ease, {
      toValue: 1,
      duration: EASE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [choice, ease]);
  const shownStrength = (group: MuscleGroup) =>
    choice.from === choice.to
      ? strength(group, choice.to)
      : ease.interpolate({
          inputRange: [0, 1],
          outputRange: [strength(group, choice.from), strength(group, choice.to)],
        });

  if (!art) return null;
  const view = art[shown];
  const width = Math.round(height * view.aspect);
  const trained = activity.filter((group) => group.level !== 'none');
  const label =
    `Muscle activity from the ${shown}. ` +
    (trained.length > 0
      ? trained
          .map(
            (group) => `${MUSCLE_GROUP_LABELS[group.group]}: ${ACTIVITY_LEVEL_LABELS[group.level]}`,
          )
          .join('. ')
      : 'Nothing trained in this period.');

  // Each group's coloured muscles, by a set of levels: trained ones in their level's colour, and
  // the chosen one even untrained (slate).
  const layersFor = (of: Map<MuscleGroup, ActivityLevel>) =>
    (Object.keys(view.layers) as MuscleGroup[]).flatMap((group) => {
      const color =
        (of.get(group) ?? 'none') !== 'none' || group === selected
          ? LEVEL_COLORS[of.get(group) ?? 'none']
          : null;
      if (!color) return [];
      return [{ group, source: view.layers[group]!, color }];
    });
  const layers = layersFor(levels.to);
  const leaving = levels.from ? layersFor(levels.from) : [];
  const drawLayers = (
    list: ReturnType<typeof layersFor>,
    key: string,
    opacity: Animated.Value | Animated.AnimatedInterpolation<number>,
  ) => (
    <Animated.View
      key={key}
      testID={key === 'from' ? `${testID}-leaving` : undefined}
      style={[StyleSheet.absoluteFill, { opacity }]}
      pointerEvents="none"
    >
      {list.map(({ group, source, color }) => (
        <Animated.View
          key={group}
          testID={key === 'to' ? `${testID}-strength-${group}` : undefined}
          style={[StyleSheet.absoluteFill, { opacity: shownStrength(group) }]}
        >
          <Image
            testID={key === 'to' ? `${testID}-layer-${group}` : undefined}
            source={source}
            tintColor={color}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            transition={reduceMotion ? 0 : 200}
          />
        </Animated.View>
      ))}
    </Animated.View>
  );

  return (
    <View style={styles.wrap}>
      <Animated.View
        style={{
          opacity: turn,
          transform: [{ scaleX: turn.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }],
        }}
      >
        <Pressable
          testID={`${testID}-${shown}`}
          style={{ width, height }}
          onPress={
            onSelect
              ? (event) => {
                  const group = groupAt(
                    view,
                    event.nativeEvent.locationX / width,
                    event.nativeEvent.locationY / height,
                  );
                  if (group) onSelect(group);
                }
              : undefined
          }
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
        >
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image
              testID={`${testID}-body`}
              source={view.body}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              accessibilityElementsHidden
            />
            {/* The new colours fade in under the old as those fade out on top. */}
            {drawLayers(layers, 'to', fade)}
            {leaving.length > 0
              ? drawLayers(
                  leaving,
                  'from',
                  fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                )
              : null}
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
});
