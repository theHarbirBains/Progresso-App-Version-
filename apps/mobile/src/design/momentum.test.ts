import { projectedRest } from './momentum';

describe('where a throw comes to rest', () => {
  it("carries on as far as Apple's scroll deceleration would", () => {
    expect(projectedRest(40, 0)).toBe(40);
    // 1000 pt/s -- a quick flick -- carries on about 500pt, either way.
    expect(Math.round(projectedRest(0, 1000))).toBe(499);
    expect(Math.round(projectedRest(100, -1000))).toBe(-399);
  });
});
