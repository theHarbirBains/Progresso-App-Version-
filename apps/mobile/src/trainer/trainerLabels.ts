import type { TrainerClient } from '../lib/api';

/**
 * The status line under a client's name in the client list. An invite is waiting
 * for its person to sign in; pending means they have not accepted yet; managed
 * means the invite created the account, linked means the client owns it.
 */
export function trainerClientStatusLabel(client: TrainerClient): string {
  if (client.status === 'invited') return 'Invite sent';
  if (client.awaitingClaim) return 'Not on Progresso yet';
  if (client.status === 'pending') return 'Waiting for them to accept';
  return client.source === 'managed' ? 'Managed account' : 'Linked account';
}

/**
 * "Your client since Mar 4, 2026" -- the day the link became active -- for a client's page; null
 * from a server older than the Trainer Workspace redesign, which doesn't say.
 */
export function clientSinceText(since: string | null | undefined): string | null {
  if (!since) return null;
  const date = new Date(since);
  if (Number.isNaN(date.getTime())) return null;
  return `Your client since ${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;
}
