import { Feather } from '@expo/vector-icons';
import { colors } from './theme';

/**
 * A Feather glyph as a plain mark beside a name -- a cardio activity's (its card, the live
 * workout's Cardio page, Add Cardio's heading, a feed card's cardio), a program library section's
 * or guidance topic's -- in `textSecondary`, as a Settings row's glyph is. Never in a well: Meet
 * Day has no icon-in-circle wells (Harbir's direction, and the no-AI-slop critique, 2026-12-05 --
 * this replaced `GlyphWell`, the glyph in a round well of the accent at 14%). Decorative: hidden
 * from assistive tech, which reads the name beside it.
 */
export function Glyph({
  icon,
  size = 20,
  color = colors.textSecondary,
}: {
  icon: keyof typeof Feather.glyphMap;
  size?: number;
  color?: string;
}) {
  return (
    <Feather
      name={icon}
      size={size}
      color={color}
      importantForAccessibility="no"
      accessibilityElementsHidden
    />
  );
}
