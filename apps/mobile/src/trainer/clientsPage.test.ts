import { Image } from 'expo-image';
import { getTrainerStatus, listGroups, listTrainerClients } from '../lib/api';
import { forgetShown, rememberShown } from '../lib/lastShown';
import { fetchMyOpenLiveSessions } from './clientQueries';
import { fetchClientsNextDays } from './clientSplit';
import {
  CLIENTS_PAGE_SHOWN_KEY,
  clientsPageReady,
  forgetClientsPageAhead,
  readClientsPageAhead,
  readClientsPageNow,
} from './clientsPage';
import { fetchClientsTraining } from './clientTraining';

jest.mock('../lib/api', () => ({
  getTrainerStatus: jest.fn(),
  listTrainerClients: jest.fn(),
  listGroups: jest.fn(),
}));
jest.mock('./clientQueries', () => ({ fetchMyOpenLiveSessions: jest.fn() }));
jest.mock('./clientSplit', () => ({ fetchClientsNextDays: jest.fn() }));
jest.mock('./clientTraining', () => ({ fetchClientsTraining: jest.fn() }));
jest.mock('expo-image', () => ({ Image: { prefetch: jest.fn() } }));

const client = {
  clientId: 'client-1',
  status: 'active',
  source: 'managed',
  awaitingClaim: false,
  displayName: 'Sam',
};
const waitingOn = { ...client, clientId: 'client-2', status: 'pending', source: 'linked' };

beforeEach(() => {
  forgetShown();
  forgetClientsPageAhead();
  jest.mocked(getTrainerStatus).mockReset().mockResolvedValue({ isTrainer: true });
  jest
    .mocked(listTrainerClients)
    .mockReset()
    .mockResolvedValue([client, waitingOn] as never);
  jest.mocked(listGroups).mockReset().mockResolvedValue([]);
  jest.mocked(fetchMyOpenLiveSessions).mockReset().mockResolvedValue([]);
  jest.mocked(fetchClientsNextDays).mockReset().mockResolvedValue(new Map());
  jest.mocked(fetchClientsTraining).mockReset().mockResolvedValue(new Map());
  jest.mocked(Image.prefetch).mockReset().mockResolvedValue(true);
});

describe('the Clients page read', () => {
  it('reads the roster and every extra together, the extras only for the clients you train', async () => {
    const page = await readClientsPageNow('token', 'trainer').page;

    expect(page.isTrainer).toBe(true);
    expect(page.clients).toHaveLength(2);
    expect(fetchClientsTraining).toHaveBeenCalledWith(['client-1']);
    expect(fetchClientsNextDays).toHaveBeenCalledWith(['client-1']);
    // Who's live needs no roster: asked straight away, beside it.
    expect(fetchMyOpenLiveSessions).toHaveBeenCalledWith('trainer');
    expect(listGroups).toHaveBeenCalledWith('token');
  });

  it("leaves out an extra that can't be read -- never a made-up 0 -- and keeps the roster", async () => {
    jest.mocked(fetchClientsTraining).mockRejectedValue(new Error('Offline'));
    jest.mocked(fetchClientsNextDays).mockRejectedValue(new Error('Offline'));
    jest.mocked(listGroups).mockRejectedValue(new Error('Offline'));

    const page = await readClientsPageNow('token', 'trainer').page;

    expect(page.clients).toHaveLength(2);
    expect(page.training).toBeNull();
    expect(page.nextDays.size).toBe(0);
    expect(page.groups).toEqual([]);
  });

  it("fails only when a trainer's roster can't be read", async () => {
    jest.mocked(listTrainerClients).mockRejectedValue(new Error('Server down'));

    await expect(readClientsPageNow('token', 'trainer').page).rejects.toThrow('Server down');
  });

  it("lists no one for someone who isn't a trainer, whatever the list says", async () => {
    jest.mocked(getTrainerStatus).mockResolvedValue({ isTrainer: false });
    jest.mocked(listTrainerClients).mockRejectedValue(new Error('Trainer subscription required'));

    const page = await readClientsPageNow('token', 'person').page;

    expect(page).toMatchObject({ isTrainer: false, clients: [] });
  });
});

describe('reading the Clients page ahead', () => {
  it('starts once as the switcher opens, and the page takes that read rather than starting again', async () => {
    const ahead = readClientsPageAhead('token', 'trainer');
    expect(readClientsPageAhead('token', 'trainer')).toBe(ahead);

    expect(readClientsPageNow('token', 'trainer')).toBe(ahead);
    expect(getTrainerStatus).toHaveBeenCalledTimes(1);

    // Taken: the page's next visit reads afresh.
    expect(readClientsPageNow('token', 'trainer')).not.toBe(ahead);
    await ahead.page;
  });

  it("never hands one person's read to another", () => {
    const ahead = readClientsPageAhead('token', 'trainer');
    expect(readClientsPageNow('other-token', 'someone-else')).not.toBe(ahead);
  });

  it('is ready at once for a page that has shown before, otherwise once its read is in', async () => {
    const read = readClientsPageAhead('token', 'trainer');
    let ready = false;
    const waiting = clientsPageReady('trainer', read).then(() => {
      ready = true;
    });
    expect(ready).toBe(false);
    await waiting;
    expect(ready).toBe(true);

    rememberShown('trainer', CLIENTS_PAGE_SHOWN_KEY, await read.page);
    jest.mocked(fetchClientsNextDays).mockReturnValue(new Promise(() => undefined));
    forgetClientsPageAhead();
    await expect(
      clientsPageReady('trainer', readClientsPageAhead('token', 'trainer')),
    ).resolves.toBeUndefined();
  });

  it('fetches their pictures ahead too, so they show with their names', async () => {
    jest
      .mocked(listTrainerClients)
      .mockResolvedValue([{ ...client, avatarUrl: 'https://cdn/sam.jpg' }, waitingOn] as never);
    let picturesIn: (done: boolean) => void = () => undefined;
    jest.mocked(Image.prefetch).mockReturnValue(
      new Promise((resolve) => {
        picturesIn = resolve;
      }),
    );
    const read = readClientsPageAhead('token', 'trainer');
    let ready = false;
    const waiting = clientsPageReady('trainer', read).then(() => {
      ready = true;
    });
    await read.page;
    await Promise.resolve();
    expect(Image.prefetch).toHaveBeenCalledWith(['https://cdn/sam.jpg'], 'memory-disk');
    expect(ready).toBe(false);

    picturesIn(true);
    await waiting;
    expect(ready).toBe(true);
  });

  it('is ready even when the read fails -- the page has its error to show', async () => {
    jest.mocked(listTrainerClients).mockRejectedValue(new Error('Server down'));
    await expect(
      clientsPageReady('trainer', readClientsPageAhead('token', 'trainer')),
    ).resolves.toBeUndefined();
  });
});
