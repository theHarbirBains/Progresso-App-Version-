import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { MuscleGroup } from '../exercises/muscleGroups';
import {
  EXERCISE_MUSCLE_GROUP_OF,
  SPLIT_MUSCLE_GROUPS,
  type SplitMuscleGroup,
} from './splitMuscleGroups';

// The muscle groups a trainer picked for a group workout of their clients alone (Harbir's ask,
// 2026-12-05: "allow the trainer to select the muscle groups being worked"), so Add Exercise opens
// on each client's exercises from the last time they trained them -- as a split day's muscle groups
// do for someone's own workout. Kept on the trainer's phone for that group, like which workouts are
// guided (guidedWorkout.ts), and forgotten once the group ends; nothing is sent anywhere.

const keyFor = (groupId: string) => `@progresso/coachedGroupMuscles/${groupId}`;

/** Remembers the muscle groups picked for a group as it starts; none picked, nothing is kept. */
export async function rememberCoachedMuscles(
  groupId: string,
  groups: readonly SplitMuscleGroup[],
): Promise<void> {
  if (groups.length === 0) return;
  try {
    await AsyncStorage.setItem(keyFor(groupId), JSON.stringify(groups));
  } catch {
    // Not kept: Add Exercise lists their recent training instead, as before.
  }
}

/**
 * The library's muscle groups a group was picked for, in the split's order -- empty when none were
 * picked (or they can't be read).
 */
export async function readCoachedMuscles(groupId: string): Promise<MuscleGroup[]> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(groupId));
    const saved: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(saved)) return [];
    return SPLIT_MUSCLE_GROUPS.filter((group) => saved.includes(group)).map(
      (group) => EXERCISE_MUSCLE_GROUP_OF[group],
    );
  } catch {
    return [];
  }
}

/** Forgets a group's muscle groups once it's over. */
export async function forgetCoachedMuscles(groupId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(groupId));
  } catch {
    // Left behind: harmless, a finished group is never opened live again.
  }
}

/** A group's muscle groups, read once as it opens: null until read. */
export function useCoachedMuscles(groupId: string, wanted: boolean): MuscleGroup[] | null {
  const [groups, setGroups] = useState<MuscleGroup[] | null>(null);
  useEffect(() => {
    if (!wanted) return undefined;
    let live = true;
    void readCoachedMuscles(groupId).then((read) => {
      if (live) setGroups(read);
    });
    return () => {
      live = false;
    };
  }, [groupId, wanted]);
  return groups;
}
