import AsyncStorage from '@react-native-async-storage/async-storage';
import { isShareBackdropId, type ShareBackdropId } from './shareBackdrops';
import { isShareTemplateId, type ShareTemplateId } from './shareTemplates';

/**
 * What the card sits on (Harbir's call, 2026-12-03): one of its six backgrounds (shareBackdrops.ts
 * -- darkened so the words read: the default, `theme`); the person's own photo (sharePhoto.ts); or
 * nothing at all -- a see-through image to lay over their own story.
 */
export type ShareBackgroundKind = 'theme' | 'photo' | 'clear';

/** The template and background last chosen, kept on the phone per person. */
export interface ShareLook {
  template: ShareTemplateId;
  background: ShareBackgroundKind;
  /** Which of the six backgrounds; null until one's chosen -- the theme's own photo where it's
   * one of them (defaultBackdrop). */
  backdrop: ShareBackdropId | null;
}

/** Top Sets, the card at the front (Harbir's call, 2026-12-03), on the theme's photo. */
export const DEFAULT_SHARE_LOOK: ShareLook = {
  template: 'top-sets',
  background: 'theme',
  backdrop: null,
};

const storageKey = (userId: string) => `@progresso/shareLook/${userId}`;

const isBackground = (value: unknown): value is ShareBackgroundKind =>
  value === 'theme' || value === 'photo' || value === 'clear';

/** The look this person chose last; the default when nothing's kept, or it can't be read. */
export async function readShareLook(userId: string): Promise<ShareLook> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return DEFAULT_SHARE_LOOK;
    const parsed = JSON.parse(raw) as {
      template?: unknown;
      background?: unknown;
      backdrop?: unknown;
    };
    return {
      template: isShareTemplateId(parsed.template) ? parsed.template : DEFAULT_SHARE_LOOK.template,
      background: isBackground(parsed.background)
        ? parsed.background
        : DEFAULT_SHARE_LOOK.background,
      backdrop: isShareBackdropId(parsed.backdrop) ? parsed.backdrop : null,
    };
  } catch {
    return DEFAULT_SHARE_LOOK;
  }
}

export async function writeShareLook(userId: string, look: ShareLook): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(look));
  } catch {
    // Only a convenience: the next card starts from the default.
  }
}
