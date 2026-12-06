import { View } from 'react-native';
import { FigureLine } from '../../design/FigureLine';
import { HeroFigure } from '../../design/StatStrip';
import { StatTiles, type StatTile } from '../../design/StatTiles';
import { Text } from '../../design/Text';
import { hoursAfterSixPm, shortDay } from '../data/healthSummary';
import { clockTime, hasWearable, hoursMinutes } from '../preview/healthCatalog';
import { stageParts } from '../preview/healthCharts';
import { HealthNote, HealthPart, HealthPrompt, SourceTag } from '../preview/healthParts';
import { Needs, type PageProps, pageStyles } from './pageParts';

// Sleep (Health's deeper pages): the night as the one big figure, then its stages, its naps, and
// the last 7 nights -- as square widgets (Harbir's ask, 2026-12-05: no bar charts): how long on
// average, the longest and shortest, the usual bedtime and waking -- and the nights before.

const STAGE_NAMES: Record<string, string> = { deep: 'Deep', rem: 'REM', awake: 'Awake' };

/** A clock time that's `hours` after 6 PM ("10:45 PM"). */
function afterSixPm(hours: number): string {
  const at = new Date(2000, 0, 1, 18, 0, 0, 0);
  at.setTime(at.getTime() + Math.round(hours * 60) * 60_000);
  return clockTime(at);
}

export function SleepPage({ setup, summary, accent, open }: PageProps) {
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-sleep-none"
        title="Sleep comes from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
      />
    );
  }
  const today = summary.days[summary.days.length - 1]!;
  const night = summary.nights[summary.nights.length - 1];
  if (!night) {
    return (
      <HealthPrompt
        testID="health-sleep-empty"
        title="No nights yet"
        body="Wear your watch or ring to bed, and the night shows here once it syncs."
      />
    );
  }
  const parts = stageParts(night);
  const naps = summary.naps.filter((nap) => nap.day === night.day);
  const week = summary.days.slice(-7);
  const weekNights = week
    .map((day) => summary.nights.find((n) => n.day === day) ?? null)
    .filter((n): n is NonNullable<typeof n> => n !== null);
  const slept = weekNights.filter((n) => n.asleepS !== null);
  const longest = slept.reduce<(typeof slept)[number] | null>(
    (best, n) => (!best || n.asleepS! >= best.asleepS! ? n : best),
    null,
  );
  const shortest = slept.reduce<(typeof slept)[number] | null>(
    (least, n) => (!least || n.asleepS! <= least.asleepS! ? n : least),
    null,
  );
  const average = (values: number[]) =>
    values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
  const averageAsleep = average(slept.map((n) => n.asleepS!));
  const bedtime = average(weekNights.map((n) => hoursAfterSixPm(n.start, n.day)));
  const waking = average(weekNights.map((n) => hoursAfterSixPm(n.end, n.day)));
  const nightName = (day: string) => (day === today ? 'Last night' : shortDay(day, today));
  const weekTiles: StatTile[] = [
    ...(averageAsleep !== null
      ? [
          {
            key: 'average',
            testID: 'health-sleep-average',
            label: 'Average asleep',
            value: hoursMinutes(averageAsleep),
            note: `${weekNights.length} of 7 nights logged`,
          },
        ]
      : []),
    ...(bedtime !== null && waking !== null && weekNights.length > 1
      ? [
          {
            key: 'bedtime',
            testID: 'health-sleep-bedtime',
            label: 'Usual bedtime',
            value: afterSixPm(bedtime),
            note: `Up around ${afterSixPm(waking)}`,
          },
        ]
      : []),
    ...(longest && slept.length > 1
      ? [
          {
            key: 'longest',
            testID: 'health-sleep-longest',
            label: 'Longest',
            value: hoursMinutes(longest.asleepS!),
            note: nightName(longest.day),
          },
          {
            key: 'shortest',
            testID: 'health-sleep-shortest',
            label: 'Shortest',
            value: hoursMinutes(shortest!.asleepS!),
            note: nightName(shortest!.day),
          },
        ]
      : []),
  ];
  const stagesTotal = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <>
      {/* The one big figure: the night's sleep, its time in bed and hours one line under it. */}
      <View testID="health-sleep-hero" style={pageStyles.hero}>
        <HeroFigure
          testID="health-sleep-asleep"
          value={night.asleepS !== null ? hoursMinutes(night.asleepS) : '—'}
          label={
            night.day === today ? 'Asleep last night' : `Asleep · ${shortDay(night.day, today)}`
          }
        />
        <FigureLine
          figures={[
            ...(night.inBedS !== null
              ? [{ value: hoursMinutes(night.inBedS), words: 'in bed' }]
              : []),
            { value: `${clockTime(night.start)} – ${clockTime(night.end)}` },
          ]}
        />
        <SourceTag label={night.source} />
      </View>

      {parts.length > 0 ? (
        <HealthPart title="Stages" testID="health-sleep-stages">
          <StatTiles
            tiles={parts
              .slice()
              .reverse()
              .map((part) => ({
                key: part.key,
                testID: `health-sleep-stage-${part.key}`,
                // Apple calls light sleep "Core".
                label:
                  part.key === 'light'
                    ? night.source === 'Apple Watch'
                      ? 'Core'
                      : 'Light'
                    : (STAGE_NAMES[part.key] ?? part.key),
                value: hoursMinutes(part.value),
                note:
                  stagesTotal > 0
                    ? `${Math.round((part.value / stagesTotal) * 100)}% of the night`
                    : null,
              }))}
          />
        </HealthPart>
      ) : null}

      {naps.length > 0 ? (
        <HealthPart title="Naps" testID="health-sleep-naps">
          <View>
            {naps.map((nap, i) => (
              <View
                key={nap.start.toISOString()}
                testID={`health-sleep-nap-${i}`}
                style={[pageStyles.listRow, i > 0 && pageStyles.divider]}
                accessible
                accessibilityLabel={`Nap, ${clockTime(nap.start)} to ${clockTime(nap.end)}, ${hoursMinutes(nap.asleepS ?? nap.inBedS ?? 0)}`}
              >
                <Text style={[pageStyles.listLabel, pageStyles.flex]}>
                  {clockTime(nap.start)} – {clockTime(nap.end)}
                </Text>
                <Text style={pageStyles.listFigure}>
                  {hoursMinutes(nap.asleepS ?? nap.inBedS ?? 0)}
                </Text>
              </View>
            ))}
          </View>
          <HealthNote>Apart from the night: never added to its sleep.</HealthNote>
        </HealthPart>
      ) : null}

      {weekTiles.length > 0 ? (
        <HealthPart title="Last 7 Nights" testID="health-sleep-week">
          <StatTiles tiles={weekTiles} />
        </HealthPart>
      ) : null}

      <HealthPart title="History">
        <View>
          {summary.nights
            .slice(-5)
            .reverse()
            .map((n, i) => (
              <View key={n.day} style={[pageStyles.listRow, i > 0 && pageStyles.divider]}>
                <Text style={[pageStyles.listLabel, pageStyles.flex]}>{nightName(n.day)}</Text>
                <Text style={pageStyles.listFigure}>
                  {n.asleepS !== null ? hoursMinutes(n.asleepS) : '—'}
                </Text>
              </View>
            ))}
        </View>
      </HealthPart>
    </>
  );
}
