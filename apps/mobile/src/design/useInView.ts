import { createContext, useContext, useEffect, useState, type RefObject } from 'react';
import { useWindowDimensions, type HostInstance } from 'react-native';

type WindowRect = (x: number, y: number, width: number, height: number) => void;

/**
 * Measures the area a page's content shows through (its scroll view), in window coordinates.
 * The shared Screen provides it; outside one, the window itself is the viewport.
 */
export const ViewportContext = createContext<((done: WindowRect) => void) | null>(null);

/**
 * False inside something kept mounted but not shown -- the views a CrossFade blend keeps after
 * switching away from them: never on screen, whatever a measure says.
 */
export const ShownContext = createContext(true);

/** Whether what's here is shown (false in a view kept out of sight -- ShownContext). */
export function useShown(): boolean {
  return useContext(ShownContext);
}

/** How often what's on screen is checked again. */
const CHECK_MS = 400;

/**
 * Whether a view is on screen: at least `minShare` of it inside the page's viewport (the part of
 * the page the person can see -- not under its header or below its bottom edge) and inside the
 * window's width. Checked as it mounts and every CHECK_MS while `enabled`, so something below the
 * fold isn't counted as seen until it's scrolled to. Until a measure says otherwise -- or where
 * nothing can be measured -- it's `assume`: on screen by default (a carousel that moves on),
 * off it where being seen must be proven (a notification counted as read).
 */
export function useInView(
  ref: RefObject<HostInstance | null>,
  enabled: boolean,
  minShare = 0.75,
  assume = true,
): boolean {
  const measureViewport = useContext(ViewportContext);
  const shown = useShown();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [inView, setInView] = useState(assume);

  useEffect(() => {
    if (!enabled || !shown) return undefined;
    let alive = true;
    const check = () => {
      const node = ref.current;
      // Nothing to measure (not mounted, or a renderer without measuring): it stays as it was.
      if (!node || typeof node.measureInWindow !== 'function') return;
      node.measureInWindow((x, y, width, height) => {
        // Not laid out yet: nothing to go on.
        if (!alive || height <= 0 || width <= 0) return;
        const decide = (top: number, bottom: number) => {
          if (!alive) return;
          const seen = Math.min(y + height, bottom) - Math.max(y, top);
          const across = x + width > 0 && x < windowWidth;
          setInView(across && seen / height >= minShare);
        };
        if (measureViewport) {
          measureViewport((_vx, vy, _vw, vh) => {
            // A viewport that can't be measured: the window stands in.
            if (vh > 0) decide(vy, vy + vh);
            else decide(0, windowHeight);
          });
        } else {
          decide(0, windowHeight);
        }
      });
    };
    check();
    const id = setInterval(check, CHECK_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [enabled, shown, ref, measureViewport, windowWidth, windowHeight, minShare]);

  return shown && inView;
}
