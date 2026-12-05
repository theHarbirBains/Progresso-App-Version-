import { createRef } from 'react';
import { StyleSheet, Text as RNText } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { DISPLAY_TEXT_MAX_SCALE, Text, resolveTextStyle } from './Text';
import { fonts, typeScale } from './theme';

function styleOf(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;
}

describe('Text', () => {
  it('renders body text in Barlow Regular when no family or weight is given', () => {
    render(<Text testID="t">Hello</Text>);

    expect(styleOf('t').fontFamily).toBe(fonts.body);
  });

  it.each([
    ['400', fonts.body],
    ['normal', fonts.body],
    ['500', fonts.displayMedium],
    ['600', fonts.semibold],
    ['700', fonts.bold],
    ['bold', fonts.bold],
    ['800', fonts.bold],
    ['900', fonts.bold],
  ] as const)('maps fontWeight %s to the matching Barlow face', (weight, family) => {
    render(
      <Text testID="t" style={{ fontWeight: weight, fontSize: 14 }}>
        Hello
      </Text>,
    );

    const style = styleOf('t');
    expect(style.fontFamily).toBe(family);
    expect(style.fontSize).toBe(14);
  });

  it('drops fontWeight once a family is chosen, so the OS never synthesizes bold on top of a bold face', () => {
    render(
      <Text testID="t" style={{ fontWeight: '700' }}>
        Hello
      </Text>,
    );

    expect(styleOf('t').fontWeight).toBeUndefined();
  });

  it('leaves an explicit fontFamily completely alone (mono readouts, type tokens)', () => {
    render(
      <Text testID="t" style={{ fontFamily: fonts.monoBold, fontWeight: '700' }}>
        42
      </Text>,
    );

    const style = styleOf('t');
    expect(style.fontFamily).toBe(fonts.monoBold);
    expect(style.fontWeight).toBe('700');
  });

  it('keeps the caller style array intact, appending only its override', () => {
    const a = { color: '#fff' };
    const b = { fontSize: 20 };

    const resolved = resolveTextStyle([a, b]) as unknown[];

    expect(resolved.slice(0, 2)).toEqual([a, b]);
    expect(resolved).toHaveLength(3);
  });

  it('does not reset a nested, unstyled Text to Regular -- it keeps inheriting its parent face', () => {
    render(
      <Text testID="parent" style={{ fontWeight: '700' }}>
        Bold sentence <Text testID="child">span</Text>
      </Text>,
    );

    expect(styleOf('parent').fontFamily).toBe(fonts.bold);
    // No family forced on the child: RN inherits the parent's face.
    expect(screen.getByTestId('child').props.style).toBeUndefined();
  });

  it('still resolves a nested Text that sets its own weight', () => {
    render(
      <Text testID="parent">
        Regular{' '}
        <Text testID="child" style={{ fontWeight: '700' }}>
          bold
        </Text>
      </Text>,
    );

    expect(styleOf('child').fontFamily).toBe(fonts.bold);
  });

  it('forwards props and the ref to the underlying react-native Text', () => {
    const ref = createRef<React.ComponentRef<typeof RNText>>();

    render(
      <Text ref={ref} testID="t" numberOfLines={1} accessibilityRole="header">
        Title
      </Text>,
    );

    expect(ref.current).toBeTruthy();
    expect(screen.getByTestId('t').props.numberOfLines).toBe(1);
    expect(screen.getByTestId('t').props.accessibilityRole).toBe('header');
    expect(screen.getByText('Title')).toBeTruthy();
  });
});

describe('type scale', () => {
  it('gives every token an explicit font family, so no text can fall back to the system font', () => {
    for (const [name, token] of Object.entries(typeScale)) {
      expect({ name, family: token.fontFamily }).toEqual({
        name,
        family: expect.any(String),
      });
    }
  });

  it('uses JetBrains Mono only for the numeric readout tokens', () => {
    const mono = Object.entries(typeScale)
      .filter(([, token]) => token.fontFamily.startsWith('JetBrainsMono'))
      .map(([name]) => name)
      .sort();

    expect(mono).toEqual([
      'figureHero',
      'figureL',
      'figureM',
      'figureS',
      'statLarge',
      'statMedium',
      'statSmall',
    ]);
  });

  it('gives every one of the new scale its line height, and sets titles and names in Barlow Condensed', () => {
    for (const name of [
      'largeTitle',
      'title1',
      'title2',
      'title3',
      'headline',
      'reading',
      'buttonLabel',
      'subhead',
      'footnote',
      'figureHero',
      'figureL',
      'figureM',
      'figureS',
    ] as const) {
      expect({ name, lineHeight: typeScale[name].lineHeight }).toEqual({
        name,
        lineHeight: expect.any(Number),
      });
    }
    for (const name of ['largeTitle', 'title1', 'title2', 'title3', 'headline'] as const) {
      expect(typeScale[name].fontFamily).toMatch(/^BarlowCondensed_/);
    }
  });
});

describe('Text in every theme', () => {
  it('sets titles in Barlow Condensed and bold text in Barlow Bold, whatever the theme -- a theme is only an accent', () => {
    render(
      <>
        <Text testID="title" style={typeScale.screenTitle}>
          Title
        </Text>
        <Text testID="bold" style={{ fontWeight: '700' }}>
          Bold
        </Text>
      </>,
    );
    const fontOf = (testID: string) =>
      StyleSheet.flatten(screen.getByTestId(testID).props.style).fontFamily;
    expect(fontOf('title')).toBe(fonts.displayHeavy);
    expect(fontOf('bold')).toBe(fonts.bold);
  });

  it('never changes a face named for itself', () => {
    expect(
      StyleSheet.flatten(resolveTextStyle({ fontFamily: 'Fraunces_700Bold' }))?.fontFamily,
    ).toBe('Fraunces_700Bold');
  });
});

describe("Text and iPhone's text size (Dynamic Type)", () => {
  it('lets reading text grow all the way, and titles and figures to half as big again', () => {
    render(
      <>
        <Text testID="reading" style={{ fontSize: 15 }}>
          Sentence
        </Text>
        <Text testID="title" style={{ fontFamily: fonts.display, fontSize: 28 }}>
          Push
        </Text>
        <Text testID="figure" style={{ fontFamily: fonts.mono, fontSize: 24 }}>
          120
        </Text>
      </>,
    );

    expect(screen.getByTestId('reading').props.maxFontSizeMultiplier).toBeUndefined();
    expect(screen.getByTestId('title').props.maxFontSizeMultiplier).toBe(DISPLAY_TEXT_MAX_SCALE);
    expect(screen.getByTestId('figure').props.maxFontSizeMultiplier).toBe(DISPLAY_TEXT_MAX_SCALE);
  });

  it('keeps a cap a Text sets for itself', () => {
    render(
      <Text testID="own" maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.display }}>
        Push
      </Text>,
    );
    expect(screen.getByTestId('own').props.maxFontSizeMultiplier).toBe(1.2);
  });
});
