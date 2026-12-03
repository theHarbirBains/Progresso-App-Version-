// The one Progresso mark (Harbir's call, 2026-12-02): the cream-outlined P, everywhere the app
// shows its logo -- the native splash (app.json), the launch screen, sign-in and the intro. The
// picture is 720 x 598, the P with room for its soft shadow; the app icon is separate.
export const PROGRESSO_MARK = require('../../assets/progresso-mark-light.png');

/** The mark's height for a given width, keeping its shape. */
export function markHeight(width: number): number {
  return Math.round((width * 598) / 720);
}
