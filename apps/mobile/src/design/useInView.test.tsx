import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react-native';
import { useInView, ViewportContext } from './useInView';

type Rect = [number, number, number, number];

/** A view that measures where it's given. */
function viewAt(rect: Rect) {
  return {
    current: {
      measureInWindow: (done: (...rect: Rect) => void) => done(...rect),
    },
  } as never;
}

function inViewport(viewport: Rect) {
  const measure = (done: (...rect: Rect) => void) => done(...viewport);
  function Viewport({ children }: { children: ReactNode }) {
    return <ViewportContext.Provider value={measure}>{children}</ViewportContext.Provider>;
  }
  return Viewport;
}

describe('useInView', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('counts a view inside the page it shows through as on screen', () => {
    const { result } = renderHook(() => useInView(viewAt([0, 300, 375, 80]), true), {
      wrapper: inViewport([0, 100, 375, 600]),
    });
    expect(result.current).toBe(true);
  });

  it("doesn't count one below what's scrolled into view", () => {
    const { result } = renderHook(() => useInView(viewAt([0, 900, 375, 80]), true), {
      wrapper: inViewport([0, 100, 375, 600]),
    });
    expect(result.current).toBe(false);
  });

  it("doesn't count one mostly gone under the page's header", () => {
    // 30 of its 80 points show below the viewport's top.
    const { result } = renderHook(() => useInView(viewAt([0, 50, 375, 80]), true), {
      wrapper: inViewport([0, 100, 375, 600]),
    });
    expect(result.current).toBe(false);
  });

  it('uses the window where there is no page to measure', () => {
    const { result } = renderHook(() => useInView(viewAt([0, 5000, 375, 80]), true));
    expect(result.current).toBe(false);
  });

  it('measures nothing while not enabled', () => {
    const { result } = renderHook(() => useInView(viewAt([0, 5000, 375, 80]), false));
    expect(result.current).toBe(true);
  });
});
