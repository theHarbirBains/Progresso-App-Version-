import { HealthOverview } from '../health/preview/HealthOverview';
import type { MetricKey } from '../health/preview/healthCatalog';
import { HEALTH_PREVIEW_ENABLED, type HealthPage } from '../health/preview/healthPreview';
import { StepsSection } from './StepsSection';

/**
 * Progress's Health tab. A release build's is the steps alone -- Apple Health's, on this phone.
 * A development build shows Health itself (Phase 5 of the Health & Wearables brief: what Health
 * keeps, made for the devices someone said they use), which never reaches TestFlight or the App
 * Store until Harbir switches it on.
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
  /** Whether Health itself shows -- development builds only. */
  preview?: boolean;
}) {
  return preview ? (
    <HealthOverview accent={accent} onOpen={onOpen} connectAppleHealth={connectAppleHealth} />
  ) : (
    <StepsSection accentColor={accent} />
  );
}
