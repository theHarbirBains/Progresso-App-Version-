/**
 * Apple Health sync (Phase 3 of the Health & Wearables brief): development builds only from
 * 2026-11-27, on for everyone since Harbir switched Health on, 2026-12-05. It needs the server's
 * HEALTH_DATA_ENABLED (which switches the published Privacy Policy's wording with it) and the App
 * Store privacy labels -- the app's permission wording and background delivery are app.json's.
 */
export const APPLE_HEALTH_SYNC_ENABLED: boolean = true;
