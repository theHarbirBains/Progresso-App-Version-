import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { MuscleGroup } from '../exercises/muscle-group';
import { FollowsService, unknownUser, type FollowUserSummary } from '../follows/follows.service';
import { isBlockedEitherWay, loadBlocks } from '../safety/blocks';
import { SupabaseService } from '../supabase/supabase.service';

/** What a board ranks by: lifetime AP (Rank), weight lifted, sets, workouts, or one muscle's sets. */
export const LEADERBOARD_METRICS = ['ap', 'volume', 'sets', 'workouts', 'muscle'] as const;
export type LeaderboardMetric = (typeof LEADERBOARD_METRICS)[number];

/** The workout boards' window: this calendar month, or all time. Rank is always lifetime. */
export const LEADERBOARD_PERIODS = ['month', 'all'] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

/** The most people you follow a board holds, beside you. */
const MAX_FOLLOWING = 500;

export interface LeaderboardEntry {
  /** Their place, from 1 -- a tie shares it (1, 2, 2, 4). */
  place: number;
  user: FollowUserSummary;
  /** AP, kilograms lifted, sets or workouts. */
  value: number;
  isYou: boolean;
}

export interface Leaderboard {
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
  muscle: MuscleGroup | null;
  entries: LeaderboardEntry[];
}

const nameOf = (user: FollowUserSummary) => (user.displayName ?? user.username ?? '').trim();

/**
 * The friends leaderboard (Harbir's call, 2026-12-03): you and the people you follow -- whose
 * activity you can already see -- never anyone blocked either way, ranked by the board's figure
 * (leaderboard_figures, 20270102100000). Someone who hides their rank is left off the Rank board;
 * you're always on your own. The most first; a tie shares a place, then goes by name.
 */
@Injectable()
export class LeaderboardService {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly followsService: FollowsService,
  ) {}

  async board(
    viewerId: string,
    metric: LeaderboardMetric,
    period: LeaderboardPeriod,
    muscle?: MuscleGroup,
  ): Promise<Leaderboard> {
    if (metric === 'muscle' && !muscle) throw new BadRequestException('Choose a muscle group');
    const client = this.supabaseService.getClient();
    const [following, blocks, me] = await Promise.all([
      client
        .from('follows')
        .select('followee_id')
        .eq('follower_id', viewerId)
        .eq('status', 'accepted')
        .limit(MAX_FOLLOWING),
      loadBlocks(client, viewerId),
      client.from('users').select('time_zone').eq('id', viewerId).maybeSingle(),
    ]);
    if (following.error || me.error) {
      throw new InternalServerErrorException('Failed to load the leaderboard');
    }
    const ids = [
      viewerId,
      ...((following.data ?? []) as { followee_id: string }[])
        .map((row) => row.followee_id)
        .filter((id) => id !== viewerId && !isBlockedEitherWay(blocks, id)),
    ];
    const windowed: LeaderboardPeriod = metric === 'ap' ? 'all' : period;
    const [figures, users] = await Promise.all([
      client.rpc('leaderboard_figures', {
        p_people: ids,
        p_viewer: viewerId,
        p_metric: metric,
        p_this_month: windowed === 'month',
        p_zone: (me.data as { time_zone: string | null } | null)?.time_zone ?? 'UTC',
        p_muscle: metric === 'muscle' ? muscle : null,
      }),
      this.followsService.getUserSummaries(ids, viewerId),
    ]);
    if (figures.error) throw new InternalServerErrorException('Failed to load the leaderboard');

    const ranked = (
      (figures.data ?? []) as { user_id: string; value: number | string; shows_rank: boolean }[]
    )
      // Someone hiding their rank isn't on the Rank board -- you always are on yours.
      .filter((row) => metric !== 'ap' || row.shows_rank || row.user_id === viewerId)
      .map((row) => ({
        user: users.get(row.user_id) ?? unknownUser(row.user_id),
        value: Number(row.value),
        isYou: row.user_id === viewerId,
      }))
      .sort((a, b) => b.value - a.value || nameOf(a.user).localeCompare(nameOf(b.user)));
    let place = 0;
    const entries = ranked.map((entry, index) => {
      if (index === 0 || entry.value !== ranked[index - 1]!.value) place = index + 1;
      return { place, ...entry };
    });
    return {
      metric,
      period: windowed,
      muscle: metric === 'muscle' ? (muscle ?? null) : null,
      entries,
    };
  }
}
