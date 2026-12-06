/**
 * Progresso's motion, in one place (Meet Day's Motion and haptics, DESIGN.md). Every spring is named
 * for its job by Apple's two numbers -- the damping ratio (1 settles without overshoot, lower gives)
 * and the response (roughly how long it takes to get there) -- and written here as React Native's
 * stiffness and damping at mass 1: stiffness (2π / response)², damping 2 · ratio · √stiffness.
 *
 * - `press`: anything touched gives on touch-down and comes back (ratio 1, 0.2 s).
 * - `settle`: the default for a change of state -- an indicator sliding, a row opening, something
 *   moving to where it now belongs (ratio 1, 0.3 s).
 * - `arrive`: something larger rising or sliding into place (ratio 1, about 0.43 s).
 * - `flick`: landing after a drag or a throw, carrying the finger's speed (ratio 0.85, 0.3 s) -- the
 *   one place a little overshoot reads as physical.
 * - `pop`: a reward that has already happened -- a like, a choice ticked, a record (ratio 0.7,
 *   0.3 s): one small give, never a wobble.
 *
 * Nothing bounces more than `pop`. Under Reduce Motion a spring gives way to a crossfade
 * (`durations.reducedFade`) or to the end state at once.
 */
export interface SpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: 1;
}

/** A spring from Apple's damping ratio and response (seconds), at mass 1. */
export function springFrom(dampingRatio: number, response: number): SpringConfig {
  const omega = (2 * Math.PI) / response;
  return {
    stiffness: Math.round(omega * omega),
    damping: Math.round(2 * dampingRatio * omega),
    mass: 1,
  };
}

export const springs = {
  press: springFrom(1, 0.2),
  settle: springFrom(1, 0.3),
  arrive: springFrom(1, 0.4336),
  flick: springFrom(0.85, 0.3),
  pop: springFrom(0.7, 0.3),
} as const;

/** Timings for what a spring can't carry: fades and crossfades (ms). */
export const durations = {
  /** A skeleton giving way to content, a value swapping in place. */
  crossfade: 200,
  /** What replaces a slide or a spring under Reduce Motion. */
  reducedFade: 150,
  /** A quick acknowledgement: a highlight coming or going. */
  micro: 120,
} as const;
