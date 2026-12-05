import { HealthOverview } from '../health/preview/HealthOverview';
import type { MetricKey } from '../health/preview/healthCatalog';
import { HEALTH_PREVIEW_ENABLED, type HealthPage } from '../health/preview/healthPreview';
import { StepsSection } from './StepsSection';

/**
 * Progress's Health tab: Health itself (Phase 5 of the Health & Wearables brief: what Health
 * keeps, made for the devices someone said they use) -- on for everyone since Harbir switched it
 * on, 2026-12-05. With HEALTH_PREVIEW_ENABLED false it would be the steps alone, Apple Health's,
 * on this phone.
 */
export function HealthSection({
  accent,
  onOpen,
  connectAppleHealth,
  preview = HEALTH_PREVIEW_ENABLED,
}: {
  accent: string;
  onOpen: (page: HealthPage, metric?: MetricKey) => void;
  /** Opens Connect Apple Health (sync). */
  connectAppleHealth: () => void;
  /** Whether Health itself shows (HEALTH_PREVIEW_ENABLED -- everyone's since 2026-12-05). */
  preview?: boolean;
}) {
  return preview ? (
    <HealthOverview accent={accent} onOpen={onOpen} connectAppleHealth={connectAppleHealth} />
  ) : (
    <StepsSection accentColor={accent} />
  );
}
