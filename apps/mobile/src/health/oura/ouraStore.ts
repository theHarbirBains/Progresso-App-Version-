import { useSyncExternalStore } from 'react';
import { addDays } from '../../lib/dayKey';
import {
  disconnectOura as disconnectOuraOnServer,
  startOuraConnect,
  syncOura as syncOuraOnServer,
  type OuraTrigger,
} from '../../lib/healthDataApi';
import { supabase } from '../../lib/supabase';
import type { LatestHealthValue } from '../sync/appleHealthSyncStore';
import { localDayKey } from '../sync/sleepNights';

// Oura Ring (Phase 4 of the Health & Wearables brief -- docs/proposals/health-oura/README.md,
// development builds only for now: OURA_OPEN). The server signs in to Oura, reads the ring and is
// told by Oura's webhooks when something changes; the app only starts and stops it, asks for a
// re-read as it comes to the front, and shows what's there. One store for the app: OuraSync
// (mounted once) keeps it in step with sign-in; Devices and the welcome act through it.

/** Where the server sends the browser once Oura's sign-in is done (the app's own link). */
export const OURA_RETURN_URL = 'progresso://oura';

/** How often, while the first 90 days come in, the connection is read again -- and for how long. */
const SYNCING_POLL_MS = 2000;
const SYNCING_POLL_FOR_MS = 90_000;

export interface OuraConnection {
  status: 'connected' | 'syncing' | 'permission_required' | 'error' | 'disconnected';
  devices: string[];
  /** What they share, by Oura's data type. */
  granted: string[];
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface OuraState {
  /** Their Oura connection on the server; null if they've never connected. */
  connection: OuraConnection | null;
  loaded: boolean;
  phase: 'idle' | 'connecting' | 'syncing' | 'disconnecting';
  /** When a sync last brought something in -- what Health reads again after. */
  lastSyncAt: string | null;
  /** Why the last attempt failed, shown -- never hidden. */
  error: string | null;
  /** Each metric's latest value from the last week, as kept from Oura. */
  latest: LatestHealthValue[];
}

const INITIAL: OuraState = {
  connection: null,
  loaded: false,
  phase: 'idle',
  lastSyncAt: null,
  error: null,
  latest: [],
};

let state: OuraState = INITIAL;
const listeners = new Set<() => void>();

function set(patch: Partial<OuraState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function ouraState(): OuraState {
  return state;
}

export function useOura(): OuraState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

let auth: { userId: string; accessToken: string } | null = null;

/** Who's signed in; a different person (or none) starts from nothing. */
export function setOuraAuth(next: { userId: string; accessToken: string } | null): void {
  if (next?.userId !== auth?.userId) {
    state = INITIAL;
    listeners.forEach((listener) => listener());
  }
  auth = next;
}

/** Connected (or bringing its history in), not waiting to be reconnected. */
export function ouraConnected(s: OuraState = state): boolean {
  return s.connection !== null && s.connection.status !== 'disconnected';
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message || error.name : String(error);
}

async function fetchConnection(): Promise<OuraConnection | null> {
  const { data, error } = await supabase
    .from('health_connections')
    .select('status, devices, granted, last_synced_at, last_error')
    .eq('provider', 'oura')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    status: data.status,
    devices: data.devices ?? [],
    granted: data.granted ?? [],
    lastSyncedAt: data.last_synced_at,
    lastError: data.last_error,
  };
}

async function fetchLatest(now = new Date()): Promise<LatestHealthValue[]> {
  const { data, error } = await supabase
    .from('health_daily_metrics')
    .select('metric, day, value')
    .eq('source', 'oura')
    .gte('day', localDayKey(addDays(now, -6)))
    .order('day', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  const latest = new Map<string, LatestHealthValue>();
  for (const row of data ?? []) {
    if (!latest.has(row.metric)) {
      latest.set(row.metric, { metric: row.metric, day: row.day, value: Number(row.value) });
    }
  }
  return [...latest.values()];
}

/** What's kept: their connection and the last week's figures. */
export async function refreshOura(): Promise<void> {
  try {
    const [connection, latest] = await Promise.all([fetchConnection(), fetchLatest()]);
    const synced = connection?.lastSyncedAt ?? null;
    set({
      connection,
      latest,
      loaded: true,
      // A sync the server finished by itself (the first 90 days, a webhook) is news to Health.
      ...(synced && synced !== state.connection?.lastSyncedAt ? { lastSyncAt: synced } : {}),
    });
  } catch (error) {
    set({ loaded: true, error: messageOf(error) });
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** While the server brings the first 90 days in: the connection read again until it's done. */
async function followFirstSync(): Promise<void> {
  const until = Date.now() + SYNCING_POLL_FOR_MS;
  await refreshOura();
  while (state.connection?.status === 'syncing' && Date.now() < until) {
    await wait(SYNCING_POLL_MS);
    await refreshOura();
  }
}

/**
 * Connects their ring: Oura's sign-in in an in-app browser (they choose what to share), then the
 * first 90 days, which the server brings in -- or, in development with the sandbox ring, connected
 * at once. Says whether it's connected.
 */
export async function connectOura(): Promise<boolean> {
  if (!auth || state.phase !== 'idle') return false;
  set({ phase: 'connecting', error: null });
  try {
    const { url } = await startOuraConnect(auth.accessToken);
    if (url) {
      // Loaded as it's needed (as health/healthKit.ts does): most of the app never opens it.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const WebBrowser = require('expo-web-browser') as typeof import('expo-web-browser');
      const result = await WebBrowser.openAuthSessionAsync(url, OURA_RETURN_URL);
      if (result.type !== 'success') return false;
      // Read by hand: React Native's URL can't be counted on for a custom scheme's query.
      const outcome = /[?&]result=([a-z]+)/.exec(result.url)?.[1] ?? null;
      if (outcome === 'denied') return false;
      if (outcome !== 'connected') {
        set({ error: 'Oura couldn’t be connected. Try again in a moment.' });
        return false;
      }
    }
    set({ phase: 'syncing' });
    await followFirstSync();
    return ouraConnected();
  } catch (error) {
    set({ error: messageOf(error) });
    return false;
  } finally {
    set({ phase: 'idle' });
  }
}

/** A re-read of the last two days: as the app comes to the front, or Sync Now. */
export async function syncOura(trigger: OuraTrigger): Promise<void> {
  if (!auth || state.phase !== 'idle' || !ouraConnected()) return;
  const { accessToken } = auth;
  if (trigger === 'manual') set({ phase: 'syncing', error: null });
  try {
    const { synced } = await syncOuraOnServer(accessToken, trigger);
    await refreshOura();
    if (synced) set({ lastSyncAt: new Date().toISOString() });
  } catch (error) {
    // As the app opens it's quiet: the next time catches up. Sync Now says why.
    if (trigger === 'manual') set({ error: messageOf(error) });
  } finally {
    if (trigger === 'manual') set({ phase: 'idle' });
  }
}

/** Withdraws access at Oura and deletes the ring's history (Harbir's call). True once done. */
export async function disconnectOura(): Promise<boolean> {
  if (!auth) return false;
  set({ phase: 'disconnecting', error: null });
  try {
    await disconnectOuraOnServer(auth.accessToken);
    await refreshOura();
    set({ lastSyncAt: new Date().toISOString() });
    return true;
  } catch (error) {
    set({ error: messageOf(error) });
    return false;
  } finally {
    set({ phase: 'idle' });
  }
}
