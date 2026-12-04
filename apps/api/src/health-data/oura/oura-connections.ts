import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { SupabaseService } from '../../supabase/supabase.service';
import { decryptHealthToken, encryptHealthToken, healthTokenKey } from '../health-token-crypto';
import { OuraApi, type OuraTokens } from './oura-api';

/** A person's Oura connection, as the server reads it. */
export interface OuraConnection {
  id: string;
  userId: string;
  status: string;
  ouraUserId: string | null;
  devices: string[];
  lastSyncedAt: Date | null;
}

interface ConnectionRow {
  id: string;
  user_id: string;
  status: string;
  provider_user_id: string | null;
  devices: string[] | null;
  last_synced_at: string | null;
}

const COLUMNS = 'id, user_id, status, provider_user_id, devices, last_synced_at';

function fromRow(row: ConnectionRow): OuraConnection {
  return {
    id: row.id,
    userId: row.user_id,
    status: row.status,
    ouraUserId: row.provider_user_id,
    devices: row.devices ?? [],
    lastSyncedAt: row.last_synced_at ? new Date(row.last_synced_at) : null,
  };
}

/**
 * Oura connections and their tokens (health_connections, health_provider_tokens): the tokens are
 * encrypted with HEALTH_TOKEN_KEY before they're stored and only ever decrypted here, on the
 * server. Kept apart from the sync so "Delete my health data" and account deletion can withdraw
 * Oura's access without depending on it.
 */
@Injectable()
export class OuraConnections {
  private readonly logger = new Logger(OuraConnections.name);
  private readonly key: Buffer | null;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly api: OuraApi,
    configService: ConfigService<EnvironmentVariables, true>,
  ) {
    this.key = healthTokenKey(configService.get('HEALTH_TOKEN_KEY', { infer: true }));
  }

  get canKeepTokens(): boolean {
    return this.key !== null;
  }

  async of(userId: string): Promise<OuraConnection | null> {
    const { data, error } = await this.supabase
      .getClient()
      .from('health_connections')
      .select(COLUMNS)
      .eq('user_id', userId)
      .eq('provider', 'oura')
      .maybeSingle();
    if (error) throw new Error(`Oura connection read failed: ${error.message}`);
    return data ? fromRow(data as ConnectionRow) : null;
  }

  /** Whose Oura account this is, from Oura's own id (a webhook's user_id). */
  async byOuraUser(ouraUserId: string): Promise<OuraConnection | null> {
    const { data, error } = await this.supabase
      .getClient()
      .from('health_connections')
      .select(COLUMNS)
      .eq('provider', 'oura')
      .eq('provider_user_id', ouraUserId)
      .maybeSingle();
    if (error) throw new Error(`Oura connection lookup failed: ${error.message}`);
    return data ? fromRow(data as ConnectionRow) : null;
  }

  /**
   * Their Oura connection, made or brought up to date as they connect: syncing, with their ring.
   * An Oura account connected by someone else before moves to them (webhooks follow the latest).
   */
  async connect(
    userId: string,
    ouraUserId: string | null,
    devices: string[],
  ): Promise<OuraConnection> {
    const client = this.supabase.getClient();
    if (ouraUserId) {
      const { error: moveError } = await client
        .from('health_connections')
        .update({ provider_user_id: null })
        .eq('provider', 'oura')
        .eq('provider_user_id', ouraUserId)
        .neq('user_id', userId);
      if (moveError) throw new Error(`Oura account move failed: ${moveError.message}`);
    }
    const { data, error } = await client
      .from('health_connections')
      .upsert(
        {
          user_id: userId,
          provider: 'oura',
          status: 'syncing',
          provider_user_id: ouraUserId,
          devices,
          last_error: null,
        },
        { onConflict: 'user_id,provider' },
      )
      .select(COLUMNS)
      .single();
    if (error || !data) throw new Error(`Oura connection save failed: ${error?.message}`);
    return fromRow(data as ConnectionRow);
  }

  async tokens(connectionId: string): Promise<OuraTokens | null> {
    if (!this.key) return null;
    const { data, error } = await this.supabase
      .getClient()
      .from('health_provider_tokens')
      .select('access_token_enc, refresh_token_enc, expires_at, scope')
      .eq('connection_id', connectionId)
      .maybeSingle();
    if (error) throw new Error(`Oura token read failed: ${error.message}`);
    if (!data) return null;
    const row = data as {
      access_token_enc: string;
      refresh_token_enc: string | null;
      expires_at: string | null;
      scope: string | null;
    };
    return {
      accessToken: decryptHealthToken(row.access_token_enc, this.key, connectionId),
      refreshToken: row.refresh_token_enc
        ? decryptHealthToken(row.refresh_token_enc, this.key, connectionId)
        : null,
      expiresAt: row.expires_at ? new Date(row.expires_at) : null,
      scope: row.scope,
    };
  }

  async keepTokens(connectionId: string, tokens: OuraTokens): Promise<void> {
    if (!this.key) throw new Error('HEALTH_TOKEN_KEY isn’t set');
    const { error } = await this.supabase
      .getClient()
      .from('health_provider_tokens')
      .upsert(
        {
          connection_id: connectionId,
          access_token_enc: encryptHealthToken(tokens.accessToken, this.key, connectionId),
          refresh_token_enc: tokens.refreshToken
            ? encryptHealthToken(tokens.refreshToken, this.key, connectionId)
            : null,
          expires_at: tokens.expiresAt?.toISOString() ?? null,
          scope: tokens.scope,
        },
        { onConflict: 'connection_id' },
      );
    if (error) throw new Error(`Oura token save failed: ${error.message}`);
  }

  async dropTokens(connectionId: string): Promise<void> {
    const { error } = await this.supabase
      .getClient()
      .from('health_provider_tokens')
      .delete()
      .eq('connection_id', connectionId);
    if (error) this.logger.warn(`Oura token removal failed: ${error.message}`);
  }

  /** Says what's wrong on their connection (Devices shows it) and records the failed sync. */
  async recordProblem(
    userId: string,
    trigger: string,
    status: 'error' | 'permission_required',
    message: string,
  ): Promise<void> {
    const client = this.supabase.getClient();
    const { error } = await client.rpc('record_health_sync_failure', {
      p_user: userId,
      p_provider: 'oura',
      p_trigger: trigger,
      p_error: message,
    });
    if (error) this.logger.warn(`record_health_sync_failure failed: ${error.message}`);
    if (status === 'permission_required') {
      const { error: statusError } = await client
        .from('health_connections')
        .update({ status })
        .eq('user_id', userId)
        .eq('provider', 'oura');
      if (statusError) this.logger.warn(`Oura status update failed: ${statusError.message}`);
    }
  }

  /**
   * Withdraws Progresso's access at Oura and drops the tokens -- before their Oura data is
   * deleted, or their account. Never fails what called it: Oura being unreachable must not stop
   * anyone deleting their data, and the tokens go regardless.
   */
  async forget(userId: string): Promise<void> {
    try {
      const connection = await this.of(userId);
      if (!connection) return;
      const tokens = await this.tokens(connection.id).catch(() => null);
      if (tokens) await this.api.revoke(tokens.accessToken);
      await this.dropTokens(connection.id);
    } catch (err) {
      this.logger.warn(
        `Forgetting Oura access failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
