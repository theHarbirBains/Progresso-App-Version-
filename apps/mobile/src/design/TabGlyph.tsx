import Svg, { Path } from 'react-native-svg';

/** Glyphs Feather doesn't have, drawn on its grid: 24pt, a 2pt round-capped stroke, no fill. */
export type TabGlyphName = 'dumbbell' | 'fork-knife';

const PATHS: Record<TabGlyphName, string[]> = {
  // Two plates either side of a short bar.
  dumbbell: ['M6.5 7.5v9', 'M17.5 7.5v9', 'M3.5 10v4', 'M20.5 10v4', 'M6.5 12h11'],
  // A fork (three tines over its handle) and a knife beside it.
  'fork-knife': ['M6 3.5v5.5a2 2 0 0 0 4 0V3.5', 'M8 11v9.5', 'M16.5 3.5c-2.2 2-2.2 7.5 0 9v8'],
};

export function TabGlyph({
  name,
  size = 24,
  color,
}: {
  name: TabGlyphName;
  size?: number;
  color: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      testID={`tab-glyph-${name}`}
    >
      {PATHS[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}
