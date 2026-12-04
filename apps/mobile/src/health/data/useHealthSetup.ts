import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import type { DeviceSetup } from '../preview/healthCatalog';
import { fetchHealthSetup, saveHealthSetup } from './healthQueries';

// What someone said they use (Set Up Health, and onboarding's step), which tailors Health: read
// once a sign-in -- it only changes from this phone, through save() -- and forgotten when someone
// else signs in. Kept in health_profiles, their own row (never on users, which a trainer reads).

interface SetupState {
  userId: string | null;
  loaded: boolean;
  /** Their devices; null if they've never set Health up. */
  setup: DeviceSetup | null;
  error: string | null;
}

let state: SetupState = { userId: null, loaded: false, setup: null, error: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: SetupState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

async function load(userId: string): Promise<void> {
  try {
    const setup = await fetchHealthSetup();
    if (state.userId === userId) set({ userId, loaded: true, setup, error: null });
  } catch (error) {
    if (state.userId === userId) {
      set({
        userId,
        loaded: true,
        setup: null,
        error: error instanceof Error ? error.message : 'Your setup couldn’t be read',
      });
    }
  } finally {
    loading = null;
  }
}

/** For tests: start from nothing. */
export function resetHealthSetup(): void {
  loading = null;
  set({ userId: null, loaded: false, setup: null, error: null });
}

export interface HealthSetup {
  loaded: boolean;
  setup: DeviceSetup | null;
  error: string | null;
  retry: () => void;
  /** Saves what they use; throws if it couldn't be saved. */
  save: (setup: DeviceSetup) => Promise<void>;
}

export function useHealthSetup(): HealthSetup {
  const userId = useAuth().user?.id ?? null;
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );

  useEffect(() => {
    if (!userId) {
      if (state.userId !== null) resetHealthSetup();
      return;
    }
    if (state.userId === userId && (state.loaded || loading)) return;
    set({ userId, loaded: false, setup: null, error: null });
    loading = load(userId);
  }, [userId]);

  const retry = useCallback(() => {
    if (!userId || loading) return;
    set({ userId, loaded: false, setup: null, error: null });
    loading = load(userId);
  }, [userId]);

  const save = useCallback(
    async (setup: DeviceSetup) => {
      if (!userId) throw new Error('Not signed in');
      await saveHealthSetup(userId, setup);
      set({ userId, loaded: true, setup, error: null });
    },
    [userId],
  );

  const mine = current.userId === userId;
  return {
    loaded: mine && current.loaded,
    setup: mine ? current.setup : null,
    error: mine ? current.error : null,
    retry,
    save,
  };
}
