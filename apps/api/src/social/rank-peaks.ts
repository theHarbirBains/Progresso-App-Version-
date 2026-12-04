import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { canSeeActivity, relationshipsWith } from './relationship';

type Client = ReturnType<SupabaseService['getClient']>;

/**
 * The highest rank each of these people has reached, as their lifetime AP at its peak
 * (rank_peaks, 20270104100000) -- what the frame round their picture follows (Harbir's rewards,
 * 2026-12-03). Only where the viewer may see their rank, by the profile's own rule: their own, or
 * someone whose activity they can see (canSeeActivity) who hasn't hidden their rank
 * (users.show_rank) -- hiding it hides the frame too (his call). Anyone else is left out of the
 * map. Someone with nothing earned yet is Bronze, at 0, as their rank is. A frame is never worth a
 * list that won't open: a failed read is an empty map.
 */
export async function rankPeaksFor(
  client: Client,
  viewerId: string,
  personIds: string[],
): Promise<Map<string, number>> {
  const ids = [...new Set(personIds)];
  const peaks = new Map<string, number>();
  if (ids.length === 0) return peaks;
  try {
    const others = ids.filter((id) => id !== viewerId);
    const [relationships, shown, rows] = await Promise.all([
      relationshipsWith(client, viewerId, ids),
      others.length === 0
        ? Promise.resolve({ data: [], error: null })
        : client.from('users').select('id, show_rank').in('id', others),
      client.from('rank_peaks').select('user_id, peak_ap').in('user_id', ids),
    ]);
    if (shown.error || rows.error) throw new Error('Failed to load rank peaks');
    const hidden = new Set(
      ((shown.data ?? []) as { id: string; show_rank: boolean | null }[])
        .filter((row) => row.show_rank === false)
        .map((row) => row.id),
    );
    const peakOf = new Map(
      ((rows.data ?? []) as { user_id: string; peak_ap: number }[]).map((row) => [
        row.user_id,
        row.peak_ap,
      ]),
    );
    for (const id of ids) {
      const relationship = relationships.get(id);
      if (!relationship) continue; // blocked either way: no one at all
      if (!relationship.isSelf && (!canSeeActivity(relationship) || hidden.has(id))) continue;
      peaks.set(id, peakOf.get(id) ?? 0);
    }
    return peaks;
  } catch {
    return new Map();
  }
}

/** rankPeaksFor as a provider, for the services that list people (FollowsService). */
@Injectable()
export class RankPeaksService {
  constructor(private readonly supabaseService: SupabaseService) {}

  forViewer(viewerId: string, personIds: string[]): Promise<Map<string, number>> {
    return rankPeaksFor(this.supabaseService.getClient(), viewerId, personIds);
  }
}
