import type { ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { withAlpha } from '../theme/accentColor';
import { Press } from './Press';
import { colors, radii, spacing, widgetFillAlpha } from './theme';
import { InsideCardContext } from './insideCard';

interface Props {
  children: ReactNode;
  /**
   * The one hero card on a screen (e.g. Feed's Next Workout): the warm hero
   * fill (`colors.surfaceHero`) with its warmer edge (`colors.borderHero`),
   * AppCard's hero treatment, so it stands out from every other card on the
   * plain background. Pair with light text inside and a `colors.heroAction`
   * button (the caller's job, same as AppCard's hero convention).
   */
  hero?: boolean;
  onPress?: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** Ignored when there's no `onPress`. Defaults to "button". */
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  /**
   * False for a tappable card holding buttons of its own: as one accessible element it would fold
   * them in, out of VoiceOver's reach. Its content then opens it (a tap on any of it still does).
   */
  accessible?: boolean;
}

// The redesign's card: a flat surface -- no blur, no glow -- raised above
// the page by being a visibly lighter fill (`colors.surfaceRaised`) than the
// near-black background, the same way elevation reads in a dark OS theme.
// The fill is translucent (`widgetFillAlpha`) over the plain background. A
// faint warm hairline traces its edge,
// drawn as an absolutely positioned layer so it never changes the card's
// size or where its content sits. Bigger, softer corners than AppCard.
export function Card({
  children,
  hero,
  onPress,
  testID,
  style,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
  accessible,
}: Props) {
  const cardStyle = [styles.card, hero ? styles.heroSurface : styles.surface, style];
  const content = (
    <InsideCardContext.Provider value={true}>
      {children}
      {/* Drawn last, so nothing inside the card can cover its edge. */}
      <View
        testID={testID ? `${testID}-edge` : undefined}
        style={[styles.layer, styles.edge, hero && styles.heroEdge]}
        pointerEvents="none"
      />
    </InsideCardContext.Provider>
  );

  if (onPress) {
    return (
      <Press
        testID={testID}
        style={cardStyle}
        onPress={onPress}
        accessible={accessible}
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
    borderRadius: radii.lg,
    // Apple's continuous corner (a squircle) on every rounded rectangle -- cards, sheets, fields,
    // buttons, tiles -- never on a circle or a pill, which keep true round ends; ignored off iOS.
    borderCurve: 'continuous',
    padding: spacing.lg,
    overflow: 'hidden',
  },
  surface: {
    backgroundColor: withAlpha(colors.surfaceRaised, widgetFillAlpha),
  },
  // The one hero a screen may have (Meet Day): the raised surface, solid, a hairline at its edge.
  heroSurface: {
    backgroundColor: colors.surface,
  },
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  edge: {
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
  },
  heroEdge: {
    borderColor: colors.hairline,
  },
});
