export interface EnvironmentVariables {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  HOST: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  CORS_ORIGIN: string;
  /** Optional. Empty string means the integration stays disabled. */
  SENTRY_DSN: string;
  /** Optional. Empty string means the webhook route rejects everything. */
  REVENUECAT_WEBHOOK_SECRET: string;
  /** Optional. Empty string means AI nutrition estimation stays disabled. */
  ANTHROPIC_API_KEY: string;
  /** Optional. An api.data.gov key; empty means barcodes aren't looked up in USDA's Branded Foods. */
  USDA_FDC_API_KEY: string;
  /** Optional. Empty string means the daily-notifications trigger route rejects everything. */
  INTERNAL_NOTIFICATIONS_SECRET: string;
  /** Optional. Empty string means no welcome email is sent (users/welcome-email.service.ts). */
  RESEND_API_KEY: string;
  /** Optional. The welcome email's sender, e.g. "Progresso <hello@yourdomain.com>"; empty sends none. */
  EMAIL_FROM: string;
  /**
   * Optional, off unless "true". Whether health data is collected (health-data/): stays off until
   * Phase 3 of the Health & Wearables brief ships with its permission wording and Privacy Policy.
   */
  HEALTH_DATA_ENABLED: boolean;
  /** Optional. 32 bytes, base64: encrypts health providers' tokens (Oura). Empty stores none. */
  HEALTH_TOKEN_KEY: string;
  /**
   * Optional. The API's own public address (https://..., no path), which Oura sends people back to
   * after signing in and posts its webhooks to. Empty means Oura can't be connected.
   */
  PUBLIC_API_URL: string;
  /** Optional. The Oura API application's client id and secret; empty means Oura is off. */
  OURA_CLIENT_ID: string;
  OURA_CLIENT_SECRET: string;
  /** Optional. The secret Oura echoes when it checks the webhook address. */
  OURA_WEBHOOK_TOKEN: string;
  /**
   * Optional, off unless "true", and never in production: every Oura read goes to Oura's sandbox
   * (made-up data, any token), so a development build can connect a "sandbox ring".
   */
  OURA_SANDBOX: boolean;
}

const NODE_ENVS: EnvironmentVariables['NODE_ENV'][] = ['development', 'production', 'test'];

export function validate(config: Record<string, unknown>): EnvironmentVariables {
  const nodeEnv = (config.NODE_ENV as string) || 'development';
  if (!NODE_ENVS.includes(nodeEnv as EnvironmentVariables['NODE_ENV'])) {
    throw new Error(`Invalid NODE_ENV "${nodeEnv}". Expected one of: ${NODE_ENVS.join(', ')}`);
  }

  for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const) {
    if (!config[key] || typeof config[key] !== 'string') {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const healthTokenKey = (config.HEALTH_TOKEN_KEY as string) || '';
  if (healthTokenKey && Buffer.from(healthTokenKey, 'base64').length !== 32) {
    throw new Error('Invalid HEALTH_TOKEN_KEY. Expected 32 bytes, base64-encoded.');
  }

  const publicApiUrl = ((config.PUBLIC_API_URL as string) || '').replace(/\/+$/, '');
  if (publicApiUrl && !/^https?:\/\/[^/\s]+$/.test(publicApiUrl)) {
    throw new Error('Invalid PUBLIC_API_URL. Expected an address like https://api.example.com.');
  }

  const port = Number(config.PORT ?? 4000);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid PORT "${String(config.PORT)}". Expected a positive integer.`);
  }

  return {
    NODE_ENV: nodeEnv as EnvironmentVariables['NODE_ENV'],
    PORT: port,
    HOST: (config.HOST as string) || '0.0.0.0',
    SUPABASE_URL: config.SUPABASE_URL as string,
    SUPABASE_SERVICE_ROLE_KEY: config.SUPABASE_SERVICE_ROLE_KEY as string,
    CORS_ORIGIN: (config.CORS_ORIGIN as string) || '*',
    SENTRY_DSN: (config.SENTRY_DSN as string) || '',
    REVENUECAT_WEBHOOK_SECRET: (config.REVENUECAT_WEBHOOK_SECRET as string) || '',
    ANTHROPIC_API_KEY: (config.ANTHROPIC_API_KEY as string) || '',
    USDA_FDC_API_KEY: (config.USDA_FDC_API_KEY as string) || '',
    INTERNAL_NOTIFICATIONS_SECRET: (config.INTERNAL_NOTIFICATIONS_SECRET as string) || '',
    RESEND_API_KEY: (config.RESEND_API_KEY as string) || '',
    EMAIL_FROM: (config.EMAIL_FROM as string) || '',
    HEALTH_DATA_ENABLED: String(config.HEALTH_DATA_ENABLED ?? '').toLowerCase() === 'true',
    HEALTH_TOKEN_KEY: healthTokenKey,
    PUBLIC_API_URL: publicApiUrl,
    OURA_CLIENT_ID: (config.OURA_CLIENT_ID as string) || '',
    OURA_CLIENT_SECRET: (config.OURA_CLIENT_SECRET as string) || '',
    OURA_WEBHOOK_TOKEN: (config.OURA_WEBHOOK_TOKEN as string) || '',
    OURA_SANDBOX:
      nodeEnv !== 'production' && String(config.OURA_SANDBOX ?? '').toLowerCase() === 'true',
  };
}
