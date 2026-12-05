import { Image } from 'expo-image';
import {
  getTrainerStatus,
  listGroups,
  listTrainerClients,
  type GroupSummary,
  type TrainerClient,
} from '../lib/api';
import { recallShown } from '../lib/lastShown';
import type { NextWorkoutPlan } from '../workouts/nextWorkout';
import { fetchMyOpenLiveSessions, type TrainerOpenSession } from './clientQueries';
import { fetchClientsNextDays } from './clientSplit';
import { fetchClientsTraining, type ClientTraining } from './clientTraining';

/** Whether you train them: active, with an account or tracked. */
export function trains(client: TrainerClient): boolean {
  return client.status === 'active' && client.clientId !== null;
}

export interface ClientsRoster {
  isTrainer: boolean;
  clients: TrainerClient[];
}

/**
 * Everything the Trainer Workspace's Clients page shows, read together so it all shows at once
 * (Harbir's call, 2026-12-05: the names came in, then each client's figures a second later). An
 * extra that can't be read is left out -- `training` null (never a made-up 0), no next days, nothing
 * live -- and never takes the roster with it.
 */
export interface ClientsPage extends ClientsRoster {
  training: ReadonlyMap<string, ClientTraining> | null;
  nextDays: ReadonlyMap<string, NextWorkoutPlan | null>;
  open: TrainerOpenSession[];
  groups: GroupSummary[];
}

export interface ClientsPageRead {
  /** The whole page, once every part is in. Fails only if the roster can't be read. */
  page: Promise<ClientsPage>;
  /** The roster alone, for a page that has waited long enough to show what it has. */
  roster: Promise<ClientsRoster>;
  /** Their pictures, fetched into the image cache so they show with their names. Never fails. */
  pictures: Promise<void>;
}

/** The page with the roster alone, its extras not in yet. */
export function rosterOnly(roster: ClientsRoster): ClientsPage {
  return { ...roster, training: null, nextDays: new Map(), open: [], groups: [] };
}

function readClientsPage(accessToken: string, userId: string): ClientsPageRead {
  // Who's a trainer and who their clients are, side by side rather than one after the other.
  const roster = Promise.all([
    getTrainerStatus(accessToken),
    Promise.resolve()
      .then(() => listTrainerClients(accessToken))
      .catch((err: unknown) => err),
  ]).then(([{ isTrainer }, listed]): ClientsRoster => {
    if (!isTrainer) return { isTrainer, clients: [] };
    if (!Array.isArray(listed)) throw listed;
    return { isTrainer, clients: listed as TrainerClient[] };
  });
  // What's live needs no roster: read from the start.
  const open = fetchMyOpenLiveSessions(userId).catch(() => [] as TrainerOpenSession[]);
  const groups = listGroups(accessToken).catch(() => [] as GroupSummary[]);
  const page = roster.then(async (read): Promise<ClientsPage> => {
    const trainedIds = read.clients.filter(trains).map((client) => client.clientId!);
    const [training, nextDays, openNow, groupsNow] = await Promise.all([
      read.isTrainer && trainedIds.length > 0
        ? fetchClientsTraining(trainedIds).catch(() => null)
        : Promise.resolve(new Map<string, ClientTraining>()),
      trainedIds.length > 0
        ? fetchClientsNextDays(trainedIds).catch(() => new Map<string, NextWorkoutPlan | null>())
        : Promise.resolve(new Map<string, NextWorkoutPlan | null>()),
      open,
      groups,
    ]);
    return { ...read, training, nextDays, open: openNow, groups: groupsNow };
  });
  // Nobody may be waiting on a read started ahead of the page.
  page.catch(() => undefined);
  const pictures = roster
    .then(({ clients }) => {
      const urls = clients.flatMap((c) => (c.avatarUrl ? [c.avatarUrl] : []));
      return urls.length > 0 ? Image.prefetch(urls, 'memory-disk') : true;
    })
    .then(
      () => undefined,
      () => undefined,
    );
  return { page, roster, pictures };
}

/** What the Clients page last showed, kept whole (`lib/lastShown.ts`). */
export const CLIENTS_PAGE_SHOWN_KEY = 'trainer.clientsPage';

/**
 * When the Clients page will have what to show, for the switch into the Trainer Workspace to wait
 * on: at once if it has shown before (it starts from that, refreshing behind it), otherwise once
 * this read is in, with their pictures -- whether or not it worked (an error is something to show
 * too). The switch waits on it only so long (WorkspaceTransition's MAX_HOLD_MS).
 */
export function clientsPageReady(userId: string, read: ClientsPageRead): Promise<void> {
  if (recallShown(userId, CLIENTS_PAGE_SHOWN_KEY)) return Promise.resolve();
  return Promise.all([read.page.catch(() => undefined), read.pictures]).then(() => undefined);
}

/** A read started ahead of the page (opening the workspace switcher) still counts as its own this long. */
const AHEAD_FOR_MS = 8000;

let ahead: { userId: string; at: number; read: ClientsPageRead } | null = null;

/**
 * Starts reading the Clients page ahead of it -- as the workspace switcher opens and as the switch
 * to the Trainer Workspace begins -- so it's in by the time the page shows. A read already under
 * way is kept rather than started again.
 */
export function readClientsPageAhead(accessToken: string, userId: string): ClientsPageRead {
  const now = Date.now();
  if (ahead && ahead.userId === userId && now - ahead.at < AHEAD_FOR_MS) return ahead.read;
  ahead = { userId, at: now, read: readClientsPage(accessToken, userId) };
  return ahead.read;
}

/**
 * The page's own read as it comes into view: the one started ahead of it, if that was moments ago
 * (taken, so the next visit reads afresh), otherwise a new one.
 */
export function readClientsPageNow(accessToken: string, userId: string): ClientsPageRead {
  const started = ahead;
  ahead = null;
  if (started && started.userId === userId && Date.now() - started.at < AHEAD_FOR_MS) {
    return started.read;
  }
  return readClientsPage(accessToken, userId);
}

/** Forgets a read started ahead -- on sign-out, and between tests. */
export function forgetClientsPageAhead(): void {
  ahead = null;
}
