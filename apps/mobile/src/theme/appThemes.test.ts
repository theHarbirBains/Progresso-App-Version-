import { colors } from '../design/theme';
import { buildAccentTheme, hexToRgb } from './accentColor';
import {
  APP_THEMES,
  DEFAULT_THEME_ID,
  isAppThemeId,
  seasonFor,
  themeById,
  themeUnlocked,
} from './appThemes';

function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('app themes', () => {
  it('has Golden Hour Gym -- the amber -- first, and as the default', () => {
    expect(APP_THEMES[0]).toMatchObject({ id: 'golden-hour-gym', name: 'Golden Hour Gym' });
    expect(DEFAULT_THEME_ID).toBe('golden-hour-gym');
    expect(APP_THEMES[0].accent).toBe(colors.accent);
  });

  it('has the eight themes, each with its own photo (for the widgets) -- no holiday theme', () => {
    const everyone = APP_THEMES.filter((t) => !t.unlocksAt);
    expect(everyone.map((t) => t.name)).toEqual([
      'Golden Hour Gym',
      'Forest',
      'Alpine',
      'Coast',
      'Spring',
      'Summer',
      'Autumn',
      'Winter',
    ]);
    expect(new Set(everyone.map((t) => t.photo)).size).toBe(8);
  });

  it('has a theme for each rank from Platinum up, in its colour, sharing a photo for now', () => {
    const ranks = APP_THEMES.filter((t) => t.unlocksAt);
    expect(ranks.map((t) => [t.name, t.unlocksAt])).toEqual([
      ['Platinum', 'platinum'],
      ['Diamond', 'diamond'],
      ['Vanguard', 'vanguard'],
      ['Titan', 'titan'],
      ['Sovereign', 'sovereign'],
      ['Legacy', 'legacy'],
    ]);
    const photos = new Set(APP_THEMES.filter((t) => !t.unlocksAt).map((t) => t.photo));
    for (const theme of ranks) expect(photos.has(theme.photo)).toBe(true);
  });

  it('opens a rank theme once its rank is first reached -- and never before it is known', () => {
    const diamond = themeById('rank-diamond');
    expect(themeUnlocked(themeById('forest'), undefined)).toBe(true);
    expect(themeUnlocked(diamond, undefined)).toBe(false);
    expect(themeUnlocked(diamond, 6_999)).toBe(false);
    expect(themeUnlocked(diamond, 7_000)).toBe(true);
    expect(themeUnlocked(diamond, 40_000)).toBe(true);
  });

  it('makes a theme only an accent: no background, design or face of its own (one signature look)', () => {
    for (const theme of APP_THEMES) {
      expect(Object.keys(theme).sort()).toEqual(
        theme.unlocksAt
          ? ['accent', 'id', 'name', 'photo', 'unlocksAt']
          : ['accent', 'id', 'name', 'photo'],
      );
    }
  });

  it("keeps the app's text readable on its one background -- muted text included, at AA", () => {
    expect(contrast(colors.textPrimary, colors.background)).toBeGreaterThanOrEqual(16);
    expect(contrast(colors.textSecondary, colors.background)).toBeGreaterThanOrEqual(8);
    expect(contrast(colors.textMuted, colors.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps every accent readable: as text on the background, and with its ink on it', () => {
    for (const theme of APP_THEMES) {
      expect(contrast(theme.accent, colors.background)).toBeGreaterThanOrEqual(4.5);
      const accent = buildAccentTheme(theme.accent);
      expect(contrast(accent.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('falls back to the default for a theme it doesn’t know', () => {
    expect(themeById('obsidian').id).toBe('golden-hour-gym');
    expect(themeById(null).id).toBe('golden-hour-gym');
    expect(isAppThemeId('forest')).toBe(true);
    expect(isAppThemeId('midnight')).toBe(false);
  });
});

describe('seasonFor', () => {
  it('follows the northern calendar by default', () => {
    expect(seasonFor(new Date(2026, 3, 10), 'CA')).toBe('spring');
    expect(seasonFor(new Date(2026, 6, 10), 'US')).toBe('summer');
    expect(seasonFor(new Date(2026, 9, 25), null)).toBe('autumn');
    expect(seasonFor(new Date(2026, 0, 5), 'GB')).toBe('winter');
    expect(seasonFor(new Date(2026, 11, 20), undefined)).toBe('winter');
  });

  it('runs the other way round in the southern hemisphere', () => {
    expect(seasonFor(new Date(2026, 9, 25), 'AU')).toBe('spring');
    expect(seasonFor(new Date(2026, 0, 5), 'nz')).toBe('summer');
    expect(seasonFor(new Date(2026, 3, 10), 'ZA')).toBe('autumn');
    expect(seasonFor(new Date(2026, 6, 10), 'AR')).toBe('winter');
  });
});
