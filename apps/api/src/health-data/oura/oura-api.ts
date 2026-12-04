import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import type { OuraCollection } from './oura-mapping';

// Oura's API (v2, cloud.ouraring.com/v2/docs): the person's data with their token, OAuth with the
// application's id and secret, and webhook subscriptions. Every request names the app (Oura
// requires a User-Agent). In sandbox mode (OURA_SANDBOX, never in production) data reads go to
// Oura's made-up data instead, which answers any token.

const API = 'https://api.ouraring.com';
export const AUTHORIZE_URL = 'https://cloud.ouraring.com/oauth/authorize';
const USER_AGENT = 'Progresso/1.0';
const TIMEOUT_MS = 15_000;
/** The longest we'll wait when Oura says to slow down, before giving up this time. */
const MAX_RETRY_AFTER_S = 20;
const MAX_PAGES = 20;

/** Oura refused the token: it's expired, revoked, or access was removed in Oura's app. */
export class OuraTokenRefused extends Error {}
/** Oura won't share this: the data type wasn't allowed, or the Oura Membership has lapsed. */
export class OuraForbidden extends Error {}
/** Oura couldn't be reached, or answered with an error of its own. */
export class OuraUnavailable extends Error {}
/** Oura has no such document (deleted). */
export class OuraNotFound extends Error {}

export interface OuraTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scope: string | null;
}

export interface OuraSubscription {
  id: string;
  callback_url: string;
  event_type: string;
  data_type: string;
  expiration_time: string;
}

@Injectable()
export class OuraApi {
  private readonly logger = new Logger(OuraApi.name);
  readonly sandbox: boolean;
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(configService: ConfigService<EnvironmentVariables, true>) {
    this.sandbox = configService.get('OURA_SANDBOX', { infer: true });
    this.clientId = configService.get('OURA_CLIENT_ID', { infer: true });
    this.clientSecret = configService.get('OURA_CLIENT_SECRET', { infer: true });
  }

