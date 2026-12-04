// The accents Progresso can wear (Settings > Appearance). One signature look (Harbir's call,
// 2026-12-02): a theme is its accent, and nothing else about the app changes with it -- every
// screen keeps the one background (colors.background), the one set of faces and the one surface
// system. Each theme still has its photo -- Progresso's own, a gym open onto its scene -- for
// where a picture is the point: the launch screen and the home-screen widgets. The rank themes
// (Harbir's rewards, 2026-12-03) are each a rank's own colour, unlocked as that rank is first
// reached and kept for good -- sharing today's photos for now.

import { rankForPoints, TIERS, type TierId } from '../achievements/ranks';
import { rankPalettes } from '../design/theme';

export type AppThemeId =
  | 'golden-hour-gym'
  | 'forest'
  | 'alpine'
  | 'coast'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'rank-platinum'
  | 'rank-diamond'
  | 'rank-vanguard'
  | 'rank-titan'
  | 'rank-sovereign'
  | 'rank-legacy';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** The designs BackgroundPattern can draw -- the share card's sparkles; screens carry none. */
export type BackgroundPatternId =
  'none' | 'dots' | 'grid' | 'stripes' | 'waves' | 'contours' | 'plaid' | 'diamonds' | 'sparkles';

export interface AppTheme {
  id: AppThemeId;
  name: string;
  /** The theme's one accent -- buttons, the active tab, selected states, key figures. */
  accent: string;
  /** The bundled photo (a `require`): the launch screen's and the widgets'. */
  photo: number;
  /** A rank theme: the rank whose first reaching unlocks it (the highest rank reached --
   * rank_peaks -- so it's never taken away). */
  unlocksAt?: TierId;
}

// What someone who hasn't chosen a look sees -- a new download among them: the amber.
export const DEFAULT_THEME_ID: AppThemeId = 'golden-hour-gym';

export const APP_THEMES: readonly AppTheme[] = [
  {
    id: 'golden-hour-gym',
    name: 'Golden Hour Gym',
    accent: '#D99A50',
    photo: require('../../assets/background-gym-sunset.jpg'),
  },
  {
    id: 'forest',
    name: 'Forest',
    accent: '#9DBF7A',
    photo: require('../../assets/themes/forest.jpg'),
  },
  {
    id: 'alpine',
    name: 'Alpine',
    accent: '#8DB8D6',
    photo: require('../../assets/themes/alpine.jpg'),
  },
  {
    id: 'coast',
    name: 'Coast',
    accent: '#6FC2B8',
    photo: require('../../assets/themes/coast.jpg'),
  },
  {
    id: 'spring',
    name: 'Spring',
    accent: '#E8A0B4',
    photo: require('../../assets/themes/spring.jpg'),
  },
  {
    id: 'summer',
    name: 'Summer',
    accent: '#E8B84A',
    photo: require('../../assets/themes/summer.jpg'),
  },
  {
    id: 'autumn',
    name: 'Autumn',
    accent: '#D9774A',
    photo: require('../../assets/themes/autumn.jpg'),
  },
  {
    id: 'winter',
    name: 'Winter',
    accent: '#A9C4E0',
    photo: require('../../assets/themes/winter.jpg'),
  },
  // The rank themes, from Platinum up: each rank's own colour, with the photo nearest it.
  {
    id: 'rank-platinum',
    name: 'Platinum',
    accent: rankPalettes.platinum.primary,
    photo: require('../../assets/themes/coast.jpg'),
    unlocksAt: 'platinum',
  },
  {
    id: 'rank-diamond',
    name: 'Diamond',
    accent: rankPalettes.diamond.primary,
    photo: require('../../assets/themes/alpine.jpg'),
    unlocksAt: 'diamond',
  },
  {
    id: 'rank-vanguard',
    name: 'Vanguard',
    accent: rankPalettes.vanguard.primary,
    photo: require('../../assets/themes/forest.jpg'),
    unlocksAt: 'vanguard',
  },
  {
    id: 'rank-titan',
    name: 'Titan',
    accent: rankPalettes.titan.primary,
    photo: require('../../assets/themes/autumn.jpg'),
    unlocksAt: 'titan',
  },
  {
    id: 'rank-sovereign',
    name: 'Sovereign',
    accent: rankPalettes.sovereign.primary,
    photo: require('../../assets/themes/winter.jpg'),
    unlocksAt: 'sovereign',
  },
  {
    id: 'rank-legacy',
    name: 'Legacy',
    accent: rankPalettes.legacy.primary,
    photo: require('../../assets/themes/spring.jpg'),
    unlocksAt: 'legacy',
  },
];

/**
 * Whether this theme can be chosen: every theme but a rank's, and a rank's once the highest rank
 * reached (`peak`, the most AP had) is at least it. Not known yet (undefined), none is open.
 */
export function themeUnlocked(theme: AppTheme, peak: number | undefined): boolean {
  if (!theme.unlocksAt) return true;
  if (peak === undefined) return false;
  const needed = TIERS.findIndex((tier) => tier.id === theme.unlocksAt);
  return rankForPoints(peak).tierIndex >= needed;
}

export function themeById(id: string | null | undefined): AppTheme {
  return APP_THEMES.find((theme) => theme.id === id) ?? APP_THEMES[0];
}

export function isAppThemeId(value: unknown): value is AppThemeId {
  return typeof value === 'string' && APP_THEMES.some((theme) => theme.id === value);
}

// Countries wholly or mostly south of the equator, where the seasons run the other way. A
// country near the equator, or none given, follows the northern calendar.
const SOUTHERN = new Set([
  'AO',
  'AR',
  'AU',
  'BO',
  'BR',
  'BW',
  'CL',
  'FJ',
  'LS',
  'MG',
  'MU',
  'MW',
  'MZ',
  'NA',
  'NZ',
  'PE',
  'PY',
  'SZ',
  'TO',
  'UY',
  'WS',
  'ZA',
  'ZM',
  'ZW',
]);

/** The season it is on `date` where the person lives: by month, the other way round down south. */
export function seasonFor(date: Date, country: string | null | undefined): Season {
  const month = date.getMonth();
  const northern: Season =
    month >= 2 && month <= 4
      ? 'spring'
      : month >= 5 && month <= 7
        ? 'summer'
        : month >= 8 && month <= 10
          ? 'autumn'
          : 'winter';
  if (!country || !SOUTHERN.has(country.toUpperCase())) return northern;
  const flip: Record<Season, Season> = {
    spring: 'autumn',
    summer: 'winter',
    autumn: 'spring',
    winter: 'summer',
  };
  return flip[northern];
}
