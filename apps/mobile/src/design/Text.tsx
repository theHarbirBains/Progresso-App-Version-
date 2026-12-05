import { createContext, forwardRef, useContext, type ComponentRef } from 'react';
import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { fonts } from './theme';

// The one Text primitive for the whole app. It is a drop-in replacement for
// react-native's Text (same props, same ref) whose only job is to make sure
// every string renders in the app's faces -- React Native has no global
// default font, so without this any Text that doesn't spell out a
// fontFamily falls back to the platform system font.
//
// Resolution rules, in order:
//   1. A style that already names a fontFamily is left alone (the mono
//      readouts, the typeScale tokens -- the display ones in Barlow
//      Condensed -- anything explicit).
//   2. Otherwise the style's `fontWeight` picks the matching Barlow face (see
//      WEIGHT_FAMILY) and the `fontWeight` itself is dropped -- with a custom
//      family, keeping it would ask the OS to synthesize bold on top of a face
//      that is already bold. A bold weight stays Barlow, never Condensed, so
//      emphasis inside a sentence doesn't change face.
//   3. No family and no weight means body text: Barlow Regular.
//
// A Text nested inside another Text with neither a family nor a weight of
// its own is left completely alone, so it keeps inheriting its parent's face
// instead of being reset to Regular (e.g. an unstyled span inside a bold
// sentence stays bold).

const WEIGHT_FAMILY: Record<string, string> = {
  '100': fonts.body,
  '200': fonts.body,
  '300': fonts.body,
  '400': fonts.body,
  normal: fonts.body,
  '500': fonts.displayMedium,
  '600': fonts.semibold,
  '700': fonts.bold,
  bold: fonts.bold,
  '800': fonts.bold,
  '900': fonts.bold,
};

const NestedTextContext = createContext(false);

/**
 * How far each face grows with iPhone's text size (Dynamic Type). Reading text -- Barlow, rows,
 * sentences -- grows all the way, as the person asked. The display face (Barlow Condensed: titles,
 * names, scoreboard lettering) and the mono figures sit in tight layouts -- stat strips, rows of
 * figures, cards -- so they grow to half as big again and no further, where they'd otherwise
 * clip or overlap at the largest accessibility sizes. A Text that says its own
 * `maxFontSizeMultiplier` (or `allowFontScaling={false}`, the share card's fixed canvas) keeps it.
 */
export const DISPLAY_TEXT_MAX_SCALE = 1.5;
const CAPPED_FACES: ReadonlySet<string> = new Set([
  fonts.display,
  fonts.displayHeavy,
  fonts.displaySemibold,
  fonts.mono,
  fonts.monoBold,
]);

/** The cap for a resolved style's face: none for reading text. */
export function maxScaleFor(style: TextProps['style']): number | undefined {
  const family = (StyleSheet.flatten(style) as TextStyle | undefined)?.fontFamily;
  return family && CAPPED_FACES.has(family) ? DISPLAY_TEXT_MAX_SCALE : undefined;
}

/** Exported for tests and for the rare non-`Text` consumer (e.g. a TextInput) that needs the same resolution. */
export function resolveTextStyle(style: TextProps['style'], nested = false): TextProps['style'] {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) return style;

  const weight = flat.fontWeight === undefined ? undefined : String(flat.fontWeight);
  if (nested && weight === undefined) return style;

  const family = weight === undefined ? fonts.body : (WEIGHT_FAMILY[weight] ?? fonts.body);
  // The caller's style is passed through untouched (its array shape included)
  // with one override appended: the resolved family, and an explicit
  // `fontWeight: undefined` -- a later `undefined` wins in RN's style
  // flattening, so the weight is dropped without rewriting the caller's own
  // style objects.
  const override: TextStyle = { fontFamily: family, fontWeight: undefined };
  return Array.isArray(style) ? [...style, override] : [style, override];
}

export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text(
  { style, children, maxFontSizeMultiplier, ...rest },
  ref,
) {
  const nested = useContext(NestedTextContext);
  const resolved = resolveTextStyle(style, nested);
  // A span inside another Text grows with its parent, so only the outermost one says how far.
  const maxScale = maxFontSizeMultiplier ?? (nested ? undefined : maxScaleFor(resolved));
  return (
    <NestedTextContext.Provider value={true}>
      <RNText ref={ref} style={resolved} maxFontSizeMultiplier={maxScale} {...rest}>
        {children}
      </RNText>
    </NestedTextContext.Provider>
  );
});

/**
 * Balanced headlines: a heading or a short message that wraps never leaves one word alone on its
 * last line -- iOS's push-out line breaking (UIKit's own for headings) and Android's balanced
 * breaking. Spread on a heading's Text; a one-line title doesn't need it.
 */
export const balancedLines = {
  lineBreakStrategyIOS: 'push-out',
  textBreakStrategy: 'balanced',
} as const;
