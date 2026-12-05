import { View } from 'react-native';
import { hasData, metricInfo, readingFor } from '../data/healthSummary';
import { hasWearable, type MetricKey, metricsFor } from '../preview/healthCatalog';
import { HealthNote, HealthPart, HealthPrompt, MetricRow } from '../preview/healthParts';
import { Needs, type PageProps, pageStyles } from './pageParts';

// The heart (Health's deeper pages): each heart metric their devices measure, against its usual.

const HEART_KEYS: MetricKey[] = [
  'restingHr',
  'hrv',
  'heartRate',
  'respiratory',
  'bloodOxygen',
  'temperature',
  'vo2max',
  'hrRecovery',
];

export function HeartPage({ setup, summary, open }: PageProps) {
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-heart-none"
        title="Heart data comes from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
      />
    );
  }
  const last = summary.days.length - 1;
  const available = new Set(metricsFor(setup));
  const keys = HEART_KEYS.filter(
    (key) => available.has(key) && hasData(summary, metricInfo(key, summary).stored),
  );
  if (keys.length === 0) {
    return (
      <HealthPrompt
        testID="health-heart-empty"
        title="Nothing from your watch or ring yet"
        body="Wear it through a day and a night, and it fills in as it syncs."
      />
    );
  }
  return (
    <>
      <HealthPart first testID="health-heart">
        <View>
          {keys.map((key, i) => (
            <MetricRow
              key={key}
              testID={`health-heart-${key}`}
              reading={readingFor(key, summary, last)}
              divider={i > 0}
              onPress={() => open('metric', key)}
            />
          ))}
        </View>
      </HealthPart>
      <HealthNote style={pageStyles.pageNote}>
        Each against your usual, from the 30 days before (the 7 days before while it’s learned). For
        general fitness, not medical advice. Tap a figure for what it means.
      </HealthNote>
    </>
  );
}
