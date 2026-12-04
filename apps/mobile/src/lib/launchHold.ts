import { createContext, useContext, useEffect } from 'react';

/**
 * The longest the launch mark stays up for the first page, once the app itself is ready: past it,
 * the page shows with its placeholders as before.
 */
export const LAUNCH_HOLD_MS = 2000;

const LaunchHoldContext = createContext<() => void>(() => {});

/**
 * Opening signed in, the launch mark stays up over the app until its first page is in (Harbir's
 * call, 2026-12-03 -- "when the app is first booted up, the main feed loads up pleasantly"): the
 * mark fades straight into Feed, never into its placeholders. App.tsx's AppShell provides the
 * release; Feed calls it once its first page is in, and every other first page at once.
 */
export const LaunchHoldProvider = LaunchHoldContext.Provider;

/** The release itself, for a caller that decides when (App.tsx's navigator, once it's ready). */
export function useLaunchRelease(): () => void {
  return useContext(LaunchHoldContext);
}

/** Lets the launch mark go once `when` is true (straight away by default). */
export function useReleaseLaunch(when = true): void {
  const release = useContext(LaunchHoldContext);
  useEffect(() => {
    if (when) release();
  }, [when, release]);
}
