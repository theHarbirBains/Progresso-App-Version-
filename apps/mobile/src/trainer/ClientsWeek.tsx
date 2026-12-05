import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AttemptBox } from '../design/AttemptBox';
import { Press } from '../design/Press';
import { Text } from '../design/Text';
import { colors, minTouchTarget, spacing, typeScale } from '../design/theme';
import type { TrainerClient } from '../lib/api';
import { clientName } from './clientPicker';
import type { ClientTraining } from './clientTraining';
import { inlineFigure } from '../design/FigureLine';

// Trainer mode's week runs Sunday to Saturday (Harbir's call, 2026-12-05).
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Today in each client's `week`: Sunday 0 to Saturday 6, on the phone's own calendar. */
export function weekdayIndex(now: Date = new Date()): number {
  return now.getDay();
}

/** How many of these clients finished a workout on each day of this week, Sunday first. */
export function clientsByDay(
  clients: readonly TrainerClient[],
  training: ReadonlyMap<string, ClientTraining>,
): number[] {
  const days = Array<number>(7).fill(0);
  for (const client of clients) {
    const week = client.clientId ? training.get(client.clientId)?.week : undefined;
    week?.forEach((trained, day) => {
      if (trained) days[day] += 1;
    });
  }
  return days;
}

/**
 * Names, briefly, as a sentence: first names where that still tells them apart, at most `max`
 * of them, then how many more -- "Lee, Ana and Jo", "Lee, Ana, Jo and 2 more".
 */
export function namesLine(names: readonly string[], max = 3): string {
  const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  const firsts = names.map(first);
  const short = names.map((name, i) =>
    firsts.filter((f) => f === firsts[i]).length > 1 ? name.trim() : firsts[i],
  );
  const shown = short.slice(0, max);
  const more = short.length - shown.length;
  if (more > 0) return `${shown.join(', ')} and ${more} more`;
  if (shown.length <= 1) return shown.join('');
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/**
 * The Trainer Workspace's lead (Harbir's ask, 2026-12-05 -- the coaching figure, in Meet Day's own
 * marks rather than a dashboard's): how many of the clients you train have trained this week,
 * with their workouts; this week as the meet's attempt card -- a box a day, Sunday to Saturday,
 * holding how many trained that day, today's edged in the accent (a day with no one is an empty
 * box, never a 0); and who hasn't yet, by name, a tap showing them in the roster. Everyone
 * trained, it says so. Only shown once their training is read.
 */
export function ClientsWeek({
  clients,
  training,
  accent,
  onShowNotYet,
  now,
  testID,
}: {
  /** The clients you train, in the roster's order. */
  clients: readonly TrainerClient[];
  training: ReadonlyMap<string, ClientTraining>;
  accent: string;
  /** Shows the roster's Not Yet This Week. */
  onShowNotYet: () => void;
  now?: Date;
  testID: string;
}) {
  const thisWeek = (client: TrainerClient) =>
    client.clientId ? (training.get(client.clientId)?.thisWeek ?? 0) : 0;
  const trained = clients.filter((client) => thisWeek(client) > 0).length;
  const notYet = clients.filter((client) => thisWeek(client) === 0).map(clientName);
  const workouts = clients.reduce((sum, client) => sum + thisWeek(client), 0);
  const byDay = clientsByDay(clients, training);
  const today = weekdayIndex(now);
  const names = namesLine(notYet);

  const spokenWeek = byDay
    .slice(0, today + 1)
    .map((count, day) => {
      const name = day === today ? `${DAY_NAMES[day]}, today` : DAY_NAMES[day];
      return `${name}, ${count > 0 ? `${count} trained` : 'none'}`;
    })
    .join('; ');

  return (
    <View testID={testID} style={styles.week}>
      <View
        testID={`${testID}-hero`}
        style={styles.lead}
        accessible
        accessibilityLabel={[
          `${trained} of ${clients.length} clients trained this week`,
          workouts > 0 ? `${workouts} ${workouts === 1 ? 'workout' : 'workouts'}` : null,
        ]
          .filter(Boolean)
          .join(', ')}
      >
        <Text style={styles.value}>
          {trained}
          <Text style={styles.tail}> of {clients.length}</Text>
        </Text>
        <Text style={styles.label}>
          trained this week
          {workouts > 0 ? (
            <>
              {' · '}
              <Text testID={`${testID}-count-workouts`} style={styles.inlineFigure}>
                {workouts}
              </Text>
              {workouts === 1 ? ' workout' : ' workouts'}
            </>
          ) : null}
        </Text>
      </View>

      <View
        testID={`${testID}-days`}
        style={styles.days}
        accessible
        accessibilityLabel={`This week: ${spokenWeek}`}
      >
        {byDay.map((count, day) => {
          const counted = day <= today && count > 0;
          return (
            <View key={day} style={styles.day}>
              <AttemptBox
                testID={`${testID}-day-${day}`}
                value={counted ? String(count) : null}
                done={counted}
                edgeColor={day === today ? accent : undefined}
              />
              <Text style={[styles.dayLetter, day === today && { color: accent }]}>
                {DAY_LETTERS[day]}
              </Text>
            </View>
          );
        })}
      </View>

      {notYet.length === 0 ? (
        <Text testID={`${testID}-everyone`} style={styles.everyone}>
          Everyone has trained this week
        </Text>
      ) : trained > 0 ? (
        <Press
          testID={`${testID}-not-yet`}
          style={styles.notYet}
          haptic="selection"
          onPress={onShowNotYet}
          accessibilityRole="button"
          accessibilityLabel={`Not trained yet this week: ${names}`}
          accessibilityHint="Shows them in your clients"
        >
          <Text style={styles.notYetText} numberOfLines={2}>
            <Text style={styles.notYetLead}>Not yet: </Text>
            {names}
          </Text>
          <Feather name="chevron-right" size={16} color={colors.textMuted} />
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  week: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  lead: {
    alignItems: 'center',
  },
  value: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  tail: {
    ...typeScale.figureL,
    color: colors.textMuted,
  },
  label: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  inlineFigure: inlineFigure,
  days: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  day: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  dayLetter: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  notYet: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.md,
  },
  notYetText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    textAlign: 'center',
    flexShrink: 1,
  },
  notYetLead: {
    color: colors.textSecondary,
  },
  everyone: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
