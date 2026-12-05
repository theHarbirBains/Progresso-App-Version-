import { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from '../../design/Text';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import { insightsFor, trainingDaysOf } from '../data/insights';
import { hasWearable, metricsFor } from '../preview/healthCatalog';
import { HealthNote, HealthPart, InsightRow } from '../preview/healthParts';
import { Needs, type PageProps, pageStyles } from './pageParts';

// Insights (Health's deeper pages): what their own data shows, never why or what to do.

export function InsightsPage({ setup, summary, open }: PageProps) {
  const { allWorkouts } = useAllTimeStats();
  const insights = useMemo(
    () =>
      setup && summary ? insightsFor(summary, trainingDaysOf(allWorkouts), metricsFor(setup)) : [],
    [setup, summary, allWorkouts],
  );
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-insights-none"
        title="Insights come from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
      />
    );
  }
  return (
    <>
      <HealthPart first testID="health-insights">
        {insights.length > 0 ? (
          <View>
            {insights.map((insight, i) => (
              <InsightRow
                key={insight.id}
                testID={`health-insight-${insight.id}`}
                insight={insight}
                divider={i > 0}
              />
            ))}
          </View>
        ) : (
          <Text testID="health-insights-empty" style={pageStyles.body}>
            Nothing stands out yet. Insights come once there are a few weeks of your own data.
          </Text>
        )}
      </HealthPart>
      <HealthNote style={pageStyles.pageNote}>
        What your own data shows, never why or what to do. For general fitness, not medical advice.
      </HealthNote>
    </>
  );
}
