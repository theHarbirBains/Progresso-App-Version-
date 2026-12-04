import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { rankForPoints, type Tier, type TierId } from '../achievements/ranks';
import { fonts } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/**
 * The rank frames (Harbir's rewards, 2026-12-03 -- his picks from the Rank Frames preview: "i like
 * all the designs"): one original frame for each rank, more elaborate as it climbs, worn round a
 * person's picture wherever it shows. It follows the highest rank they've reached (rank_peaks), so
 * it stays once reached; someone hiding their rank shows no frame (the API leaves their peak out).
 *
 * Drawn on a 200 x 200 grid, the picture a circle of radius 62.5 at its middle -- so a frame's box
 * holds the picture at PICTURE_SHARE of its width. Each frame is two layers: what sits behind the
 * picture (Vanguard's shield) and what sits over it.
 */
export const PICTURE_SHARE = 0.625;

type Layer = 'back' | 'front';

/** A colour part way to another (t from 0 to 1). */
function mix(a: string, b: string, t: number): string {
  const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const x = parts(a);
  const y = parts(b);
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i] - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** The point at radius r and angle d (degrees, clockwise from 3 o'clock) round the middle. */
function at(r: number, d: number): [number, number] {
  const a = (d * Math.PI) / 180;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
}

const f = (n: number) => n.toFixed(1);

interface Ink {
  /** The tier's colour. */
  c: string;
  /** Its deep shade. */
  d: string;
  /** The metal: a gradient from light through the colour to a darker one. */
  g: string;
  /** Its light. */
  l: string;
}

function ring(key: string, r: number, width: number, stroke: string) {
  return (
    <Circle key={key} cx={100} cy={100} r={r} fill="none" stroke={stroke} strokeWidth={width} />
  );
}

function gem(key: string, x: number, y: number, s: number, fill: string, shine: string) {
  return (
    <G key={key}>
      <Path
        d={`M${x} ${y - s}L${x + s * 0.75} ${y}L${x} ${y + s}L${x - s * 0.75} ${y}Z`}
        fill={fill}
      />
      <Path
        d={`M${x} ${y - s}L${x + s * 0.75} ${y}L${x} ${y - s * 0.1}Z`}
        fill={shine}
        opacity={0.7}
      />
    </G>
  );
}

function leaf(key: string, r: number, d: number, fill: string, flip: boolean) {
  const [x, y] = at(r, d);
  return (
    <Ellipse
      key={key}
      cx={f(x)}
      cy={f(y)}
      rx={8}
      ry={3.4}
      fill={fill}
      transform={`rotate(${d + (flip ? -60 : 60)} ${f(x)} ${f(y)})`}
    />
  );
}

const range = <T,>(n: number, make: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => make(i));

/** Each rank's frame, as the preview drew it. */
const ART: Record<TierId, (ink: Ink, layer: Layer) => ReactNode[]> = {
  bronze: ({ d, g, l }, layer) =>
    layer === 'back'
      ? []
      : [
          ring('band', 68, 7, g),
          ring('edge', 63.5, 1.6, d),
          ...range(4, (i) => {
            const [x, y] = at(68, 45 + i * 90);
            return (
              <G key={`stud${i}`}>
                <Circle cx={f(x)} cy={f(y)} r={3.4} fill={d} />
                <Circle cx={f(x - 0.8)} cy={f(y - 0.8)} r={1.5} fill={l} />
              </G>
            );
          }),
        ],
  silver: ({ c, d, g }, layer) =>
    layer === 'back'
      ? []
      : [
          ring('outer', 73, 2.5, c),
          ring('band', 67, 6, g),
          ...range(12, (i) => {
            const [x1, y1] = at(71, i * 30);
            const [x2, y2] = at(77, i * 30);
            return (
              <Line
                key={`tick${i}`}
                x1={f(x1)}
                y1={f(y1)}
                x2={f(x2)}
                y2={f(y2)}
                stroke={c}
                strokeWidth={2}
              />
            );
          }),
          <Path
            key="point"
            d="M86 166L100 182L114 166L100 174Z"
            fill={g}
            stroke={d}
            strokeWidth={1}
          />,
        ],
  gold: ({ c, d, g, l }, layer) =>
    layer === 'back'
      ? []
      : [
          ...range(7, (i) => leaf(`right${i}`, 81, 100 + i * 12, i % 2 ? c : l, false)),
          ...range(7, (i) => leaf(`left${i}`, 81, 80 - i * 12, i % 2 ? c : l, true)),
          ring('band', 68, 7, g),
          ring('edge', 63.5, 1.6, d),
          <Path
            key="star"
            d="M100 14l4.7 9.6 10.6 1.5-7.7 7.4 1.8 10.5-9.4-5-9.4 5 1.8-10.5-7.7-7.4 10.6-1.5z"
            fill={g}
            stroke={d}
            strokeWidth={1}
          />,
        ],
  platinum: ({ c, g, l }, layer) => {
    if (layer === 'back') return [];
    const octagon = range(8, (i) =>
      at(76, 22.5 + i * 45)
        .map(f)
        .join(','),
    ).join(' ');
    return [
      <Path
        key="wings"
        d="M38 82Q20 92 24 114Q34 102 46 100Z M36 96Q22 108 30 128Q38 114 48 110Z M162 82Q180 92 176 114Q166 102 154 100Z M164 96Q178 108 170 128Q162 114 152 110Z"
        fill={c}
        opacity={0.85}
      />,
      <Polygon
        key="octagon"
        points={octagon}
        fill="none"
        stroke={g}
        strokeWidth={5}
        strokeLinejoin="round"
      />,
      ring('edge', 66, 2.2, l),
      ...[0, 90, 180, 270].map((a) => {
        const [x, y] = at(77, a - 90);
        return gem(`gem${a}`, x, y, 6.5, g, l);
      }),
    ];
  },
  diamond: ({ g, l }, layer) => {
    if (layer === 'back') return [];
    const shard = (deg: number, len: number, w: number) => {
      const [a, b] = at(70, deg - w);
      const [e, h] = at(70 + len, deg);
      const [k, m] = at(70, deg + w);
      const [n, o] = at(70 + len * 0.45, deg + w * 0.6);
      return (
        <G key={`shard${deg}`}>
          <Path d={`M${f(a)} ${f(b)}L${f(e)} ${f(h)}L${f(k)} ${f(m)}Z`} fill={g} />
          <Path d={`M${f(a)} ${f(b)}L${f(e)} ${f(h)}L${f(n)} ${f(o)}Z`} fill={l} opacity={0.55} />
        </G>
      );
    };
    return [
      ...(
        [
          [-125, 16, 7],
          [-108, 22, 6],
          [-72, 22, 6],
          [-55, 16, 7],
          [200, 14, 6],
          [-20, 14, 6],
          [150, 12, 6],
          [30, 12, 6],
        ] as const
      ).map(([deg, len, w]) => shard(deg, len, w)),
      ring('band', 68, 5.5, g),
      ring('edge', 63.5, 1.4, l),
      gem('crown', 100, 22, 11, g, '#ffffff'),
    ];
  },
  vanguard: ({ c, d, g, l }, layer) =>
    layer === 'back'
      ? [
          // The shield stands behind the picture.
          <Path
            key="shield"
            d="M100 10L168 30V96Q168 152 100 190Q32 152 32 96V30Z"
            fill={d}
            stroke={c}
            strokeWidth={3}
            strokeLinejoin="round"
          />,
        ]
      : [
          ...range(3, (i) => (
            <G key={`chevron${i}`}>
              <Path
                d={`M${30 - i * 8} ${88 + i * 14}L${16 - i * 8} ${100 + i * 14}L${30 - i * 8} ${112 + i * 14}`}
                fill="none"
                stroke={c}
                strokeWidth={3.5}
              />
              <Path
                d={`M${170 + i * 8} ${88 + i * 14}L${184 + i * 8} ${100 + i * 14}L${170 + i * 8} ${112 + i * 14}`}
                fill="none"
                stroke={c}
                strokeWidth={3.5}
              />
            </G>
          )),
          ring('band', 68, 7, g),
          ring('edge', 63.5, 1.6, l),
          <Path
            key="banner"
            d="M56 160H144L136 172L144 184H56L64 172Z"
            fill={g}
            stroke={d}
            strokeWidth={1.5}
          />,
          <SvgText
            key="name"
            x={100}
            y={176.5}
            textAnchor="middle"
            fontFamily={fonts.display}
            fontSize={11}
            fill={d}
            letterSpacing={1.5}
          >
            VANGUARD
          </SvgText>,
        ],
  titan: ({ c, d, g, l }, layer) =>
    layer === 'back'
      ? []
      : [
          ...range(16, (i) => {
            const a = i * 22.5;
            const [x1, y1] = at(70, a - 5);
            const [x2, y2] = at(84, a - 3);
            const [x3, y3] = at(84, a + 3);
            const [x4, y4] = at(70, a + 5);
            return (
              <Path
                key={`tooth${i}`}
                d={`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}L${f(x4)} ${f(y4)}Z`}
                fill={i % 2 ? d : c}
              />
            );
          }),
          <Path
            key="horns"
            d="M48 52Q30 22 52 6Q46 30 64 42Z M152 52Q170 22 148 6Q154 30 136 42Z"
            fill={g}
            stroke={d}
            strokeWidth={1.5}
          />,
          ring('band', 68, 9, g),
          ring('edge', 62.5, 1.6, l),
          <Path key="base" d="M78 166H122L114 186H86Z" fill={g} stroke={d} strokeWidth={1.5} />,
          gem('gem', 100, 175, 6, l, '#ffffff'),
        ],
  sovereign: ({ c, d, g, l }, layer) =>
    layer === 'back'
      ? []
      : [
          <Path
            key="scrolls"
            d="M30 112Q14 100 22 82Q30 70 40 80Q32 84 34 94Q38 106 30 112Z M170 112Q186 100 178 82Q170 70 160 80Q168 84 166 94Q162 106 170 112Z"
            fill={c}
          />,
          ...range(28, (i) => {
            const [x, y] = at(75.5, (i * 360) / 28);
            return <Circle key={`pearl${i}`} cx={f(x)} cy={f(y)} r={1.9} fill={l} />;
          }),
          ring('band', 68, 6.5, g),
          ring('edge', 63.5, 1.5, l),
          <Path
            key="crown"
            d="M70 38L66 12L82 26L100 4L118 26L134 12L130 38Z"
            fill={g}
            stroke={d}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />,
          gem('crownGem', 100, 24, 5.5, '#ffffff', l),
          gem('crownLeft', 76, 26, 3.5, l, '#ffffff'),
          gem('crownRight', 124, 26, 3.5, l, '#ffffff'),
          gem('base', 100, 175, 7, g, '#ffffff'),
        ],
  legacy: ({ c, g, l }, layer) => {
    if (layer === 'back') return [];
    const wing = (s: 1 | -1) =>
      range(5, (i) => {
        const y = 74 + i * 13;
        const len = 56 - i * 8;
        const x = (n: number) => 100 + s * n;
        return (
          <Path
            key={`feather${s}${i}`}
            d={`M${x(66)} ${y}Q${x(66 + len)} ${y - 14 - i * 2} ${x(72 + len)} ${y + 4}Q${x(66 + len * 0.6)} ${y + 6} ${x(64)} ${y + 9}Z`}
            fill={i % 2 ? c : l}
            opacity={0.95 - i * 0.08}
          />
        );
      });
    return [
      ...wing(-1),
      ...wing(1),
      <Ellipse key="halo" cx={100} cy={22} rx={34} ry={8} fill="none" stroke={l} strokeWidth={3} />,
      <Ellipse
        key="haloShine"
        cx={100}
        cy={22}
        rx={34}
        ry={8}
        fill="none"
        stroke={g}
        strokeWidth={1.2}
        opacity={0.8}
      />,
      ring('band', 68, 7, g),
      ring('edge', 63.5, 1.6, '#ffffff'),
      gem('base', 100, 172, 9, g, '#ffffff'),
      gem('baseLeft', 84, 168, 4, l, '#ffffff'),
      gem('baseRight', 116, 168, 4, l, '#ffffff'),
    ];
  },
};

/** One layer of a tier's frame, filling a box of `size`. Decoration only: VoiceOver skips it. */
function FrameLayer({
  tier,
  layer,
  size,
  style,
}: {
  tier: Tier;
  layer: Layer;
  size: number;
  style?: Animated.WithAnimatedValue<ViewStyle>;
}) {
  const c = tier.palette.primary;
  const d = tier.palette.deep;
  const l = mix(c, '#ffffff', 0.55);
  const shapes = ART[tier.id]({ c, d, g: 'url(#metal)', l }, layer);
  if (shapes.length === 0) return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <LinearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={l} />
            <Stop offset="0.5" stopColor={c} />
            <Stop offset="1" stopColor={mix(c, d, 0.6)} />
          </LinearGradient>
        </Defs>
        {shapes}
      </Svg>
    </Animated.View>
  );
}

