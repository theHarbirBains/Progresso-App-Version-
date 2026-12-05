import { View } from 'react-native';
import { StatStrip } from '../../design/StatStrip';
import { StepsSection } from '../../progress/StepsSection';
import { seriesOf } from '../data/healthSummary';
import { anyDevice, hasWearable } from '../preview/healthCatalog';
import { HealthNote, HealthPart } from '../preview/healthParts';
import { Needs, type PageProps } from './pageParts';

// Activity (Health's deeper pages): steps from Apple Health on this phone, then a watch's or
// ring's day -- active calories, exercise and distance.

export function ActivityPage({ setup, summary, accent, open }: PageProps) {
  if (!setup || !anyDevice(setup)) {
    return (
      <Needs
        testID="health-activity-none"
        title="Activity comes from your phone, a watch or a ring"
        label="Set Up Health"
        onPress={() => open('setup')}
      />
    );
  }
  const today = (stored: string): number | null => {
    if (!summary) return null;
    return seriesOf(summary, stored)[summary.days.length - 1] ?? null;
  };
  const distance = today('distance_m');
  const calories = today('active_energy_kcal');
  const exercise = today('exercise_min');
  return (
    <>
      {/* Steps: Apple Health's, read on this phone -- Progress's own steps, as they are there. */}
      <View testID="health-activity-steps">
        <StepsSection accentColor={accent} embedded />
      </View>

      {summary && hasWearable(setup) ? (
        <HealthPart title="Today" testID="health-activity-today">
          <StatStrip
            figures={[
              {
                value: calories !== null ? Math.round(calories).toLocaleString('en-US') : '—',
                label: 'Active Cal',
              },
              { value: exercise !== null ? `${Math.round(exercise)} min` : '—', label: 'Exercise' },
              {
                value: distance !== null ? `${(distance / 1000).toFixed(1)} km` : '—',
                label: 'Distance',
              },
            ]}
          />
          <HealthNote>Active calories count all of today’s movement, not just workouts.</HealthNote>
        </HealthPart>
      ) : null}
    </>
  );
}
