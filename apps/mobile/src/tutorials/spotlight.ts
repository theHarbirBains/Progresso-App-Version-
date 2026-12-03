/** A box on the screen, in window points. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  bottom: number;
}

/** How far the light reaches past what it shows, and how round its corners are. */
export const HOLE_PADDING = 8;
export const HOLE_RADIUS = 14;
/** The most of the screen's height the light takes, so there's always room for the card. */
export const MAX_HOLE_SHARE = 0.5;
/** The card's pointer, and the room between it and the light. */
export const ARROW_SIZE = 14;
const CARD_GAP = ARROW_SIZE / 2 + 6;
/** The card's distance from the screen's edges. */
export const SCREEN_MARGIN = 12;
/** How much of a target must be on screen to point at it. */
const MIN_VISIBLE = 40;

/** Whether enough of a target is on screen to point at: off it, or nothing at all, it's skipped. */
export function isShowable(rect: Rect | null, window: Size): rect is Rect {
  if (!rect || rect.width < 1 || rect.height < 1) return false;
  const visible = Math.min(rect.y + rect.height, window.height) - Math.max(rect.y, 0);
  const across = Math.min(rect.x + rect.width, window.width) - Math.max(rect.x, 0);
  return visible >= Math.min(rect.height, MIN_VISIBLE) && across > 0;
}

/**
 * The lit hole: the target with room around it, inside the screen. A tall target (an exercise and
 * its sets) shows its top, no more than half the screen, so the card always fits beside it.
 */
export function holeFor(rect: Rect, window: Size): Rect {
  const left = Math.max(rect.x - HOLE_PADDING, 4);
  const right = Math.min(rect.x + rect.width + HOLE_PADDING, window.width - 4);
  const top = Math.max(rect.y - HOLE_PADDING, 0);
  const bottom = Math.min(
    rect.y + rect.height + HOLE_PADDING,
    window.height,
    top + window.height * MAX_HOLE_SHARE,
  );
  return { x: left, y: top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
}

/**
 * Where the card goes: under the light where it fits, else over it, else on whichever side has
 * more room -- never off the screen.
 */
export function cardPlacement(
  hole: Rect,
  cardHeight: number,
  window: Size,
  insets: Insets,
): { top: number; above: boolean } {
  const lowest = window.height - insets.bottom - SCREEN_MARGIN - cardHeight;
  const highest = insets.top + SCREEN_MARGIN;
  const below = hole.y + hole.height + CARD_GAP;
  if (below <= lowest) return { top: below, above: false };
  const above = hole.y - CARD_GAP - cardHeight;
  if (above >= highest) return { top: above, above: true };
  const roomBelow = window.height - insets.bottom - (hole.y + hole.height);
  const roomAbove = hole.y - insets.top;
  return roomBelow >= roomAbove
    ? { top: Math.max(Math.min(below, lowest), highest), above: false }
    : { top: Math.max(Math.min(above, lowest), highest), above: true };
}

/** Where the card's pointer sits along it: under the light's middle, kept off its rounded corners. */
export function arrowOffset(hole: Rect, cardLeft: number, cardWidth: number): number {
  const centre = hole.x + hole.width / 2 - cardLeft - ARROW_SIZE / 2;
  return Math.min(Math.max(centre, 20), cardWidth - 20 - ARROW_SIZE);
}

/** A rect part way from one to another -- the light gliding between steps. */
export function between(from: Rect, to: Rect, t: number): Rect {
  const at = (a: number, b: number) => a + (b - a) * t;
  return {
    x: at(from.x, to.x),
    y: at(from.y, to.y),
    width: at(from.width, to.width),
    height: at(from.height, to.height),
  };
}

/**
 * The dimmed screen with the hole cut out, as an SVG path (filled even-odd): the screen, then the
 * hole's rounded rectangle.
 */
export function dimPath(window: Size, hole: Rect | null, radius: number = HOLE_RADIUS): string {
  const screen = `M0 0H${window.width}V${window.height}H0Z`;
  if (!hole || hole.width <= 0 || hole.height <= 0) return screen;
  const r = Math.min(radius, hole.width / 2, hole.height / 2);
  const { x, y, width: w, height: h } = hole;
  return (
    `${screen}M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}` +
    `V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}` +
    `A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}
