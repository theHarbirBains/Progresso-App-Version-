/**
 * Someone just blocked from anywhere (a friend's workout, their profile), for the pages already
 * showing them that don't re-read on their own straight away -- Feed's friends section, which waits
 * 45s between reads -- to take them off at once. Only this phone's own pages; the API already
 * leaves them out of every read from here on.
 */
type Listener = (userId: string) => void;

const listeners = new Set<Listener>();

export function announceBlocked(userId: string): void {
  for (const listener of listeners) listener(userId);
}

/** Listens for blocks; returns the way to stop. */
export function onBlocked(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
