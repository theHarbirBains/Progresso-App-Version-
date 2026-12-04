import { useRef } from 'react';
import {
  PanResponder,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type GestureResponderHandlers,
  type NativeTouchEvent,
} from 'react-native';
import type { MontageFrame } from '../../lib/api';
import { automaticFrame, movedFrame, type Size } from './montageFrame';

/** How far one accessibility action moves a photo (pt) or zooms it. */
const MOVE_STEP = 24;
const ZOOM_STEP = 1.25;

type Touches = readonly NativeTouchEvent[];

function midpoint(touches: Touches): { x: number; y: number } {
  const x = touches.reduce((sum, touch) => sum + touch.pageX, 0) / touches.length;
  const y = touches.reduce((sum, touch) => sum + touch.pageY, 0) / touches.length;
  return { x, y };
}

function spread(touches: Touches): number {
  if (touches.length < 2) return 0;
  const [a, b] = touches;
  return Math.hypot(a!.pageX - b!.pageX, a!.pageY - b!.pageY);
}

/** VoiceOver's way to frame a photo: swipe up or down to zoom, and actions to move it. */
export const FRAMING_ACTIONS: AccessibilityActionInfo[] = [
  { name: 'increment', label: 'Zoom in' },
  { name: 'decrement', label: 'Zoom out' },
  { name: 'moveLeft', label: 'Move left' },
  { name: 'moveRight', label: 'Move right' },
  { name: 'moveUp', label: 'Move up' },
  { name: 'moveDown', label: 'Move down' },
];

export interface FramingGesture {
  /** For the view the photo is framed in: drag to move it, pinch to zoom. */
  panHandlers: GestureResponderHandlers;
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
}

/**
 * Drag to move a photo in its frame, pinch to zoom (montageFrame.ts): the photo follows the
 * finger, and two fingers zoom it about the frame's middle, never past the photo's edges or the
 * zoom's limits. A finger more or less starts again from where the photo is. `frame` null is the
 * automatic framing, where the first move starts from. Shared by the montage's Adjust Photo and
 * the share card's.
 */
export function useFramingGesture(
  box: Size,
  photo: Size | null,
  frame: MontageFrame | null,
  onFrame: (next: MontageFrame) => void,
): FramingGesture {
  // The responder is made once: it reads what's current through here.
  const latest = useRef({ box, photo, frame, onFrame });
  latest.current = { box, photo, frame, onFrame };
  // The gesture under way: where it started, and its fingers then.
  const gesture = useRef<{
    start: MontageFrame;
    fingers: number;
    from: { x: number; y: number };
    spread: number;
  } | null>(null);

  function begin(touches: Touches) {
    const { box: now, photo: size, frame: current } = latest.current;
    if (!size || touches.length === 0) return;
    gesture.current = {
      start: current ?? automaticFrame(now, size),
      fingers: touches.length,
      from: midpoint(touches),
      spread: spread(touches),
    };
  }

  function move(touches: Touches) {
    const { box: now, photo: size, onFrame: report } = latest.current;
    const started = gesture.current;
    if (!size || !started || touches.length === 0) return;
    if (touches.length !== started.fingers) {
      begin(touches);
      return;
    }
    const at = midpoint(touches);
    const scale = started.spread > 0 ? spread(touches) / started.spread : 1;
    report(
      movedFrame(now, size, started.start, at.x - started.from.x, at.y - started.from.y, scale),
    );
  }

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => begin(event.nativeEvent.touches),
      onPanResponderMove: (event) => move(event.nativeEvent.touches),
      onPanResponderRelease: () => {
        gesture.current = null;
      },
      onPanResponderTerminate: () => {
        gesture.current = null;
      },
    }),
  ).current;

  function step(dx: number, dy: number, scale = 1) {
    const { box: now, photo: size, frame: current, onFrame: report } = latest.current;
    if (!size) return;
    report(movedFrame(now, size, current ?? automaticFrame(now, size), dx, dy, scale));
  }

  function onAccessibilityAction(event: AccessibilityActionEvent) {
    switch (event.nativeEvent.actionName) {
      case 'increment':
        return step(0, 0, ZOOM_STEP);
      case 'decrement':
        return step(0, 0, 1 / ZOOM_STEP);
      case 'moveLeft':
        return step(-MOVE_STEP, 0);
      case 'moveRight':
        return step(MOVE_STEP, 0);
      case 'moveUp':
        return step(0, -MOVE_STEP);
      case 'moveDown':
        return step(0, MOVE_STEP);
    }
  }

  return {
    panHandlers: responder.panHandlers,
    accessibilityActions: FRAMING_ACTIONS,
    onAccessibilityAction,
  };
}
