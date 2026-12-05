import { View } from 'react-native';
import { useAppTheme } from '../theme/appThemeContext';
import { BUILTIN_CATALOG } from './illustrations/builtinCatalog.generated';
import type { MuscleGroup } from './muscleGroups';
import { MuscleFigure } from './MuscleFigure';
import { MUSCLE_TILES } from './muscleTiles.generated';

/** How much wider than its frame the figure draws, so the body fills it edge to edge. */
const FILL = 1.1;
/** Where the figure's muscles sit, down its height: kept at the frame's middle. */
const MUSCLE_AT = 0.4;

/**
 * A built-in's own muscle group, where Harbir has a figure of it -- none for Full Body or Other,
 * and nothing for a person's own exercise (no slug).
 */
export function thumbMuscleFor(slug: string | null | undefined): MuscleGroup | null {
  const muscle = slug ? (BUILTIN_CATALOG[slug]?.muscle as MuscleGroup | undefined) : undefined;
  return muscle && MUSCLE_TILES.male[muscle] ? muscle : null;
}

/**
 * An exercise's picture in a list (Harbir's pick, 2026-12-05 -- no generated instructor anywhere):
 * his Browse by Muscle figure of its muscle group, a man's or a woman's, the muscle lit in the
 * theme's accent, filling the frame it's put in (the frame clips it: a circle or a rounded square).
 * Decoration only -- the row around it names the exercise.
 */
export function ExerciseMuscleThumb({
  muscle,
  size,
  testID,
}: {
  muscle: MuscleGroup;
  size: number;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  const aspect = MUSCLE_TILES.male[muscle]?.aspect ?? 1;
  const width = Math.round(size * FILL);
  const height = Math.round(width / aspect);
  return (
    <View testID={testID} style={{ width: size, height: size }} pointerEvents="none">
      <MuscleFigure
        group={muscle}
        accentColor={accent}
        width={width}
        height={height}
        style={{
          position: 'absolute',
          left: Math.round((size - width) / 2),
          top: Math.round(size / 2 - height * MUSCLE_AT),
        }}
      />
    </View>
  );
}
