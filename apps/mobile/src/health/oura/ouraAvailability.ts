/**
 * Oura Ring (Phase 4 of the Health & Wearables brief -- docs/proposals/health-oura/README.md):
 * built, and for now only in development builds, like the rest of Health -- TestFlight and the App
 * Store keep listing Oura Ring as Coming Soon until Harbir says otherwise. Connecting also needs
 * the server's Oura application set up (or, in development, its sandbox ring).
 */
export const OURA_OPEN: boolean = __DEV__;
