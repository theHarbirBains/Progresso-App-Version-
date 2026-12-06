import { type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GlassBackground } from './GlassBackground';
import { Press } from './Press';
import { colors, radii, spacing } from './theme';
import { InsideCardContext, useInsideCard } from './insideCard';

export type CardVariant = 'surface' | 'outline';

interface Props {
  children: ReactNode;
  /** Reserved for the single most important card on a screen (e.g. Dashboard's Recent Workout). */
  hero?: boolean;
  /**
   * `surface` (default): the translucent glass card -- for content that is
   * actionable or that genuinely groups related information.
   * `outline`: the same frame with no fill, only a hairline -- for grouped
   * content that shouldn't read as a floating, raised object.
   */
  variant?: CardVariant;
  onPress?: () => void;
  /**
   * A slim colored band across the card's top edge, in the given color --
   * the one Strava-style flourish this system borrows (see DESIGN.md's Feed
   * section): a quick, glanceable "what kind of activity is this" cue.
   * Clipped to the card's own corners by its `overflow: 'hidden'`, so it
   * never needs its own radius. Optional -- most cards have none.
   */
  topAccent?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** Ignored when there's no `onPress` (a non-pressable card has nothing to announce). Defaults to "button". */
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
}

// A card inside a card is the "floating rectangles" look this design system
// exists to avoid, so a nested AppCard says so in development (never in
// tests/production -- it never changes rendering, it only points the author
// at the fix). See insideCard.ts.

let warnedNested = false;
function warnNestedCard() {
  if (warnedNested || process.env.NODE_ENV === 'test' || !__DEV__) return;
  warnedNested = true;
  console.warn(
    'AppCard rendered inside another AppCard. Group content with spacing, a divider, or a ' +
      'ListRow instead of stacking cards (see DESIGN.md, Cards).',
  );
}

/** Test seam: lets a test re-arm the once-only nested-card warning. */
export function resetNestedCardWarning() {
  warnedNested = false;
}

// The one card treatment (plus the rare hero variant) -- a glass surface
// (see GlassBackground): a translucent warm tint over the background (photo
// included), not an opaque fill. `hero` keeps its own
// accent-adjacent tint/border (surfaceHero/borderHero) so it still reads as
// "the important one", just translucent like every other card rather than a
// flat color block. Use a card where it earns its place -- something the
// user taps, or a set of facts that belong together -- not as the default
// wrapper for every block of content.
export function AppCard({
  children,
  hero,
  variant = 'surface',
  onPress,
  topAccent,
  testID,
  style,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
}: Props) {
  const nested = useInsideCard();
  if (nested) warnNestedCard();

  const outline = variant === 'outline';
  const cardStyle = [styles.card, outline && styles.outline, style];
  // The hero is Card's hero (Meet Day): the raised surface with a stronger hairline, never an amber
  // tint or edge -- amber is earned by the one action and the key number.
  const tintColor = undefined;
  const borderColor = hero ? colors.hairlineStrong : undefined;

  const content = (
    <InsideCardContext.Provider value={true}>
      {outline ? null : <GlassBackground tintColor={tintColor} borderColor={borderColor} />}
      {topAccent ? (
        <View
          testID={testID ? `${testID}-top-accent` : undefined}
          style={[styles.topAccent, { backgroundColor: topAccent }]}
        />
      ) : null}
      {children}
    </InsideCardContext.Provider>
  );

  if (onPress) {
    return (
      <Press
        testID={testID}
        style={cardStyle}
        onPress={onPress}
        accessibilityRole={accessibilityRole ?? 'button'}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
      >
        {content}
      </Press>
    );
  }

  return (
    <View testID={testID} style={cardStyle}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    // The surface radius (see theme.radii): a card holds controls, so it
    // sits above the control radius.
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    overflow: 'hidden',
  },
  outline: {
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  topAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
});
