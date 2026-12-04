import { request } from './apiClient';

// Social v1: a one-directional, accept-gated follow graph -- see
// apps/api/src/follows for why every call here goes through the backend
// (reading another user's username/display name/workouts/food logs is
// exactly the cross-user-trusted read direct-to-Supabase RLS doesn't allow).
export type FollowStatus = 'none' | 'pending' | 'accepted';

export interface FollowUser {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  /** Their profile is private: only accepted followers see their training. Absent from an API
   * from before profiles could be public, when every one was. */
  isPrivate?: boolean;
  /** The most lifetime AP they've had: the frame round their picture (social/RankFrame.tsx).
   * Only where you may see their rank; absent otherwise, and from an API from before frames. */
  rankPeak?: number;
}

export interface FollowRequest {
  followId: string;
  user: FollowUser;
  createdAt: string;
}

export interface FollowSearchResult {
  user: FollowUser;
  status: FollowStatus;
}

export function searchUsers(accessToken: string, query: string): Promise<FollowSearchResult[]> {
  const params = new URLSearchParams({ query });
  return request<FollowSearchResult[]>(`/api/v1/follows/search?${params.toString()}`, accessToken);
}

export function listFollowRequests(accessToken: string): Promise<FollowRequest[]> {
  return request<FollowRequest[]>('/api/v1/follows/requests', accessToken);
}

export function listFollowing(accessToken: string): Promise<FollowUser[]> {
  return request<FollowUser[]>('/api/v1/follows/following', accessToken);
}

export function sendFollowRequest(
  accessToken: string,
  targetUserId: string,
): Promise<{ status: FollowStatus }> {
  return request<{ status: FollowStatus }>(
    `/api/v1/follows/${encodeURIComponent(targetUserId)}`,
    accessToken,
    { method: 'POST' },
  );
}

export function respondToFollowRequest(
  accessToken: string,
  followId: string,
  action: 'accept' | 'reject',
): Promise<{ success: true }> {
  return request<{ success: true }>(
    `/api/v1/follows/requests/${encodeURIComponent(followId)}`,
    accessToken,
    { method: 'PATCH', body: JSON.stringify({ action }) },
  );
}

export function unfollowUser(
  accessToken: string,
  targetUserId: string,
): Promise<{ success: true }> {
  return request<{ success: true }>(
    `/api/v1/follows/${encodeURIComponent(targetUserId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}
