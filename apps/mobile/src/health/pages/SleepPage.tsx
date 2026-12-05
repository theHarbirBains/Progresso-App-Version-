import { StyleSheet, View } from 'react-native';
import { FigureLine } from '../../design/FigureLine';
import { HeroFigure } from '../../design/StatStrip';
import { Text } from '../../design/Text';
import { dayFromKey } from '../../lib/dayKey';
import { hoursAfterSixPm, shortDay } from '../data/healthSummary';
import { clockTime, hasWearable, hoursMinutes } from '../preview/healthCatalog';
import {
  CHALK_BAR,
  Columns,
  SleepWindows,
  StackedBar,
  STAGE_COLORS,
  stageParts,
} from '../preview/healthCharts';
import { HealthNote, HealthPart, HealthPrompt, SourceTag } from '../preview/healthParts';
import { Needs, type PageProps, pageStyles } from './pageParts';

// Sleep (Health's deeper pages): the night as the one big figure, then its stages, its naps,
// bed and wake across the week, the last 7 nights and the nights before.

const STAGE_NAMES: Record<string, string> = { deep: 'Deep', rem: 'REM', awake: 'Awake' };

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
  const weekNights = week.map((day) => summary.nights.find((n) => n.day === day) ?? null);
  const weekAsleep = weekNights.map((n) => (n?.asleepS != null ? n.asleepS / 3600 : null));
  const windows = weekNights
    .filter((n): n is NonNullable<typeof n> => n !== null)
    .map((n) => ({
      day: dayFromKey(n.day).toLocaleDateString('en-US', { weekday: 'short' }),
      bed: Math.max(0, hoursAfterSixPm(n.start, n.day)),
      wake: Math.min(18, hoursAfterSixPm(n.end, n.day)),
    }));
  const awake =
    night.inBedS !== null && night.asleepS !== null
      ? Math.max(0, night.inBedS - night.asleepS)
      : null;
  // The night's bar: its stages where its source gave them, else asleep against awake.
  const bar =
    parts.length > 0
      ? parts.slice().reverse()
      : night.asleepS !== null && awake !== null
        ? [
            { key: 'asleep', value: night.asleepS, color: CHALK_BAR },
            { key: 'awake', value: awake, color: STAGE_COLORS.awake },
          ]
        : null;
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
        {bar ? <StackedBar height={10} parts={bar} /> : null}
        <SourceTag label={night.source} />
      </View>

      {parts.length > 0 ? (
        <HealthPart title="Stages" testID="health-sleep-stages">
          <View>
            {parts
              .slice()
              .reverse()
              .map((part, i) => (
                <View key={part.key} style={[pageStyles.listRow, i > 0 && pageStyles.divider]}>
                  <View style={[styles.swatch, { backgroundColor: STAGE_COLORS[part.key] }]} />
                  <Text style={[pageStyles.listLabel, pageStyles.flex]}>
                    {/* Apple calls light sleep "Core". */}
                    {part.key === 'light'
                      ? night.source === 'Apple Watch'
                        ? 'Core'
                        : 'Light'
                      : STAGE_NAMES[part.key]}
                  </Text>
                  <Text style={pageStyles.listFigure}>{hoursMinutes(part.value)}</Text>
                </View>
              ))}
          </View>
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

      {windows.length > 1 ? (
        <HealthPart title="Bed and wake">
          <SleepWindows nights={windows} color={accent} />
          <HealthNote>Each night from bedtime to waking, 6 PM to noon.</HealthNote>
        </HealthPart>
      ) : null}

      <HealthPart title="Last 7 nights" testID="health-sleep-week">
        <Columns
          values={weekAsleep}
          labels={week.map((day) =>
            dayFromKey(day).toLocaleDateString('en-US', { weekday: 'narrow' }),
          )}
          highlight={weekAsleep.length - 1}
          height={72}
          color={accent}
          gap={8}
        />
        <HealthNote>Hours asleep. A night with nothing logged is left empty.</HealthNote>
      </HealthPart>

      <HealthPart title="History">
        <View>
          {summary.nights
            .slice(-5)
            .reverse()
            .map((n, i) => (
              <View key={n.day} style={[pageStyles.listRow, i > 0 && pageStyles.divider]}>
                <Text style={[pageStyles.listLabel, pageStyles.flex]}>
                  {n.day === today ? 'Last night' : shortDay(n.day, today)}
                </Text>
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

const styles = StyleSheet.create({
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
});
