import { act, renderHook } from '@testing-library/react-native';
import { haptic } from '../design/haptics';
import { dropIndex, moved, shiftFor, useDragReorder, type RowLayout } from './useDragReorder';

// Four rows 60pt tall, 8pt apart, from the top of the screen at 100.
jest.mock('../design/haptics', () => ({ haptic: jest.fn() }));

const rows: RowLayout[] = [0, 1, 2, 3].map((i) => ({ y: 100 + i * 68, height: 60 }));

describe('dropIndex', () => {
  it('lands after every other row whose middle is above the finger', () => {
    // From the top: past row 2's middle (266), not row 3's (334).
    expect(dropIndex(rows, 0, 300)).toBe(2);
    expect(dropIndex(rows, 3, 90)).toBe(0);
    expect(dropIndex(rows, 1, rows[1].y + 30)).toBe(1);
    // A row not measured yet is passed over.
    expect(dropIndex([rows[0], undefined, rows[2]], 0, 400)).toBe(1);
  });
});

describe('moved and shiftFor', () => {
  it('moves one key, and makes room by the dragged row for the rows it passes', () => {
    expect(moved(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moved(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    // Down from 0 to 2: rows 1 and 2 move up; 3 stays.
    expect([1, 2, 3].map((i) => shiftFor(i, 0, 2, 68))).toEqual([-68, -68, 0]);
    // Up from 3 to 1: rows 1 and 2 move down; 0 stays.
    expect([0, 1, 2].map((i) => shiftFor(i, 3, 1, 68))).toEqual([0, 68, 68]);
  });
});

describe('useDragReorder', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('picks a card up, makes room as the finger passes rows, and reorders where it is let go', () => {
    const onReorder = jest.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c', 'd'], onReorder));
    expect(result.current.item('a').compact).toBe(false);

    act(() => result.current.controls.pickUp('a'));
    expect(haptic).toHaveBeenLastCalledWith('medium');
    expect(result.current.dragging).toBe(true);
    expect(result.current.item('a')).toMatchObject({ compact: true, dragged: true, zIndex: 10 });
    expect(result.current.item('b')).toMatchObject({ compact: true, dragged: false, zIndex: 0 });

    ['a', 'b', 'c', 'd'].forEach((key, i) => result.current.controls.setLayout(key, rows[i]));
    // The held card's middle, measured, is handed to the UI thread: it follows the finger.
    expect(result.current.item('a').hold.center.value).toBe(rows[0].y + rows[0].height / 2);
    act(() => result.current.controls.move(300));
    // Past two rows: a tick, and both move up to make room.
    expect(haptic).toHaveBeenLastCalledWith('selection');
    expect(result.current.item('b').offset.value).toBeLessThan(0);
    expect(result.current.item('c').offset.value).toBeLessThan(0);
    expect(result.current.item('d').offset.value).toBe(0);
    act(() => result.current.controls.drop());

    expect(onReorder).toHaveBeenCalledWith(['b', 'c', 'a', 'd']);
    expect(result.current.dragging).toBe(false);
    expect(result.current.item('a').compact).toBe(false);
    expect(result.current.item('b').offset.value).toBe(0);
  });

  it('reorders nothing when let go where it was, or when the touch is taken away', () => {
    const onReorder = jest.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onReorder));

    act(() => result.current.controls.pickUp('a'));
    act(() => result.current.controls.drop());
    act(() => result.current.controls.pickUp('a'));
    ['a', 'b'].forEach((key, i) => result.current.controls.setLayout(key, rows[i]));
    act(() => result.current.controls.move(400));
    act(() => result.current.controls.cancel());

    expect(onReorder).not.toHaveBeenCalled();
    expect(result.current.dragging).toBe(false);
  });

  it("measures each row as it lies shrunk -- the shrink's layout winning over the first frame's", () => {
    const onReorder = jest.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onReorder));
    // Full size, the rows are far down the page; shrunk, they're the 60pt rows above.
    let shrunk = false;
    const view = (i: number) => ({
      measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) =>
        done(0, shrunk ? rows[i].y : 1000 + i * 400, 300, shrunk ? 60 : 380),
    });
    act(() => {
      result.current.item('a').ref(view(0) as never);
      result.current.item('b').ref(view(1) as never);
    });

    act(() => result.current.controls.pickUp('a'));
    // The first frame comes before the shrink has: it measures them full size.
    act(() => jest.advanceTimersByTime(20));
    shrunk = true;
    act(() => {
      result.current.item('a').onLayout();
      result.current.item('b').onLayout();
    });
    // Below b's middle (198), as shrunk.
    act(() => result.current.controls.move(300));
    act(() => result.current.controls.drop());

    expect(onReorder).toHaveBeenCalledWith(['b', 'a']);
  });

  it("moves one up or down for VoiceOver, offering only the moves there's room for", () => {
    const onReorder = jest.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], onReorder));

    expect(result.current.item('a').accessibilityActions.map((a) => a.name)).toEqual(['moveDown']);
    expect(result.current.item('b').accessibilityActions.map((a) => a.name)).toEqual([
      'moveUp',
      'moveDown',
    ]);
    act(() =>
      result.current
        .item('c')
        .onAccessibilityAction({ nativeEvent: { actionName: 'moveUp' } } as never),
    );
    expect(onReorder).toHaveBeenCalledWith(['a', 'c', 'b']);
  });
});
