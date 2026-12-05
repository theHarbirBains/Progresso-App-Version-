import { act, renderHook } from '@testing-library/react-native';
import { createExternalStore } from './externalStore';

describe('createExternalStore', () => {
  it('replaces and updates its state, telling every listener each time', () => {
    const store = createExternalStore({ phase: 'idle', count: 0 });
    const heard = jest.fn();
    const stop = store.subscribe(heard);

    store.update({ count: 1 });
    expect(store.get()).toEqual({ phase: 'idle', count: 1 });
    store.set({ phase: 'syncing', count: 0 });
    expect(store.get()).toEqual({ phase: 'syncing', count: 0 });
    expect(heard).toHaveBeenCalledTimes(2);

    stop();
    store.update({ count: 2 });
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('keeps a component following it', () => {
    const store = createExternalStore({ count: 0 });
    const { result } = renderHook(() => store.use());
    expect(result.current.count).toBe(0);
    act(() => store.update({ count: 3 }));
    expect(result.current.count).toBe(3);
  });
});
