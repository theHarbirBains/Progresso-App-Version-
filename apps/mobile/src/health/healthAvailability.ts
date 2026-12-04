// Whether Progress's Health tab is in the app. Harbir's call, 2026-12-03: hidden until Health is
// built and working end to end; 2026-12-04: shown in development builds so he can test it, never
// on TestFlight or the App Store until he says. While closed, Progress has no Health tab (a link
// asking for it, or for Steps, opens Progress as usual), and Feed's Daily Steps widget opens
// nothing -- it connects Apple Health itself while it isn't. Its pages stay as they are, ready
// for the day this turns true everywhere.
export const HEALTH_TAB_OPEN: boolean = __DEV__;
