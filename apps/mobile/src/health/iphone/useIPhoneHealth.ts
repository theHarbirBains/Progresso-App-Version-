import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  askForIPhoneHealth,
  iphoneHealthAccess,
  readIPhoneHealth,
  type IPhoneAccess,
  type IPhoneHealthRead,
} from './iphoneHealthRead';

export interface IPhoneHealth {
  /** Null until checked. */
  access: IPhoneAccess | null;
  read: IPhoneHealthRead | null;
  /** When it was read: what its days count from. */
  readAt: Date | null;
  loading: boolean;
  connecting: boolean;
  /** Why the last read failed, shown -- never hidden. */
  error: string | null;
  connect: () => Promise<void>;
  retry: () => void;
}

/**
 * What an iPhone measures by itself, read from Apple Health on the phone as the page shows and
 * whenever the app comes back to the front -- kept in memory only, never stored or sent.
 */
export function useIPhoneHealth(now: () => Date = () => new Date()): IPhoneHealth {
  const [access, setAccess] = useState<IPhoneAccess | null>(null);
  const [read, setRead] = useState<IPhoneHealthRead | null>(null);
  const [readAt, setReadAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const clock = useRef(now);

  const load = useCallback(async () => {
    const attempt = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const nextAccess = await iphoneHealthAccess();
      if (attempt !== latest.current) return;
      setAccess(nextAccess);
      if (nextAccess !== 'asked') return;
      const at = clock.current();
      const next = await readIPhoneHealth(at);
      if (attempt !== latest.current) return;
      setRead(next);
      setReadAt(at);
    } catch (err) {
      if (attempt === latest.current) {
        setError(err instanceof Error ? err.message : 'Apple Health couldn’t be read');
      }
    } finally {
      if (attempt === latest.current) setLoading(false);
    }
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      await askForIPhoneHealth();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Apple Health couldn’t be asked');
    } finally {
      setConnecting(false);
    }
  }, [load]);

  useEffect(() => {
    void load();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      latest.current += 1;
      subscription.remove();
    };
  }, [load]);

  return { access, read, readAt, loading, connecting, error, connect, retry: () => void load() };
}
