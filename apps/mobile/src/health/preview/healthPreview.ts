import type { MetricKey } from './healthCatalog';

/**
 * Health itself (the Health & Wearables brief: real data since Phase 5, your usual and insights
 * since Phase 6) -- on for everyone since Harbir switched it on, 2026-12-05, after showing only in
 * development builds. Turned false, Progress's Health tab is the steps alone. (Its name is from
 * Phase 1's prototype.)
 */
export const HEALTH_PREVIEW_ENABLED: boolean = true;

/** Health's pages beyond the overview. */
export type HealthPage =
  | 'recovery'
  | 'sleep'
  | 'activity'
  | 'heart'
  | 'training'
  | 'devices'
  | 'metric'
  | 'insights'
  | 'setup';

export const HEALTH_PAGE_TITLES: Record<HealthPage, string> = {
  recovery: 'Recovery',
  sleep: 'Sleep',
  activity: 'Activity',
  heart: 'Heart',
  training: 'Training & Recovery',
  devices: 'Devices',
  metric: 'Metric',
  insights: 'Insights',
  setup: 'Set Up Health',
};

export interface HealthPreviewParams {
  page: HealthPage;
  metric?: MetricKey;
}
