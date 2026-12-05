// Whether Progress's Health tab is in the app. Harbir's call, 2026-12-03: hidden until Health was
// built and working end to end; 2026-12-04: shown in development builds so he could test it;
// 2026-12-05: on for everyone ("make sure users can see it in the next iOS build"). Turned false,
// Progress has no Health tab (a link asking for it, or for Steps, opens Progress as usual), and
// Feed's Daily Steps widget opens nothing -- it connects Apple Health itself while it isn't.
export const HEALTH_TAB_OPEN: boolean = true;