interface Props {
  /** The most lifetime AP they've had (rank_peaks) -- absent or null: no frame, just the picture. */
  peak?: number | null;
  /** The frame's box. */
  size: number;
  /**
   * The picture's own size as the call site draws it (its circle, fallback and all) -- scaled to
   * sit inside the frame. The box's own size by default: a list keeps its layout, the picture
   * smaller within its frame (the preview's 44pt row); a profile gives a bigger box instead.
   */
  pictureSize?: number;
  /** The frame settles in round the picture as it first shows (a profile's header); under Reduce
   * Motion it's simply there. */
  entrance?: boolean;
  children: ReactNode;
  testID?: string;
}

/** A picture in the frame of the highest rank its person has reached -- or just the picture. */
export function RankFramed({
  peak,
  size,
  pictureSize = size,
  entrance = false,
  children,
  testID,
}: Props) {
  const reduceMotion = useReduceMotionPreference();
  const settles = entrance && !reduceMotion;
  const appear = useRef(new Animated.Value(settles ? 0 : 1)).current;
  const framed = peak !== undefined && peak !== null;
  useEffect(() => {
    if (!settles || !framed) return;
    // Critically damped, as the press springs: no overshoot round a still picture.
    Animated.spring(appear, {
      toValue: 1,
      stiffness: 190,
      damping: 28,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [appear, settles, framed]);

  if (!framed) return <>{children}</>;
  const tier = rankForPoints(peak).tier;
  const scale = (size * PICTURE_SHARE) / pictureSize;
  const layerStyle = settles
    ? {
        opacity: appear,
        transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
      }
    : undefined;
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <FrameLayer tier={tier} layer="back" size={size} style={layerStyle} />
      <View style={[StyleSheet.absoluteFill, styles.middle]}>
        <View
          testID={testID ? `${testID}-${tier.id}` : undefined}
          style={scale === 1 ? undefined : { transform: [{ scale }] }}
        >
          {children}
        </View>
      </View>
      <FrameLayer tier={tier} layer="front" size={size} style={layerStyle} />
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
});
