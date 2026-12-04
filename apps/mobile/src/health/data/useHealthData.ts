import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useOura } from '../oura/ouraStore';
import { useAppleHealthSync } from '../sync/appleHealthSyncStore';
import { fetchHealthDaily, fetchHealthNights, fetchHealthPreferences } from './healthQueries';
import { buildHealthSummary, healthWindow, type HealthSummary } from './healthSummary';

export interface HealthData {
  summary: HealthSummary | null;
  loading: boolean;
  /** Why the last read failed, shown -- never hidden. */
  error: string | null;
  retry: () => void;
}

/**
 * What Health keeps for the signed-in person, the last 90 days: read as the page opens, whenever
 * the app comes back to the front, and again once an Apple Health or Oura sync brings something in
 * -- no cache and no staleness gate (it changes as a sync lands). Only the latest read is kept.
 */
export function useHealthData(enabled = true, now: () => Date = () => new Date()): HealthData {
  const [summary, setSummary] = useState<HealthSummary | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const clock = useRef(now);
  const lastSyncAt = useAppleHealthSync().lastSync?.at ?? null;
  const lastOuraSyncAt = useOura().lastSyncAt;

  const read = useCallback(async () => {
    if (!enabled) return;
    const attempt = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const at = clock.current();
      const { from, to } = healthWindow(at);
      const [rows, nights, preferences] = await Promise.all([
        fetchHealthDaily(from, to),
        fetchHealthNights(from, to),
        fetchHealthPreferences(),
      ]);
      if (attempt === latest.current) {
        setSummary(buildHealthSummary(rows, nights, at, preferences));
      }
    } catch (err) {
      if (attempt === latest.current) {
        setError(err instanceof Error ? err.message : 'Health couldn’t be read');
      }
    } finally {
      if (attempt === latest.current) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void read();
  }, [read, lastSyncAt, lastOuraSyncAt]);

  useEffect(() => {
    if (!enabled) return undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void read();
    });
    return () => {
      // A read still going lands nowhere once the page is gone.
      latest.current += 1;
      subscription.remove();
    };
  }, [enabled, read]);

  return { summary, loading, error, retry: () => void read() };
}
