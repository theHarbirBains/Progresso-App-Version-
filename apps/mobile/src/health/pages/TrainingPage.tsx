import { useMemo } from 'react';
import { StatTiles, type StatTile } from '../../design/StatTiles';
import { addDays, dayKey } from '../../lib/dayKey';
import { fromKg } from '../../lib/units';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import {
  computeWeeklySetCounts,
  computeWeeklyVolumeKg,
  computeWeeklyWorkoutCounts,
} from '../../progress/trainingOverTime';
import { useProgressTheme } from '../../progress/useProgressTheme';
import { averageBetween, averageOf, metricInfo } from '../data/healthSummary';
import { hasWearable, hoursMinutes } from '../preview/healthCatalog';
import { HealthNote, HealthPart } from '../preview/healthParts';
import { type PageProps } from './pageParts';

// Training & Recovery (Health's deeper pages): this week's training against last week, then the
// last 4 weeks' averages beside a watch's or ring's sleep and HRV -- square widgets (Harbir's ask,
// 2026-12-05: no bar charts).

const TRAINING_WEEKS = 4;

export function TrainingPage({ setup, summary }: PageProps) {
  const { allWorkouts, allSetHistory } = useAllTimeStats();
  const { weightUnit } = useProgressTheme();
  const wearable = setup !== null && hasWearable(setup) && summary !== null;
  const weeks = useMemo(() => {
    const volume = computeWeeklyVolumeKg(allSetHistory, TRAINING_WEEKS);
    const workouts = computeWeeklyWorkoutCounts(allWorkouts, TRAINING_WEEKS);
    const sets = computeWeeklySetCounts(allSetHistory, TRAINING_WEEKS);
    return volume.map((week, i) => {
      const start = new Date(week.weekStart);
      const from = dayKey(start);
      const to = dayKey(addDays(start, 6));
      return {
        label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        volume: fromKg(week.value, weightUnit),
        workouts: workouts[i]?.value ?? 0,
        sets: sets[i]?.value ?? 0,
        sleep: summary ? averageBetween(summary, 'sleep_asleep_s', from, to) : null,
        hrv: summary ? averageBetween(summary, metricInfo('hrv', summary).stored, from, to) : null,
      };
    });
  }, [allSetHistory, allWorkouts, summary, weightUnit]);
  const latest = weeks[weeks.length - 1]!;
  const before = weeks[weeks.length - 2];
  const volumeText = (v: number) =>
    v >= 1000 ? `${(v / 1000).toFixed(1)}k ${weightUnit}` : `${Math.round(v)} ${weightUnit}`;
  const thisWeek: StatTile[] = [
    {
      key: 'workouts',
      testID: 'health-training-week-workouts',
      label: 'Workouts',
      value: `${latest.workouts}`,
      note: before ? `${before.workouts} last week` : null,
    },
    {
      key: 'volume',
      testID: 'health-training-week-volume',
      label: 'Weight lifted',
      value: volumeText(latest.volume),
      note: before ? `${volumeText(before.volume)} last week` : null,
    },
    {
      key: 'sets',
      testID: 'health-training-week-sets',
      label: 'Working sets',
      value: `${latest.sets}`,
      note: before ? `${before.sets} last week` : null,
    },
  ];
  const average = (values: (number | null)[]) => averageOf(values);
  const sleep = wearable ? average(weeks.map((w) => w.sleep)) : null;
  const hrv = wearable ? average(weeks.map((w) => w.hrv)) : null;
  const perWeek: StatTile[] = [
    {
      key: 'workouts',
      testID: 'health-training-Workouts',
      label: 'Workouts a week',
      value: String(Number(average(weeks.map((w) => w.workouts))!.toFixed(1))),
    },
    {
      key: 'volume',
      testID: 'health-training-Volume',
      label: 'Lifted a week',
      value: volumeText(average(weeks.map((w) => w.volume))!),
    },
    ...(sleep !== null
      ? [
          {
            key: 'sleep',
            testID: 'health-training-Sleep',
            label: 'Sleep a night',
            value: hoursMinutes(sleep),
            note: latest.sleep !== null ? `This week ${hoursMinutes(latest.sleep)}` : null,
          },
        ]
      : []),
    ...(hrv !== null
      ? [
          {
            key: 'hrv',
            testID: 'health-training-HRV',
            label: 'HRV',
            value: String(Math.round(hrv)),
            unit: 'ms',
            note: latest.hrv !== null ? `This week ${Math.round(latest.hrv)} ms` : null,
          },
        ]
      : []),
  ];
  return (
    <>
      <HealthPart first title="This week">
        <StatTiles testID="health-training-this-week" tiles={thisWeek} />
      </HealthPart>

      <HealthPart title="Last 4 weeks" testID="health-training-weeks">
        <StatTiles tiles={perWeek} />
        <HealthNote>
          {perWeek.length > 2
            ? 'Averages a week from Monday: training from Progresso, sleep and HRV from your watch or ring.'
            : 'Averages a week from Monday, from your training in Progresso.'}
        </HealthNote>
      </HealthPart>
    </>
  );
}
