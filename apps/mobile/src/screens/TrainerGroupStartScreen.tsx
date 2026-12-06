import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { Press } from '../design/Press';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors, minTouchTarget, radii, spacing, typeScale } from '../design/theme';
import { createGroup, listTrainerClients, type TrainerClient } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SettingsGroup, SettingsNote, SettingsRow } from '../settings/SettingsList';
import { ClientAvatar } from '../trainer/ClientAvatar';
import { clientName, pickableClients } from '../trainer/clientPicker';
import { trainerClientStatusLabel } from '../trainer/trainerLabels';
import { rememberCoachedMuscles } from '../workouts/coachedGroupMuscles';
import {
  SPLIT_MUSCLE_GROUP_LABELS,
  SPLIT_MUSCLE_GROUPS,
  type SplitMuscleGroup,
} from '../workouts/splitMuscleGroups';

type Props = RootStackScreenProps<'TrainerGroupStart'>;

/** What the group's workouts are called until the trainer names them. */
export const DEFAULT_GROUP_NAME = 'Group Workout';

/**
 * A group workout for your clients alone (Harbir's ask, 2026-12-05: "start group workouts for just
 * my clients, so not including myself"), from the Trainer Workspace's Sessions: pick the clients
 * training together (any you train, with an account or tracked -- each in their rank frame), name
 * the workout, Start. You host and coach it with no workout of your own: it opens as the group's
 * live workout, a tab for each client, and Finish completes theirs. A client already in a live
 * workout of their own is invited instead, to come over once it's done (the server's rule); anyone
 * who couldn't be added is named.
 */
