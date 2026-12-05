import { memo, useId } from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { EXERCISE_RENDERS } from './renders.generated';
import { thumbnailFor } from './exerciseArt';
import type { MuscleRegion } from './muscles';
import type { RenderedFrame, ViewBox } from './render';
import type { Gradient } from './shading';

// The illustrated instructor on screen: a drawn frame (Frame) and the small thumbnail a list row
// shows. Every frame is react-native-svg, drawn from the shapes render.ts works out, except an
// exercise's 3D renders (renders.generated.ts) where it has them. (How to Do It's three phases and
// the anatomy figure went with the old guide: every built-in is on the Exercise Guide since
// 2026-12-05.)

function GradientDef({ gradient, id }: { gradient: Gradient; id: string }) {
  const stops = gradient.stops.map(([offset, color], i) => (
    <Stop key={i} offset={offset} stopColor={color} />
  ));
  return gradient.kind === 'linear' ? (
    <LinearGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      x1={gradient.x1}
      y1={gradient.y1}
      x2={gradient.x2 ?? gradient.x1}
      y2={gradient.y2 ?? gradient.y1}
    >
      {stops}
    </LinearGradient>
  ) : (
    <RadialGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      cx={gradient.x1}
      cy={gradient.y1}
      fx={gradient.x1}
      fy={gradient.y1}
      r={gradient.r ?? 1}
    >
      {stops}
    </RadialGradient>
  );
}

export function Frame({
  frame,
  viewBox,
  width,
  height,
  prefix,
  onPressRegion,
  outlined,
  outlineColor,
}: {
  frame: RenderedFrame;
  viewBox: ViewBox;
  width: number;
  height: number;
  prefix: string;
  /** On the anatomy figure: a tap on a muscle says which (Muscle Activity). */
  onPressRegion?: (region: MuscleRegion) => void;
  /** Muscles drawn with an outline in `outlineColor` -- the ones chosen. */
  outlined?: ReadonlySet<MuscleRegion>;
  outlineColor?: string;
}) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
    >
      <Defs>
        {frame.clips.map((clip) => (
          <ClipPath key={clip.id} id={`${prefix}${clip.id}`}>
            {clip.paths.map((d, i) => (
              <Path key={i} d={d} />
            ))}
          </ClipPath>
        ))}
        {frame.shapes.map((shape, i) =>
          shape.gradient ? (
            <GradientDef key={`g${i}`} gradient={shape.gradient} id={`${prefix}g${i}`} />
          ) : null,
        )}
      </Defs>
      {frame.shapes.map((shape, i) => {
        const region = shape.region;
        const chosen = region !== undefined && outlined?.has(region) === true;
        return (
          <Path
            key={i}
            d={shape.d}
            fill={shape.gradient ? `url(#${prefix}g${i})` : shape.fill}
            stroke={chosen ? outlineColor : shape.stroke}
            strokeWidth={chosen ? 1.4 : shape.strokeWidth}
            strokeLinejoin={shape.stroke ? 'round' : undefined}
            strokeLinecap={shape.stroke ? 'round' : undefined}
            strokeDasharray={shape.dash}
            opacity={shape.opacity}
            clipPath={shape.clipId ? `url(#${prefix}${shape.clipId})` : undefined}
            onPress={
              region !== undefined && onPressRegion ? () => onPressRegion(region) : undefined
            }
          />
        );
      })}
    </Svg>
  );
}

/** A unique, SVG-safe prefix for one drawing's clip paths and gradients. */
export function usePrefix(): string {
  return `ill${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/**
 * The end position alone, fitted into a circle `size` across -- a list row's picture: the render's
 * thumbnail where there is one, else drawn flat (thumbnailFor), and only drawn again when its
 * exercise or size changes, never because the list around it did.
 */
export const ExerciseThumbnail = memo(function ExerciseThumbnail({
  slug,
  size,
  testID,
}: {
  slug: string;
  size: number;
  testID?: string;
}) {
  const prefix = usePrefix();
  const rendered = EXERCISE_RENDERS[slug];
  const scene = rendered ? null : thumbnailFor(slug);
  if (rendered) {
    // A rendered exercise shows its movement's end position, cropped to the body.
    return (
      <View testID={testID} style={{ width: size, height: size }}>
        <Image source={rendered.thumb} style={{ width: size, height: size }} contentFit="cover" />
      </View>
    );
  }
  if (!scene) return null;
  // Square the view box around the drawing so it sits centred in the circle.
  const vb = scene.viewBox;
  const side = Math.max(vb.width, vb.height);
  const square: ViewBox = {
    x: vb.x - (side - vb.width) / 2,
    y: vb.y - (side - vb.height) / 2,
    width: side,
    height: side,
  };
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <Frame frame={scene.frames[0]} viewBox={square} width={size} height={size} prefix={prefix} />
    </View>
  );
});
