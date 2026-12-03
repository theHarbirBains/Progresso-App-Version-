import {
  arrowOffset,
  between,
  cardPlacement,
  dimPath,
  HOLE_PADDING,
  holeFor,
  isShowable,
  MAX_HOLE_SHARE,
} from './spotlight';

const phone = { width: 390, height: 844 };
const insets = { top: 47, bottom: 34 };

describe('isShowable', () => {
  it('points at a target on the screen, never at nothing or one off it', () => {
    expect(isShowable({ x: 20, y: 100, width: 100, height: 44 }, phone)).toBe(true);
    expect(isShowable(null, phone)).toBe(false);
    expect(isShowable({ x: 0, y: 0, width: 0, height: 0 }, phone)).toBe(false);
    // Below the fold, or scrolled away above.
    expect(isShowable({ x: 0, y: 900, width: 390, height: 200 }, phone)).toBe(false);
    expect(isShowable({ x: 0, y: -300, width: 390, height: 280 }, phone)).toBe(false);
    // Only its top 20pt on the screen: not enough to point at.
    expect(isShowable({ x: 0, y: 824, width: 390, height: 300 }, phone)).toBe(false);
    // A tall list that starts on the screen is fine.
    expect(isShowable({ x: 0, y: 600, width: 390, height: 900 }, phone)).toBe(true);
  });
});

describe('holeFor', () => {
  it('gives the target room round it, inside the screen', () => {
    expect(holeFor({ x: 100, y: 200, width: 60, height: 40 }, phone)).toEqual({
      x: 100 - HOLE_PADDING,
      y: 200 - HOLE_PADDING,
      width: 60 + HOLE_PADDING * 2,
      height: 40 + HOLE_PADDING * 2,
    });
    const edge = holeFor({ x: 0, y: 2, width: 390, height: 40 }, phone);
    expect(edge.x).toBe(4);
    expect(edge.y).toBe(0);
    expect(edge.x + edge.width).toBe(phone.width - 4);
  });

  it("shows a tall target's top, never more than half the screen", () => {
    const hole = holeFor({ x: 16, y: 300, width: 358, height: 900 }, phone);
    expect(hole.y).toBe(300 - HOLE_PADDING);
    expect(hole.height).toBe(phone.height * MAX_HOLE_SHARE);
  });
});

describe('cardPlacement', () => {
  it('goes under the light where it fits', () => {
    const hole = { x: 20, y: 100, width: 100, height: 60 };
    expect(cardPlacement(hole, 180, phone, insets)).toEqual({ top: 173, above: false });
  });

  it('goes over the light when it would run off the bottom', () => {
    const hole = { x: 20, y: 740, width: 350, height: 60 };
    expect(cardPlacement(hole, 180, phone, insets)).toEqual({ top: 740 - 13 - 180, above: true });
  });

  it('never leaves the screen when neither side has room', () => {
    const hole = { x: 0, y: 200, width: 390, height: 500 };
    const placed = cardPlacement(hole, 300, phone, insets);
    expect(placed.top).toBeGreaterThanOrEqual(insets.top + 12);
    expect(placed.top + 300).toBeLessThanOrEqual(phone.height - insets.bottom - 12);
  });
});

describe('arrowOffset', () => {
  it("sits under the light's middle, off the card's corners", () => {
    expect(arrowOffset({ x: 180, y: 0, width: 40, height: 40 }, 16, 358)).toBe(200 - 16 - 7);
    expect(arrowOffset({ x: 0, y: 0, width: 20, height: 20 }, 16, 358)).toBe(20);
    expect(arrowOffset({ x: 370, y: 0, width: 20, height: 20 }, 16, 358)).toBe(358 - 20 - 14);
  });
});

describe('between and dimPath', () => {
  it('glides from one light to the next', () => {
    const from = { x: 0, y: 0, width: 10, height: 10 };
    const to = { x: 100, y: 200, width: 50, height: 30 };
    expect(between(from, to, 0)).toEqual(from);
    expect(between(from, to, 1)).toEqual(to);
    expect(between(from, to, 0.5)).toEqual({ x: 50, y: 100, width: 30, height: 20 });
  });

  it('dims the whole screen, with the light cut out of it', () => {
    expect(dimPath(phone, null)).toBe('M0 0H390V844H0Z');
    const path = dimPath(phone, { x: 10, y: 20, width: 100, height: 40 });
    expect(path.startsWith('M0 0H390V844H0Z')).toBe(true);
    expect(path).toContain('M24 20H96A14 14 0 0 1 110 34');
  });
});
