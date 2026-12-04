import { request } from './apiClient';

// Health data's writes go through the API (apps/api/src/health-data), which checks every value and
// saves a sync whole; reading is straight from Supabase under RLS. Phase 3 of the Health &
// Wearables brief: Apple Health, from a development build only for now.

export type AppleHealthTrigger = 'connect' | 'app_open' | 'background' | 'manual' | 'backfill';

export interface AppleHealthImport {
  trigger: AppleHealthTrigger;
  values: { day: string; metric: string; value: number; unit: string }[];
  cleared: { day: string; metric: string }[];
  sleep: {
    sourceRef: string;
    startedAt: string;
    endedAt: string;
    inBedS?: number;
    asleepS?: number;
    awakeS?: number;
    remS?: number;
    lightS?: number;
    deepS?: number;
    device?: string;
    /** A nap: kept apart from the night, never in its totals. */
    isNap?: boolean;
  }[];
  clearedSleep: string[];
  devices: string[];
}

export interface AppleHealthImportResult {
  runId: string;
  upserted: number;
  refused: { kind: 'value' | 'cleared' | 'sleep'; index: number; reason: string }[];
}

/** 90 days of everything is a big sync: the server gets longer than usual to save it. */
const IMPORT_TIMEOUT_MS = 45_000;

export function importAppleHealth(
  accessToken: string,
  sync: AppleHealthImport,
): Promise<AppleHealthImportResult> {
  return request<AppleHealthImportResult>(
    '/api/v1/health-data/apple/import',
    accessToken,
    { method: 'POST', body: JSON.stringify(sync) },
    { timeoutMs: IMPORT_TIMEOUT_MS },
  );
}

/** Stops Apple Health syncing: its history kept, or deleted with it. */
export function disconnectAppleHealth(
  accessToken: string,
  deleteHistory: boolean,
): Promise<{ disconnected: true; deleted: number }> {
  return request<{ disconnected: true; deleted: number }>(
    '/api/v1/health-data/apple/disconnect',
    accessToken,
    { method: 'POST', body: JSON.stringify({ deleteHistory }) },
  );
}

// Oura Ring (Phase 4): the server signs in to Oura and reads it; the app only starts and stops it.

export type OuraTrigger = 'app_open' | 'manual';

/** Oura's sign-in address to open -- or none, where the development sandbox ring connects at once. */
export function startOuraConnect(accessToken: string): Promise<{ url: string | null }> {
  return request<{ url: string | null }>('/api/v1/health-data/oura/connect', accessToken, {
    method: 'POST',
  });
}

/** A re-read of the last two days (at most every 15 minutes as the app opens; Sync Now always). */
export function syncOura(accessToken: string, trigger: OuraTrigger): Promise<{ synced: boolean }> {
  return request<{ synced: boolean }>('/api/v1/health-data/oura/sync', accessToken, {
    method: 'POST',
    body: JSON.stringify({ trigger }),
  });
}

/** Withdraws Progresso's access at Oura and deletes everything kept from the ring. */
export function disconnectOura(
  accessToken: string,
): Promise<{ disconnected: true; deleted: number }> {
  return request<{ disconnected: true; deleted: number }>(
    '/api/v1/health-data/oura/disconnect',
    accessToken,
    { method: 'POST' },
  );
}
