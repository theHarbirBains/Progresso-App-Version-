import { themeById, type AppTheme } from '../theme/appThemes';

/**
 * The share card's six backgrounds (Harbir's call, 2026-12-03 -- "more default themes of all
 * sorts, 6 total"): four of the app's own theme photos, and two plain designs worked from the
 * theme's accent -- Midnight, the app's dark ground with a glow of the accent at the top (as the
 * widgets wear it), and Accent Gradient, the accent deepening into the dark. Your Photo and
 * See-Through stay beside them (shareLook.ts).
 */
export type ShareBackdropId = 'golden-hour' | 'forest' | 'alpine' | 'coast' | 'midnight' | 'accent';

export type ShareDesignId = Extract<ShareBackdropId, 'midnight' | 'accent'>;

export type ShareBackdrop =
  | { id: Exclude<ShareBackdropId, ShareDesignId>; name: string; kind: 'photo'; photo: number }
  | { id: ShareDesignId; name: string; kind: 'design' };

export const SHARE_BACKDROPS: readonly ShareBackdrop[] = [
  {
    id: 'golden-hour',
    name: 'Golden Hour Gym',
    kind: 'photo',
    photo: themeById('golden-hour-gym').photo,
  },
  { id: 'forest', name: 'Forest', kind: 'photo', photo: themeById('forest').photo },
  { id: 'alpine', name: 'Alpine', kind: 'photo', photo: themeById('alpine').photo },
  { id: 'coast', name: 'Coast', kind: 'photo', photo: themeById('coast').photo },
  { id: 'midnight', name: 'Midnight', kind: 'design' },
  { id: 'accent', name: 'Accent Gradient', kind: 'design' },
];

export function isShareBackdropId(value: unknown): value is ShareBackdropId {
  return SHARE_BACKDROPS.some((backdrop) => backdrop.id === value);
}

export function backdropById(id: ShareBackdropId): ShareBackdrop {
  return SHARE_BACKDROPS.find((backdrop) => backdrop.id === id) ?? SHARE_BACKDROPS[0]!;
}

/** With none chosen: the theme's own photo where it's one of them, else Golden Hour Gym. */
export function defaultBackdrop(theme: Pick<AppTheme, 'photo'>): ShareBackdropId {
  const own = SHARE_BACKDROPS.find(
    (backdrop) => backdrop.kind === 'photo' && backdrop.photo === theme.photo,
  );
  return own?.id ?? 'golden-hour';
}
