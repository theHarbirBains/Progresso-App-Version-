import { StyleSheet, View } from 'react-native';
import { AppHeader } from '../design/AppHeader';
import { Screen } from '../design/Screen';
import { Skeleton } from '../design/Skeleton';
import { radii, spacing } from '../design/theme';
import { useHealthData } from '../health/data/useHealthData';
import { useHealthSetup } from '../health/data/useHealthSetup';
import { ActivityPage } from '../health/pages/ActivityPage';
import { DevicesPage } from '../health/pages/DevicesPage';
import { HeartPage } from '../health/pages/HeartPage';
import { InsightsPage } from '../health/pages/InsightsPage';
import { MetricPage } from '../health/pages/MetricPage';
import { RecoveryPage } from '../health/pages/RecoveryPage';
import { SetupPage } from '../health/pages/SetupPage';
import { SleepPage } from '../health/pages/SleepPage';
import { TrainingPage } from '../health/pages/TrainingPage';
import { metricInfo } from '../health/data/healthSummary';
import { OURA_OPEN } from '../health/oura/ouraAvailability';
import { ouraConnected, useOura } from '../health/oura/ouraStore';
import { hasWearable, type MetricKey } from '../health/preview/healthCatalog';
import { HealthFailed } from '../health/preview/healthParts';
import { HEALTH_PAGE_TITLES, type HealthPage } from '../health/preview/healthPreview';
import { useAppleHealthSync } from '../health/sync/appleHealthSyncStore';
import type { RootStackScreenProps } from '../navigation/types';
import { useAppTheme } from '../theme/appThemeContext';

type Props = RootStackScreenProps<'HealthPreview'>;

// The pages that read what Health keeps; the rest (Set Up Health, Devices, Training) don't wait.
const READS: HealthPage[] = [
  'recovery',
  'sleep',
  'activity',
  'heart',
  'training',
  'metric',
  'insights',
];

/**
 * One of Health's deeper pages -- Recovery, Sleep, Activity, Heart, Training & Recovery, Devices,
 * a metric's own page, Insights, or Set Up Health -- opened from Health on Progress, each made for
 * the devices someone said they use, from what Health keeps for them (Phases 5 and 6). Development builds
 * only for now (health/preview/healthPreview.ts).
 */
export function HealthPreviewScreen({ navigation, route }: Props) {
  const accent = useAppTheme().accent.accent;
  const health = useHealthSetup();
  const sync = useAppleHealthSync();
  const oura = useOura();
  const { page, metric } = route.params;
  const setup = health.setup;
  // What's kept comes from Apple Health's sync or an Oura Ring (development builds).
  const connected =
    (sync.connection !== null && sync.connection.status !== 'disconnected') ||
    (OURA_OPEN && setup?.oura === true && ouraConnected(oura));
  const reads = READS.includes(page) && setup !== null && hasWearable(setup) && connected;
  const data = useHealthData(reads);
  const open = (next: HealthPage, nextMetric?: MetricKey) =>
    navigation.push('HealthPreview', { page: next, metric: nextMetric });
  const title =
    page === 'metric' && metric ? metricInfo(metric, data.summary).name : HEALTH_PAGE_TITLES[page];
  const pageProps = {
    setup,
    summary: data.summary,
    accent,
    open,
    reload: data.retry,
    connectAppleHealth: () => navigation.navigate('AppleHealthConnect'),
  };
  const waiting = !health.loaded || (reads && data.summary === null && data.loading);
  const failed = health.error ?? (reads && data.summary === null ? data.error : null);
  return (
    <Screen
      scrollTestID="health-preview-scroll"
      contentContainerStyle={styles.content}
      header={
        <AppHeader
          title={title}
          onBack={() => navigation.goBack()}
          testID="health-preview-header"
        />
      }
    >
      {failed ? (
        <HealthFailed
          testID="health-page-error"
          style={styles.state}
          message={failed}
          onRetry={health.error ? health.retry : data.retry}
        />
      ) : waiting ? (
        <View
          testID="health-page-loading"
          style={styles.loading}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Reading your health data"
        >
          <Skeleton width={140} height={36} radius={radii.sm} />
          <Skeleton width={220} height={14} radius={radii.sm} />
          <View style={styles.loadingRows}>
            <Skeleton width={120} height={20} radius={radii.sm} />
            <Skeleton height={44} radius={radii.sm} />
            <Skeleton height={44} radius={radii.sm} />
          </View>
        </View>
      ) : (
        <>
          {page === 'recovery' ? <RecoveryPage {...pageProps} /> : null}
          {page === 'sleep' ? <SleepPage {...pageProps} /> : null}
          {page === 'activity' ? <ActivityPage {...pageProps} /> : null}
          {page === 'heart' ? <HeartPage {...pageProps} /> : null}
          {page === 'training' ? <TrainingPage {...pageProps} /> : null}
          {page === 'devices' ? <DevicesPage {...pageProps} /> : null}
          {page === 'metric' && metric ? <MetricPage {...pageProps} metric={metric} /> : null}
          {page === 'insights' ? <InsightsPage {...pageProps} /> : null}
          {page === 'setup' ? (
            <SetupPage {...pageProps} onSave={health.save} onDone={() => navigation.goBack()} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Each page's parts carry their own room (sections on hairlines, Meet Day), inside the screen's
  // 16pt gutter -- Set Up Health's answer rows reach back out to the edge through it.
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  loading: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  loadingRows: {
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  state: {
    paddingVertical: spacing.lg,
  },
});
