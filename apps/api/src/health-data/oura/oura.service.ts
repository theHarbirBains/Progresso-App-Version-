import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { SupabaseService } from '../../supabase/supabase.service';
import { HealthDataService, type SyncTrigger } from '../health-data.service';
import { healthTokenKey } from '../health-token-crypto';
import {
  AUTHORIZE_URL,
  OuraApi,
  OuraForbidden,
  OuraNotFound,
  OuraTokenRefused,
  type OuraTokens,
} from './oura-api';
import { openState, pkcePair, sealState, SIGN_IN_WINDOW_MS } from './oura-auth';
import { OuraConnections, type OuraConnection } from './oura-connections';
import {
  clearedIn,
  mapOuraDocuments,
  OURA_COLLECTIONS,
  ringName,
  type OuraCollection,
  type OuraDocuments,
} from './oura-mapping';

// Oura Ring (Phase 4 of the Health & Wearables brief -- docs/proposals/health-oura/README.md).
// Signing in goes through the API (the client secret never leaves the server); Oura's data comes
// to the server and is saved through the same import as Apple Health's. Kept current by Oura's
// webhooks and a two-day re-read as Health opens -- no scheduler.

/** What people sign in to Oura to share: the daily summaries (sleep, activity, readiness), SpO2. */
const SCOPES = 'daily spo2';
/** The first read: the last 90 days (Phase 2's decision). */
const HISTORY_DAYS = 90;
/** The re-read as Health opens: the last two days, for anything a webhook missed. */
const RECENT_DAYS = 2;
/** At most one re-read as Health opens in this long (as Apple Health's sync). */
const APP_OPEN_EVERY_MS = 15 * 60_000;
/** A token is refreshed when it has less than this left. */
const REFRESH_MARGIN_MS = 5 * 60_000;
/** Subscriptions are renewed when they have less than this left. */
const RENEW_WITHIN_MS = 7 * 86_400_000;
const SUBSCRIPTION_CHECK_EVERY_MS = 12 * 3_600_000;
const SUBSCRIPTION_CHECK_AFTER_START_MS = 30_000;
const WEBHOOK_EVENTS = ['create', 'update', 'delete'] as const;

const ACCESS_REMOVED = 'Oura access was removed. Reconnect Oura to sync again.';
const MEMBERSHIP_NEEDED = 'Oura needs an active Oura Membership to share your data.';
const UNREACHABLE = 'Oura couldn’t be reached. It will try again.';

/** Where the browser goes back to once Oura's sign-in is done: the app's own link. */
export type ConnectResult = 'connected' | 'denied' | 'failed';
export const APP_RETURN_URL = 'progresso://oura';

export interface OuraWebhookEvent {
  event_type: (typeof WEBHOOK_EVENTS)[number];
  data_type: OuraCollection;
  object_id: string;
  user_id: string;
}

/** A webhook body Progresso acts on, or null for anything else. */
export function webhookEvent(body: unknown): OuraWebhookEvent | null {
  if (!body || typeof body !== 'object') return null;
  const event = body as Record<string, unknown>;
  const ok =
    typeof event.event_type === 'string' &&
    (WEBHOOK_EVENTS as readonly string[]).includes(event.event_type) &&
    typeof event.data_type === 'string' &&
    (OURA_COLLECTIONS as readonly string[]).includes(event.data_type) &&
    typeof event.object_id === 'string' &&
    event.object_id.length > 0 &&
    event.object_id.length <= 200 &&
    typeof event.user_id === 'string' &&
    event.user_id.length > 0 &&
    event.user_id.length <= 200;
  return ok ? (event as unknown as OuraWebhookEvent) : null;
}

/** YYYY-MM-DD, `days` from today (UTC). */
function dayFromToday(days: number, now = Date.now()): string {
  return new Date(now + days * 86_400_000).toISOString().slice(0, 10);
}

