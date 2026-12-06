import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { MuscleGroup } from '../exercises/muscleGroups';
import { useFigureSex } from './figureSex';
import { heatmapFor, type FigureSide } from './MuscleActivityFigure';

/**
 * Harbir's heat-map figure (the Muscles tab's -- a man's or a woman's, by the person's sex) from
 * one side, with `groups`' muscles lit in `color` over the grey body: what someone's choosing, not
 * how lately it's been trained, so no levels and nothing moving (Harbir's call, 2026-12-06 -- what
 * to prioritize shows each area on it). A picture only: the row it's in says what it is.
 */
export const HeatmapGroupsFigure = memo(function HeatmapGroupsFigure({
  groups,
  side,
  height,
  color,
  testID,
}: {
  groups: readonly MuscleGroup[];
  side: FigureSide;
  height: number;
  color: string;
  testID?: string;
}) {
  const art = heatmapFor(useFigureSex());
  if (!art) return null;
  const view = art[side];
  return (
    <View
      testID={testID}
      style={{ width: Math.round(height * view.aspect), height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <Image source={view.body} style={StyleSheet.absoluteFill} contentFit="contain" />
      {groups.map((group) => {
        const layer = view.layers[group];
        return layer ? (
          <Image
            key={group}
            testID={testID ? `${testID}-${group}` : undefined}
            source={layer}
            tintColor={color}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
          />
        ) : null;
      })}
    </View>
  );
});
