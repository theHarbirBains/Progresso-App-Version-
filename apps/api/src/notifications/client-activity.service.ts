import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { SocialPushService } from './social-push.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface WorkoutRow {
  id: string;
  user_id: string;
  completed_at: string | null;
  deleted_at: string | null;
  logged_by: string | null;
  group_id: string | null;
}

/**
 * A client's finished workout, told to their trainers (Harbir's ask, 2026-12-05: push
 * notifications trainers should receive about their clients). The client's app says a workout of
 * theirs just finished -- workouts are written straight to the database, so nothing else hears --
 * and the server checks it all itself: the caller's own, finished, not deleted, not one a trainer
 * logged (they know already), with a working set or cardio in it. Then each trainer with an
 * active link and the Trainer entitlement is told -- not one who coached it in a group -- once a
 * workout however often it's asked (record_social_notification's dedupe), behind their Client
 * Activity switch. Never fails the caller: a problem is logged and it says it told nobody.
 */
@Injectable()
export class ClientActivityService {
  private readonly logger = new Logger(ClientActivityService.name);

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly socialPush: SocialPushService,
  ) {}

  async workoutFinished(userId: string, workoutId: string): Promise<{ notified: number }> {
    if (!UUID.test(workoutId)) return { notified: 0 };
    try {
      const client = this.supabaseService.getClient();
      const { data: found, error } = await client
        .from('workouts')
        .select('id, user_id, completed_at, deleted_at, logged_by, group_id')
        .eq('id', workoutId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      const workout = found as WorkoutRow | null;
      if (
        !workout ||
        workout.user_id !== userId ||
        !workout.completed_at ||
        workout.deleted_at ||
        workout.logged_by
      ) {
        return { notified: 0 };
      }

      const [setsResult, cardioResult, linksResult] = await Promise.all([
        client
          .from('sets')
          .select('workout_exercise_id, set_index, workout_exercises!inner(workout_id, deleted_at)')
          .eq('workout_exercises.workout_id', workoutId)
          .is('workout_exercises.deleted_at', null)
          .not('completed_at', 'is', null)
          .is('deleted_at', null)
          .eq('is_warmup', false)
          .eq('is_drop', false),
        client.from('workout_cardio').select('id').eq('workout_id', workoutId).limit(1),
        client
          .from('trainer_clients')
          .select('trainer_id')
          .eq('client_id', userId)
          .eq('status', 'active'),
      ]);
      if (setsResult.error || cardioResult.error || linksResult.error) {
        throw new Error('Failed to read the workout or its trainers');
      }
      // A unilateral set's two sides are one set.
      const sets = new Set(
        ((setsResult.data ?? []) as { workout_exercise_id: string; set_index: number }[]).map(
          (row) => `${row.workout_exercise_id}:${row.set_index}`,
        ),
      ).size;
      const hasCardio = ((cardioResult.data ?? []) as unknown[]).length > 0;
      if (sets === 0 && !hasCardio) return { notified: 0 };

      const linked = ((linksResult.data ?? []) as { trainer_id: string }[]).map(
        (row) => row.trainer_id,
      );
      if (linked.length === 0) return { notified: 0 };
      const trainers = await this.withEntitlement(linked);
      const coached = workout.group_id ? await this.groupMembers(workout.group_id) : new Set();

      let notified = 0;
      for (const trainerId of trainers) {
        if (trainerId === userId || coached.has(trainerId)) continue;
        await this.socialPush.record({
          type: 'client_workout',
          recipientId: trainerId,
          actorId: userId,
          workoutId,
          sets,
        });
        notified += 1;
      }
      return { notified };
    } catch (err) {
      this.logger.warn(
        `Client workout notification failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { notified: 0 };
    }
  }

  /** The trainers among these whose Trainer subscription is active. */
  private async withEntitlement(trainerIds: string[]): Promise<string[]> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('subscriptions')
      .select('user_id')
      .in('user_id', trainerIds)
      .eq('entitlement_id', 'trainer')
      .eq('status', 'active')
      .gt('current_period_ends_at', new Date().toISOString());
    if (error) throw new Error(error.message);
    return [...new Set(((data ?? []) as { user_id: string }[]).map((row) => row.user_id))];
  }

  /** Everyone who was in the group the workout was done in -- a trainer there saw it. */
  private async groupMembers(groupId: string): Promise<Set<string>> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('workout_group_members')
      .select('user_id')
      .eq('group_id', groupId)
      .eq('status', 'joined');
    if (error) throw new Error(error.message);
    return new Set(((data ?? []) as { user_id: string }[]).map((row) => row.user_id));
  }
}