  /** Every document of a collection whose day falls in [startDate, endDate]. */
  async list<T>(
    collection: OuraCollection,
    token: string,
    startDate: string,
    endDate: string,
  ): Promise<T[]> {
    const documents: T[] = [];
    let nextToken: string | null = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const query = new URLSearchParams({ start_date: startDate, end_date: endDate });
      if (nextToken) query.set('next_token', nextToken);
      const body = (await this.get(`${this.dataPath(collection)}?${query}`, token)) as {
        data?: T[];
        next_token?: string | null;
      };
      documents.push(...(body.data ?? []));
      nextToken = body.next_token ?? null;
      if (!nextToken) break;
    }
    return documents;
  }

  /** One document by its id. */
  async document<T>(collection: OuraCollection, id: string, token: string): Promise<T> {
    return (await this.get(`${this.dataPath(collection)}/${encodeURIComponent(id)}`, token)) as T;
  }

  /** The person's Oura id (any token may read it; nothing else of theirs is asked for). */
  async userId(token: string): Promise<string | null> {
    if (this.sandbox) return null;
    const body = (await this.get('/v2/usercollection/personal_info', token)) as { id?: unknown };
    return typeof body.id === 'string' && body.id ? body.id : null;
  }

  /** Their ring's model, as Oura names it ("gen3"), where it can be read. */
  async ringHardware(token: string): Promise<string | null> {
    const path = this.sandbox
      ? '/v2/sandbox/usercollection/ring_configuration'
      : '/v2/usercollection/ring_configuration';
    const body = (await this.get(path, token)) as { data?: { hardware_type?: unknown }[] };
    const latest = body.data?.[body.data.length - 1];
    return typeof latest?.hardware_type === 'string' ? latest.hardware_type : null;
  }

  async exchangeCode(code: string, verifier: string, redirectUri: string): Promise<OuraTokens> {
    return this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    });
  }

  /** A new token pair. The refresh token works once: the new one must be kept. */
  async refresh(refreshToken: string): Promise<OuraTokens> {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  /** Withdraws Progresso's access at Oura. Best effort: a failure is logged, never thrown. */
  async revoke(accessToken: string): Promise<void> {
    try {
      const response = await this.fetch(
        `${API}/oauth/revoke?access_token=${encodeURIComponent(accessToken)}`,
        { method: 'GET' },
      );
      if (!response.ok && response.status !== 400 && response.status !== 401) {
        this.logger.warn(`Oura revoke answered ${response.status}`);
      }
    } catch (err) {
      this.logger.warn(`Oura revoke failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async subscriptions(): Promise<OuraSubscription[]> {
    const response = await this.fetch(`${API}/v2/webhook/subscription`, {
      method: 'GET',
      headers: this.clientHeaders(),
    });
    if (!response.ok) throw new OuraUnavailable(`Oura subscriptions: ${response.status}`);
    const body = (await response.json()) as OuraSubscription[] | { data?: OuraSubscription[] };
    return Array.isArray(body) ? body : (body.data ?? []);
  }

  async subscribe(
    callbackUrl: string,
    verificationToken: string,
    dataType: string,
    eventType: string,
  ): Promise<void> {
    const response = await this.fetch(`${API}/v2/webhook/subscription`, {
      method: 'POST',
      headers: { ...this.clientHeaders(), 'content-type': 'application/json' },
      body: JSON.stringify({
        callback_url: callbackUrl,
        verification_token: verificationToken,
        event_type: eventType,
        data_type: dataType,
      }),
    });
    if (!response.ok) {
      throw new OuraUnavailable(`Oura subscribe ${dataType}/${eventType}: ${response.status}`);
    }
  }

  async renewSubscription(id: string): Promise<void> {
    const response = await this.fetch(
      `${API}/v2/webhook/subscription/renew/${encodeURIComponent(id)}`,
      { method: 'PUT', headers: this.clientHeaders() },
    );
    if (!response.ok) throw new OuraUnavailable(`Oura renew ${id}: ${response.status}`);
  }

  private dataPath(collection: OuraCollection): string {
    return `/v2/${this.sandbox ? 'sandbox/' : ''}usercollection/${collection}`;
  }

  private clientHeaders(): Record<string, string> {
    return { 'x-client-id': this.clientId, 'x-client-secret': this.clientSecret };
  }

  private async token(form: Record<string, string>): Promise<OuraTokens> {
    const response = await this.fetch(`${API}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        ...form,
        client_id: this.clientId,
        client_secret: this.clientSecret,
      }).toString(),
    });
    if (response.status === 400 || response.status === 401) {
      // invalid_grant: a used, expired or revoked code or refresh token.
      throw new OuraTokenRefused(`Oura token request refused (${response.status})`);
    }
    if (!response.ok) throw new OuraUnavailable(`Oura token request: ${response.status}`);
    const body = (await response.json()) as {
      access_token?: unknown;
      refresh_token?: unknown;
      expires_in?: unknown;
      scope?: unknown;
    };
    if (typeof body.access_token !== 'string' || !body.access_token) {
      throw new OuraUnavailable('Oura sent no access token');
    }
    return {
      accessToken: body.access_token,
      refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : null,
      expiresAt:
        typeof body.expires_in === 'number' ? new Date(Date.now() + body.expires_in * 1000) : null,
      scope: typeof body.scope === 'string' ? body.scope : null,
    };
  }

  /** A data GET, waiting once where Oura asks us to slow down or stumbles. */
  private async get(path: string, token: string, attempt = 0): Promise<unknown> {
    const response = await this.fetch(`${API}${path}`, {
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
    });
    if (response.ok) return response.json();
    if (response.status === 401) throw new OuraTokenRefused('Oura refused the token');
    if (response.status === 403) throw new OuraForbidden('Oura won’t share this');
    if (response.status === 404) throw new OuraNotFound('Oura has no such document');
    if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const waitS =
        response.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 1;
      if (waitS <= MAX_RETRY_AFTER_S) {
        await new Promise((resolve) => setTimeout(resolve, waitS * 1000));
        return this.get(path, token, attempt + 1);
      }
    }
    throw new OuraUnavailable(`Oura answered ${response.status}`);
  }

  private async fetch(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await fetch(url, {
        ...init,
        headers: {
          accept: 'application/json',
          'user-agent': USER_AGENT,
          ...(init.headers as Record<string, string> | undefined),
        },
        signal: controller.signal,
      });
    } catch (err) {
      throw new OuraUnavailable(
        `Oura couldn’t be reached: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}
