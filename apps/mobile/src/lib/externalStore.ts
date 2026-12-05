import { useSyncExternalStore } from 'react';

/**
 * A piece of app-wide state kept outside React -- what a module's own `let state` and listener set
 * were, once each: read it (`get`), replace it (`set`) or change part of it (`update`), and a
 * component follows it with `use()` (React's useSyncExternalStore). Every change tells every
 * listener; nothing is kept anywhere but memory.
 */
export interface ExternalStore<T> {
  get: () => T;
  set: (next: T) => void;
  update: (patch: Partial<T>) => void;
  subscribe: (listener: () => void) => () => void;
  /** A hook: the state as it stands, again on every change. */
  use: () => T;
}

export function createExternalStore<T extends object>(initial: T): ExternalStore<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  const get = () => state;
  const set = (next: T) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return {
    get,
    set,
    update: (patch) => set({ ...state, ...patch }),
    subscribe,
    use: () => useSyncExternalStore(subscribe, get),
  };
}
