/**
 * Where a throw comes to rest -- Apple's projection (Designing Fluid Interfaces), with a scroll's
 * deceleration rate (0.998) -- from where it was let go and its speed in points a second. A
 * swipe or flick is let go to the place this says, so a quick flick carries as a scroll would.
 * A worklet, so a Reanimated gesture can call it on the UI thread.
 */
export function projectedRest(position: number, velocity: number): number {
  'worklet';
  const rate = 0.998;
  return position + ((velocity / 1000) * rate) / (1 - rate);
}