export function TrainerGroupStartScreen({ navigation, route }: Props) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { theme } = useProgressTheme();

  const [clients, setClients] = useState<TrainerClient[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Clients chosen already: a client's page opens here with them ticked.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(route.params?.clientIds ?? []));
  const [name, setName] = useState(DEFAULT_GROUP_NAME);
  // What they're training (Harbir's ask, 2026-12-05): Add Exercise opens on each client's
  // exercises from the last time they trained these, as a split day's muscle groups do.
  const [muscles, setMuscles] = useState<SplitMuscleGroup[]>([]);
  const [starting, setStarting] = useState(false);

  async function load() {
    if (!accessToken) return;
    setError(null);
    try {
      setClients(await listTrainerClients(accessToken));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your clients');
    }
  }
  useEffect(() => {
    void load();
    // Read once as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const pickable = useMemo(() => pickableClients(clients ?? [], new Set()), [clients]);
  const chosen = pickable.filter((client) => picked.has(client.clientId as string));
  const trimmed = name.trim();
  const canStart = chosen.length > 0 && trimmed !== '' && !starting;
  const everyone = pickable.length > 0 && chosen.length === pickable.length;

  function toggleMuscle(group: SplitMuscleGroup) {
    haptic('selection');
    setMuscles((prev) =>
      prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group],
    );
  }

  function toggle(clientId: string) {
    haptic('selection');
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  }

  async function start() {
    if (!accessToken || !canStart) return;
    setStarting(true);
    try {
      const clientIds = chosen.map((client) => client.clientId as string);
      const { groupId, skipped } = await createGroup(accessToken, {
        name: trimmed,
        clientsOnly: true,
        clientIds,
      });
      await rememberCoachedMuscles(groupId, muscles);
      if (skipped.length > 0) {
        const names = skipped.map((id) => {
          const client = chosen.find((c) => c.clientId === id);
          return client ? clientName(client) : 'a client';
        });
        Alert.alert('Some clients were not added', `${names.join(', ')} couldn’t be added.`);
      }
      haptic('success');
      navigation.replace('GroupSession', { groupId });
    } catch (err) {
      Alert.alert(
        'Could not start the group workout',
        err instanceof Error ? err.message : 'Try again',
      );
    } finally {
      setStarting(false);
    }
  }

  return (
    <Screen
      scroll={false}
      padded={false}
      keyboardAvoiding
      header={
        <AppHeader
          testID="trainer-group-start-header"
          title="Group Workout"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SettingsNote>
          <Text style={styles.lead}>
            Coach several clients at once. Each gets their own workout, and you log their sets from
            one screen — nothing is logged for you.
          </Text>
          <TextInput
            testID="trainer-group-start-name"
            label="Workout name"
            placeholder={DEFAULT_GROUP_NAME}
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
        </SettingsNote>

        <SettingsGroup testID="trainer-group-start-muscles" title="What are they training?">
          <SettingsNote>
            <Text style={styles.note}>
              Add Exercise shows each client’s exercises from the last time they trained these.
            </Text>
            <View style={styles.chips}>
              {SPLIT_MUSCLE_GROUPS.map((group) => {
                const on = muscles.includes(group);
                return (
                  <Press
                    key={group}
                    testID={`trainer-group-start-muscle-${group}`}
                    onPress={() => toggleMuscle(group)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    hitSlop={{ top: 4, bottom: 4 }}
                    style={[
                      styles.chip,
                      on && { backgroundColor: theme.accent, borderColor: theme.accent },
                    ]}
                  >
                    <Text style={[styles.chipText, on && { color: theme.onAccent }]}>
                      {SPLIT_MUSCLE_GROUP_LABELS[group]}
                    </Text>
                  </Press>
                );
              })}
            </View>
          </SettingsNote>
        </SettingsGroup>

        {error && !clients ? (
          <SettingsNote>
            <ErrorState
              testID="trainer-group-start-error"
              message={error}
              onRetry={() => void load()}
            />
          </SettingsNote>
        ) : null}

        {!clients && !error ? (
          <SettingsNote>
            <SkeletonRows testID="trainer-group-start-loading" count={4} />
          </SettingsNote>
        ) : null}

        {clients && pickable.length === 0 ? (
          <SettingsNote>
            <EmptyState
              testID="trainer-group-start-empty"
              title="No clients to train yet"
              description="Once someone has accepted, or you've added a client to track, they can train in a group."
              action={{
                label: 'Add Client',
                onPress: () => navigation.navigate('TrainerClientForm'),
                testID: 'trainer-group-start-add',
              }}
            />
          </SettingsNote>
        ) : null}

        {pickable.length > 0 ? (
          <SettingsGroup testID="trainer-group-start-clients" title="Who’s training?">
            <SettingsNote>
              <TextButton
                testID="trainer-group-start-all"
                label={everyone ? 'Clear All' : 'Select All'}
                onPress={() =>
                  setPicked(
                    everyone ? new Set() : new Set(pickable.map((c) => c.clientId as string)),
                  )
                }
              />
            </SettingsNote>
            {pickable.map((client, index) => {
              const id = client.clientId as string;
              const on = picked.has(id);
              return (
                <SettingsRow
                  key={id}
                  testID={`trainer-group-start-client-${id}`}
                  first={index === 0}
                  title={clientName(client)}
                  subtitle={trainerClientStatusLabel(client)}
                  leading={
                    <ClientAvatar
                      name={clientName(client)}
                      avatarUrl={client.avatarUrl}
                      rankPeak={client.rankPeak}
                      size={44}
                    />
                  }
                  trailing={
                    <Feather
                      name={on ? 'check-circle' : 'circle'}
                      size={22}
                      color={on ? theme.accent : colors.textMuted}
                    />
                  }
                  chevron={false}
                  accessibilityLabel={`${clientName(client)}, ${on ? 'chosen' : 'not chosen'}`}
                  onPress={() => toggle(id)}
                />
              );
            })}
          </SettingsGroup>
        ) : null}
      </ScrollView>

      {pickable.length > 0 ? (
        <View style={styles.footer}>
          <PrimaryButton
            testID="trainer-group-start-go"
            label={
              starting
                ? 'Starting…'
                : chosen.length === 0
                  ? 'Choose Clients'
                  : `Start with ${chosen.length} ${chosen.length === 1 ? 'Client' : 'Clients'}`
            }
            icon={chosen.length > 0 && !starting ? 'play' : undefined}
            disabled={!canStart}
            onPress={() => void start()}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  lead: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  // The split editor's muscle chips (workoutSplitStyles): the chosen ones filled in the accent.
  chip: {
    minHeight: minTouchTarget - spacing.sm,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surfaceRaised,
  },
  chipText: {
    ...typeScale.footnote,
    fontFamily: typeScale.label.fontFamily,
    color: colors.textSecondary,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    backgroundColor: colors.background,
  },
});
