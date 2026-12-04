import type { MetricKey } from './healthCatalog';

/**
 * Health (the Health & Wearables brief, now Phase 5: real data) shows only in development builds
 * -- Expo Go and dev clients -- until Harbir switches it on for everyone; TestFlight and the App
 * Store keep the steps alone. (Its name is from Phase 1's prototype.)
 */
export const HEALTH_PREVIEW_ENABLED: boolean = __DEV__;

/** Health's pages beyond the overview. */
export type HealthPage =
  'recovery' | 'sleep' | 'activity' | 'heart' | 'training' | 'devices' | 'metric' | 'setup';

export const HEALTH_PAGE_TITLES: Record<HealthPage, string> = {
  recovery: 'Recovery',
  sleep: 'Sleep',
  activity: 'Activity',
  heart: 'Heart',
  training: 'Training & Recovery',
  devices: 'Devices',
  metric: 'Metric',
  setup: 'Set Up Health',
};

export interface HealthPreviewParams {
  page: HealthPage;
  metric?: MetricKey;
}
