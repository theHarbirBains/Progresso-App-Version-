import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { BottomSheet } from '../design/BottomSheet';
import { SecondaryButton, TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { ListRow } from '../design/ListRow';
import { Part } from '../design/Part';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { SplitForClient } from '../navigation/types';
import { withAlpha } from '../theme/accentColor';
import { musclesLabel } from '../workouts/nextWorkout';
import { WORKOUT_SPLIT_PRESETS } from '../workouts/workoutSplitPresets';
import { fetchWorkoutSplits, type WorkoutSplitSummary } from '../workouts/workoutSplitQueries';
import {
  copySplitToClient,
  fetchClientSplit,
  presetSplitForClient,
  type ClientSplit,
} from './clientSplit';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Source = 'mine' | 'presets' | null;

/**
 * A client's workout split, on their trainer's page of them (Harbir's call, 2026-12-03): their
 * next workout as they'll see it -- the day, its muscles and what's planned -- then the split's
 * days, the next one marked, with Edit Split (the split editor, on their split) and Change Split.
 * With none, Set Up a Split. Change and Set Up open a sheet: Create a New Split (the editor),
 * Copy One of Yours (a split of the trainer's, its plans with it) or Start From a Preset -- each
 * made the client's own and their active split. Read each time the page comes into view: the
 * client changes it too.
 */
export function ClientSplitSection({
  client,
  focusKey,
  onEdit,
  onCreate,
  accentColor,
  testID = 'trainer-client-split',
}: {
  client: SplitForClient;
  /** Changes each time the page comes back into view: the split is read again. */
  focusKey: number;
  onEdit: (splitId: string) => void;
  onCreate: () => void;
  accentColor: string;
  testID?: string;
}) {
  const { user, session } = useAuth();
  const [split, setSplit] = useState<ClientSplit | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [source, setSource] = useState<Source>(null);
  const [mine, setMine] = useState<WorkoutSplitSummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setSplit(await fetchClientSplit(client.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load their split');
    }
  }, [client.id]);

  useEffect(() => {
    void load();
  }, [load, focusKey]);

  function openChooser() {
    setSource(null);
    setChooseError(null);
    setChoosing(true);
  }

  function showSource(next: Source) {
    setSource((current) => (current === next ? null : next));
    if (next === 'mine' && mine === null && user?.id) {
      fetchWorkoutSplits(user.id)
        .then(setMine)
        .catch(() => setMine([]));
    }
  }

  async function make(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setChooseError(null);
    try {
      await action();
      setChoosing(false);
      await load();
    } catch (err) {
      setChooseError(err instanceof Error ? err.message : 'That split could not be set');
    } finally {
      setBusy(null);
    }
  }

  const chooser = (
    <BottomSheet visible={choosing} onClose={() => setChoosing(false)} testID={`${testID}-chooser`}>
      <Text style={styles.sheetTitle}>{`Set ${client.name}'s Split`}</Text>
      <Text style={styles.sheetNote}>
        It becomes their split, and their next workout comes from it. Their other splits stay, and
        they can change it too.
      </Text>
      <ScrollView keyboardDismissMode="on-drag" style={styles.sheetList}>
        <ListRow
          testID={`${testID}-new`}
          icon="plus"
          title="Create a New Split"
          subtitle="Name it, add its days and plan them"
          chevron
          disabled={busy !== null}
          onPress={() => {
            setChoosing(false);
            onCreate();
          }}
        />
        <ListRow
          testID={`${testID}-mine`}
          icon="copy"
          title="Copy One of Yours"
          subtitle="With its days and planned exercises"
          chevron={false}
          divider
          disabled={busy !== null}
          onPress={() => showSource('mine')}
        />
        {source === 'mine' ? (
          mine === null ? (
            <ActivityIndicator style={styles.sheetLoading} color={accentColor} />
          ) : mine.length === 0 ? (
            <Text testID={`${testID}-mine-none`} style={styles.sheetNote}>
              You have no splits of your own yet.
            </Text>
          ) : (
            mine.map((own) => (
              <ListRow
                key={own.id}
                testID={`${testID}-mine-${own.id}`}
                title={own.name}
                divider
                style={styles.choice}
                disabled={busy !== null}
                trailing={busy === own.id ? <ActivityIndicator color={accentColor} /> : undefined}
                onPress={() =>
                  void make(own.id, () =>
                    copySplitToClient(session?.access_token ?? '', client.id, own.id),
                  )
                }
              />
            ))
          )
        ) : null}
        <ListRow
          testID={`${testID}-presets`}
          icon="layers"
          title="Start From a Preset"
          subtitle="Push / Pull / Legs, Upper / Lower and more"
          chevron={false}
          divider
          disabled={busy !== null}
          onPress={() => showSource('presets')}
        />
        {source === 'presets'
          ? WORKOUT_SPLIT_PRESETS.map((preset) => (
              <ListRow
                key={preset.id}
                testID={`${testID}-preset-${preset.id}`}
                title={preset.name}
                subtitle={plural(preset.days.length, 'day', 'days')}
                divider
                style={styles.choice}
                disabled={busy !== null}
                trailing={
                  busy === preset.id ? <ActivityIndicator color={accentColor} /> : undefined
                }
                onPress={() => void make(preset.id, () => presetSplitForClient(client.id, preset))}
              />
            ))
          : null}
      </ScrollView>
      {chooseError ? (
        <Text testID={`${testID}-chooser-error`} style={styles.error}>
          {chooseError}
        </Text>
      ) : null}
    </BottomSheet>
  );

  if (error && split === undefined) {
    return (
      <View style={styles.gutter}>
        <ErrorState testID={`${testID}-error`} message={error} onRetry={() => void load()} />
      </View>
    );
  }
  if (split === undefined) {
    return (
      <View style={styles.gutter}>
        <SkeletonRows testID={`${testID}-loading`} count={4} />
      </View>
    );
  }
  if (split === null) {
    return (
      <View testID={testID} style={styles.gutter}>
        <EmptyState
          testID={`${testID}-none`}
          icon={<Feather name="calendar" size={28} color={colors.textSecondary} />}
          title="No split yet"
          description={`Set ${client.name}'s split and their next workout comes from it, as a split they chose would.`}
          action={{ label: 'Set Up a Split', onPress: openChooser, testID: `${testID}-set-up` }}
        />
        {chooser}
      </View>
    );
  }

  const { detail, plans, next } = split;
  const days = [...detail.days].sort((a, b) => a.orderIndex - b.orderIndex);
  const nextPlan = next ? (plans.get(next.day.id) ?? []) : [];
  return (
    <View testID={testID} style={styles.gutter}>
      <Part title="Next Workout" first testID={`${testID}-next`}>
        {next ? (
          <View style={styles.next}>
            <Text testID={`${testID}-next-day`} style={styles.nextDay}>
              {next.day.name}
            </Text>
            {next.day.muscleGroups.length > 0 ? (
              <Text style={styles.nextMuscles}>{musclesLabel(next.day)}</Text>
            ) : null}
            <Text style={styles.nextLine}>
              {[
                nextPlan.length > 0
                  ? plural(nextPlan.length, 'exercise', 'exercises') + ' planned'
                  : 'Nothing planned for it yet',
                next.previousDayName ? `After ${next.previousDayName}` : 'Their first day',
              ].join(' · ')}
            </Text>
          </View>
        ) : (
          <Text testID={`${testID}-no-days`} style={styles.nextLine}>
            {`${detail.name} has no days yet. Edit it to add them.`}
          </Text>
        )}
      </Part>

      <Part
        title={detail.name}
        titleTestID={`${testID}-name`}
        action={{
          label: 'Edit',
          onPress: () => onEdit(detail.id),
          testID: `${testID}-edit`,
          accessibilityLabel: `Edit ${detail.name}`,
        }}
      >
        {days.map((day, index) => {
          const isNext = next?.day.id === day.id;
          const planned = (plans.get(day.id) ?? []).length;
          return (
            <ListRow
              key={day.id}
              testID={`${testID}-day-${day.id}`}
              divider={index > 0}
              title={`${index + 1}. ${day.name}`}
              subtitle={[
                day.muscleGroups.length > 0 ? musclesLabel(day) : null,
                planned > 0 ? plural(planned, 'exercise', 'exercises') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={
                isNext ? (
                  <View
                    testID={`${testID}-day-${day.id}-next`}
                    style={[styles.nextPill, { backgroundColor: withAlpha(accentColor, 0.16) }]}
                  >
                    <Text style={[styles.nextPillText, { color: accentColor }]}>Next</Text>
                  </View>
                ) : undefined
              }
              accessibilityLabel={`Day ${index + 1}, ${day.name}${isNext ? ', next' : ''}`}
            />
          );
        })}
      </Part>

      <View style={styles.actions}>
        <SecondaryButton
          testID={`${testID}-edit-split`}
          label="Edit Split"
          icon="edit-2"
          onPress={() => onEdit(detail.id)}
        />
        <TextButton testID={`${testID}-change`} label="Change Split" onPress={openChooser} />
      </View>
      {chooser}
    </View>
  );
}

const styles = StyleSheet.create({
  gutter: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  next: {
    gap: 2,
  },
  nextDay: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  nextMuscles: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  nextLine: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  nextPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  nextPillText: {
    ...typeScale.caption,
  },
  actions: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  sheetNote: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  sheetList: {
    marginTop: spacing.sm,
  },
  sheetLoading: {
    paddingVertical: spacing.md,
  },
  // A split to choose, under what it's chosen from.
  choice: {
    paddingLeft: spacing.xxl,
  },
  error: {
    ...typeScale.subhead,
    color: colors.destructive,
    marginTop: spacing.sm,
  },
});
