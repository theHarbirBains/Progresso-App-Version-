import { LayoutAnimation, type LayoutAnimationConfig } from 'react-native';

/** How long a fold takes: what closes shrinks away as what opens grows into place. */
export const FOLD_MS = 320;

// A spring that settles without wobbling (Apple's damping ratio near 1) for what moves and
// changes size; a crossfade for what comes and goes.
const FOLD: LayoutAnimationConfig = {
  duration: FOLD_MS,
  create: { type: 'easeInEaseOut', property: 'opacity' },
  update: { type: 'spring', springDamping: 0.9 },
  delete: { type: 'easeInEaseOut', property: 'opacity' },
};

/**
 * Animates the very next layout change -- call it just before the state change that folds one
 * thing and opens another (Harbir's pick: the guided workout's exercises folding smoothly as it
 * moves on). Under Reduce Motion it does nothing, and the change simply happens.
 */
export function foldSmoothly(reduceMotion: boolean): void {
  if (reduceMotion) return;
  LayoutAnimation.configureNext(FOLD);
}
