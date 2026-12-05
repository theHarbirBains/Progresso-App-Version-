import { useId } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { mixHex, withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';

/**
 * The Trainer Workspace's own mark (Harbir's ask, 2026-12-05: "a better image for trainer
 * workspace"): a coach's whistle on its lanyard, struck into a medallion of the theme's accent --
 * lit from the top like a coin, a ring of the accent round it. Drawn, so it's sharp at the pill's
 * 30 points and the switch's 112 alike, and it follows the theme. Decoration only: whatever shows
 * it says "Trainer Workspace" in words.
 */
export function TrainerEmblem({
  size,
  accentColor,
  inkColor,
  testID,
}: {
  size: number;
  /** Defaults to the theme's accent, and its ink on the accent. */
  accentColor?: string;
  inkColor?: string;
  testID?: string;
}) {
  const theme = useAppTheme().accent;
  const accent = accentColor ?? theme.accent;
  const ink = inkColor ?? theme.onAccent;
  // Each medallion's gradients are its own: two on one screen never share an id.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const deep = mixHex(accent, '#000000', 0.42);
  const bright = mixHex(accent, '#FFFFFF', 0.22);

  return (
    <Svg
      testID={testID}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Defs>
        <LinearGradient id={`face${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={bright} />
          <Stop offset="0.55" stopColor={accent} />
          <Stop offset="1" stopColor={deep} />
        </LinearGradient>
        <RadialGradient id={`shine${id}`} cx="0.38" cy="0.22" r="0.62">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.34} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>

      {/* The ring, a hair apart from the face. */}
      <Circle cx={24} cy={24} r={23} fill="none" stroke={withAlpha(accent, 0.45)} strokeWidth={1} />
      <Circle cx={24} cy={24} r={20.5} fill={`url(#face${id})`} />
      <Circle cx={24} cy={24} r={20.5} fill={`url(#shine${id})`} />
      <Circle
        cx={24}
        cy={24}
        r={20}
        fill="none"
        stroke={withAlpha('#FFFFFF', 0.22)}
        strokeWidth={0.75}
      />

      {/* The whistle: its barrel and slot, the round chamber with the pea, the lanyard's ring. */}
      <G
        transform="translate(9.3 11.4) scale(1.2)"
        stroke={ink}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <Path d="M14 7H4a1 1 0 0 0-1 1v2.5a1 1 0 0 0 1 1h4.19A6 6 0 1 0 14 7Z" />
        <Path d="M7 7V5.5h3V7" />
        <Circle cx={19.4} cy={7.6} r={1.5} />
        <Path d="M20.6 6.5c1.2-1.6.9-3.6-.9-4.4" />
        <Circle cx={14} cy={13} r={1.6} fill={ink} stroke="none" />
      </G>
    </Svg>
  );
}