/** The day after a YYYY-MM-DD. */
export function dayAfter(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

@Injectable()
export class OuraService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OuraService.name);
  private readonly publicApiUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly webhookToken: string;
  private readonly stateKey: Buffer | null;
  /** Each person's Oura work, one at a time (a refresh token works once). */
  private readonly running = new Map<string, Promise<unknown>>();
  private lastSubscriptionCheck = 0;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly api: OuraApi,
    private readonly connections: OuraConnections,
    private readonly healthData: HealthDataService,
    configService: ConfigService<EnvironmentVariables, true>,
  ) {
    this.publicApiUrl = configService.get('PUBLIC_API_URL', { infer: true });
    this.clientId = configService.get('OURA_CLIENT_ID', { infer: true });
    this.clientSecret = configService.get('OURA_CLIENT_SECRET', { infer: true });
    this.webhookToken = configService.get('OURA_WEBHOOK_TOKEN', { infer: true });
    this.stateKey = healthTokenKey(configService.get('HEALTH_TOKEN_KEY', { infer: true }));
  }

  /**
   * Whether Oura can be connected: "sandbox" in development with OURA_SANDBOX (made-up data, no
   * sign-in), "live" with the Oura application set up, else "off". Never without health data on.
   */
  get mode(): 'off' | 'sandbox' | 'live' {
    if (!this.healthData.collecting) return 'off';
    if (this.api.sandbox) return 'sandbox';
    const live =
      this.clientId &&
      this.clientSecret &&
      this.publicApiUrl &&
      this.stateKey &&
      this.connections.canKeepTokens;
    return live ? 'live' : 'off';
  }

  get redirectUri(): string {
    return `${this.publicApiUrl}/api/v1/health-data/oura/callback`;
  }

  get webhookUrl(): string {
    return `${this.publicApiUrl}/api/v1/health-data/oura/webhook`;
  }

  /** The secret Oura echoes when it checks the webhook address. */
  webhookTokenMatches(given: string | undefined): boolean {
    return Boolean(this.webhookToken) && given === this.webhookToken;
  }

  get webhookSecret(): string {
    return this.clientSecret;
  }

  onApplicationBootstrap(): void {
    if (this.mode !== 'live' || !this.webhookToken) return;
    // Once the server is listening: Oura checks the address as each subscription is made.
    setTimeout(() => void this.keepSubscriptions(), SUBSCRIPTION_CHECK_AFTER_START_MS).unref();
  }

  /**
   * Starts connecting: Oura's sign-in address for the app to open -- or, with the sandbox ring,
   * nothing to open: it's connected at once and its made-up history read.
   */
  async startConnect(userId: string): Promise<{ url: string | null }> {
    const mode = this.mode;
    if (mode === 'sandbox') {
      await this.connectSandbox(userId);
      return { url: null };
    }
    if (mode !== 'live' || !this.stateKey) {
      throw new ServiceUnavailableException('Oura isn’t set up on this server yet');
    }
    const { verifier, challenge } = pkcePair();
    const state = sealState(
      { userId, verifier, expiresAt: Date.now() + SIGN_IN_WINDOW_MS },
      this.stateKey,
    );
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: SCOPES,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return { url: `${AUTHORIZE_URL}?${query}` };
  }

  /**
   * Where Oura sends the browser once they've signed in (or said no): the code exchanged for
   * tokens, the connection saved, the history read in the background -- then back to the app.
   */
  async finishConnect(params: {
    code?: string;
    state?: string;
    error?: string;
  }): Promise<ConnectResult> {
    if (params.error) return params.error === 'access_denied' ? 'denied' : 'failed';
    if (this.mode !== 'live' || !this.stateKey || !params.code || !params.state) return 'failed';
    const state = openState(params.state, this.stateKey, Date.now());
    if (!state) return 'failed';
    try {
      const tokens = await this.api.exchangeCode(params.code, state.verifier, this.redirectUri);
      const ouraUserId = await this.api.userId(tokens.accessToken).catch((err: unknown) => {
        this.logger.warn(`Oura user id unread: ${String(err)}`);
        return null;
      });
      const hardware = await this.api.ringHardware(tokens.accessToken).catch(() => null);
      const connection = await this.connections.connect(state.userId, ouraUserId, [
        ringName(hardware),
      ]);
      await this.connections.keepTokens(connection.id, tokens);
      void this.oneAtATime(state.userId, () => this.readHistory(connection));
      void this.keepSubscriptions();
      return 'connected';
    } catch (err) {
      this.logger.warn(`Oura connect failed: ${err instanceof Error ? err.message : String(err)}`);
      return 'failed';
    }
  }

  /**
   * A re-read of the last two days: as Health opens (at most every 15 minutes), or on Sync Now.
   * Says whether it read anything.
   */
  async syncRecent(userId: string, trigger: 'app_open' | 'manual'): Promise<{ synced: boolean }> {
    if (this.mode === 'off') return { synced: false };
    const connection = await this.connections.of(userId);
    if (!connection || connection.status === 'disconnected') return { synced: false };
    if (connection.status === 'permission_required') return { synced: false };
    if (
      trigger === 'app_open' &&
      connection.lastSyncedAt &&
      Date.now() - connection.lastSyncedAt.getTime() < APP_OPEN_EVERY_MS
    ) {
      return { synced: false };
    }
    const synced = await this.oneAtATime(userId, () =>
      this.readDays(
        connection,
        trigger,
        OURA_COLLECTIONS,
        dayFromToday(-RECENT_DAYS),
        dayFromToday(1),
      ),
    );
    if (Date.now() - this.lastSubscriptionCheck > SUBSCRIPTION_CHECK_EVERY_MS) {
      void this.keepSubscriptions();
    }
    return { synced };
  }

  /** What Oura's webhook said changed: that document's day read again, or a deletion. */
  async handleWebhook(event: OuraWebhookEvent): Promise<void> {
    try {
      if (this.mode !== 'live') return;
      const connection = await this.connections.byOuraUser(event.user_id);
      if (!connection || connection.status === 'disconnected') return;
      await this.oneAtATime(connection.userId, async () => {
        if (event.event_type === 'delete') {
          await this.deleteDocument(connection, event.object_id);
          return;
        }
        let token: string | null;
        try {
          token = await this.accessToken(connection, 'webhook');
        } catch (err) {
          if (!(err instanceof OuraTokenRefused)) throw err;
          await this.accessRemoved(connection, 'webhook');
          return;
        }
        if (!token) return;
        let day: string;
        try {
          const document = await this.api.document<{ day?: unknown }>(
            event.data_type,
            event.object_id,
            token,
          );
          if (typeof document.day !== 'string') return;
          day = document.day;
        } catch (err) {
          if (err instanceof OuraNotFound) {
            await this.deleteDocument(connection, event.object_id);
            return;
          }
          throw err;
        }
        await this.readDays(connection, 'webhook', [event.data_type], day, day, token);
      });
    } catch (err) {
      this.logger.warn(
        `Oura webhook (${event.data_type}/${event.event_type}) failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  /** Disconnecting Oura: access withdrawn at Oura, and the ring's history deleted (his call). */
  async disconnect(userId: string): Promise<{ disconnected: true; deleted: number }> {
    const { deleted } = await this.healthData.deleteHealthData(userId, { source: 'oura' });
    return { disconnected: true, deleted };
  }

  /**
   * Oura's webhook subscriptions to this server, one per collection and event: made where
   * missing, renewed where they're running out. Never throws.
   */
  async keepSubscriptions(): Promise<void> {
    if (this.mode !== 'live' || !this.webhookToken) return;
    this.lastSubscriptionCheck = Date.now();
    try {
      const existing = (await this.api.subscriptions()).filter(
        (s) => s.callback_url === this.webhookUrl,
      );
      for (const dataType of OURA_COLLECTIONS) {
        for (const eventType of WEBHOOK_EVENTS) {
          const found = existing.find(
            (s) => s.data_type === dataType && s.event_type === eventType,
          );
          try {
            if (!found) {
              await this.api.subscribe(this.webhookUrl, this.webhookToken, dataType, eventType);
            } else if (Date.parse(found.expiration_time) - Date.now() < RENEW_WITHIN_MS) {
              await this.api.renewSubscription(found.id);
            }
          } catch (err) {
            this.logger.warn(`Oura subscription ${dataType}/${eventType}: ${String(err)}`);
          }
        }
      }
    } catch (err) {
      this.logger.warn(`Oura subscriptions unread: ${String(err)}`);
    }
  }

  /** The development-only sandbox ring: connected without signing in, Oura's made-up data read. */
  private async connectSandbox(userId: string): Promise<void> {
    const hardware = await this.api.ringHardware('sandbox').catch(() => null);
    const connection = await this.connections.connect(userId, null, [
      `${ringName(hardware)} (sandbox)`,
    ]);
    void this.oneAtATime(userId, () => this.readHistory(connection));
  }

  private async readHistory(connection: OuraConnection): Promise<boolean> {
    return this.readDays(
      connection,
      'connect',
      OURA_COLLECTIONS,
      dayFromToday(-HISTORY_DAYS),
      dayFromToday(1),
    );
  }

  /**
   * Reads collections for [from, to] and saves them, clearing what Oura no longer has there.
   * A collection they didn't share is left alone; none shared at all says their membership is
   * needed. Problems are recorded on the connection; says whether anything was saved.
   */
  private async readDays(
    connection: OuraConnection,
    trigger: SyncTrigger,
    collections: readonly OuraCollection[],
    from: string,
    to: string,
    knownToken?: string,
  ): Promise<boolean> {
    const userId = connection.userId;
    try {
      const token = knownToken ?? (await this.accessToken(connection, trigger));
      if (!token) return false;
      const documents: OuraDocuments = {};
      const read: OuraCollection[] = [];
      for (const collection of collections) {
        try {
          // Oura's end_date may be exclusive: asked to the day after, kept to the window.
          const found = await this.api.list<{ day?: unknown }>(
            collection,
            token,
            from,
            dayAfter(to),
          );
          (documents as Record<string, unknown[]>)[collection] = found.filter(
            (doc) => typeof doc.day === 'string' && doc.day >= from && doc.day <= to,
          );
          read.push(collection);
        } catch (err) {
          if (!(err instanceof OuraForbidden)) throw err;
        }
      }
      if (read.length === 0) {
        await this.connections.recordProblem(userId, trigger, 'error', MEMBERSHIP_NEEDED);
        return false;
      }
      const device = connection.devices[0] ?? null;
      // A webhook names one day; everything Oura has for it is read again, so a night split in
      // two or retyped as a nap is right.
      const mapped = mapOuraDocuments(documents, device);
      const clearedSleep = read.includes('sleep')
        ? await this.nightsGone(
            userId,
            mapped.sleep.map((s) => s.sourceRef),
            from,
            to,
          )
        : [];
      await this.healthData.importOura(userId, trigger, {
        values: mapped.values,
        cleared: trigger === 'connect' ? [] : clearedIn(read, mapped, from, to),
        sleep: mapped.sleep,
        clearedSleep,
        devices: connection.devices.length > 0 ? connection.devices : null,
        // What they share, from a read of every collection (a webhook's one says nothing of it).
        granted: collections.length === OURA_COLLECTIONS.length ? read : null,
      });
      return true;
    } catch (err) {
      if (err instanceof OuraTokenRefused) {
        await this.accessRemoved(connection, trigger);
        return false;
      }
      if (err instanceof HttpException && err.getStatus() === HttpStatus.TOO_MANY_REQUESTS) {
        // Too many syncs at once: the next one catches up; nothing is wrong with the connection.
        this.logger.warn('Oura sync skipped: too many syncs at once');
        return false;
      }
      this.logger.warn(`Oura sync failed: ${err instanceof Error ? err.message : String(err)}`);
      await this.connections.recordProblem(userId, trigger, 'error', UNREACHABLE);
      return false;
    }
  }

  /** Oura refused their token: it's dropped, and Devices says to reconnect. */
  private async accessRemoved(connection: OuraConnection, trigger: SyncTrigger): Promise<void> {
    await this.connections.dropTokens(connection.id);
    await this.connections.recordProblem(
      connection.userId,
      trigger,
      'permission_required',
      ACCESS_REMOVED,
    );
  }

  /** The nights kept for [from, to] that Oura no longer has. */
  private async nightsGone(
    userId: string,
    stillThere: string[],
    from: string,
    to: string,
  ): Promise<string[]> {
    const { data, error } = await this.supabase
      .getClient()
      .from('health_sleep_sessions')
      .select('source_ref')
      .eq('user_id', userId)
      .eq('source', 'oura')
      .gte('day', from)
      .lte('day', to);
    if (error) throw new Error(`Oura nights unread: ${error.message}`);
    const keep = new Set(stillThere);
    return ((data ?? []) as { source_ref: string }[])
      .map((row) => row.source_ref)
      .filter((ref) => !keep.has(ref));
  }

  /** A document Oura deleted: exactly the figures (and night) that came from it go. */
  private async deleteDocument(connection: OuraConnection, documentId: string): Promise<void> {
    const client = this.supabase.getClient();
    const [values, nights] = await Promise.all([
      client
        .from('health_daily_metrics')
        .select('day, metric')
        .eq('user_id', connection.userId)
        .eq('source', 'oura')
        .eq('source_ref', documentId),
      client
        .from('health_sleep_sessions')
        .select('source_ref')
        .eq('user_id', connection.userId)
        .eq('source', 'oura')
        .eq('source_ref', documentId),
    ]);
    if (values.error || nights.error) {
      throw new Error(`Oura deletion unread: ${values.error?.message ?? nights.error?.message}`);
    }
    const cleared = (values.data ?? []) as { day: string; metric: string }[];
    const clearedSleep = ((nights.data ?? []) as { source_ref: string }[]).map((r) => r.source_ref);
    if (cleared.length === 0 && clearedSleep.length === 0) return;
    await this.healthData.importOura(connection.userId, 'webhook', {
      values: [],
      cleared,
      sleep: [],
      clearedSleep,
      devices: null,
      granted: null,
    });
  }

  /**
   * A working access token: the sandbox's stand-in, or theirs -- refreshed first when it's about
   * to run out, the new refresh token kept at once (the old one no longer works).
   */
  private async accessToken(
    connection: OuraConnection,
    trigger: SyncTrigger,
  ): Promise<string | null> {
    if (this.api.sandbox) return 'sandbox';
    const tokens = await this.connections.tokens(connection.id);
    if (!tokens) {
      await this.connections.recordProblem(
        connection.userId,
        trigger,
        'permission_required',
        ACCESS_REMOVED,
      );
      return null;
    }
    if (!tokens.expiresAt || tokens.expiresAt.getTime() - Date.now() > REFRESH_MARGIN_MS) {
      return tokens.accessToken;
    }
    if (!tokens.refreshToken) throw new OuraTokenRefused('No refresh token');
    const fresh: OuraTokens = await this.api.refresh(tokens.refreshToken);
    await this.connections.keepTokens(connection.id, {
      ...fresh,
      refreshToken: fresh.refreshToken ?? tokens.refreshToken,
      scope: fresh.scope ?? tokens.scope,
    });
    return fresh.accessToken;
  }

  /** Runs one person's Oura work after whatever of theirs is already running. */
  private oneAtATime<T>(userId: string, work: () => Promise<T>): Promise<T> {
    const before = this.running.get(userId) ?? Promise.resolve();
    const next = before.catch(() => undefined).then(work);
    const settled = next.catch(() => undefined);
    this.running.set(userId, settled);
    void settled.then(() => {
      if (this.running.get(userId) === settled) this.running.delete(userId);
    });
    return next;
  }
}
