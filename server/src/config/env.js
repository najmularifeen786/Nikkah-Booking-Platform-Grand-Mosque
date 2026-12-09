import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_COOKIE_NAME: z.string().min(1).default('nikah_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  N8N_WEBHOOK_URL: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().url().optional()
  ),
  N8N_INTEGRATION_SECRET: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().min(32).optional()
  ),
  PII_ENCRYPTION_KEY: z.string().optional().refine(
    (value) => !value || Buffer.from(value, 'base64').length === 32,
    'PII_ENCRYPTION_KEY must be a base64-encoded 32-byte key'
  )
});

const parsed = envSchema.refine(
  (value) => !value.N8N_WEBHOOK_URL || Boolean(value.N8N_INTEGRATION_SECRET),
  'N8N_INTEGRATION_SECRET is required when N8N_WEBHOOK_URL is configured'
).safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
  throw new Error(`Invalid server environment: ${problems}`);
}

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  mongoUri: parsed.data.MONGODB_URI,
  frontendOrigins: parsed.data.FRONTEND_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean),
  sessionCookieName: parsed.data.SESSION_COOKIE_NAME,
  sessionTtlDays: parsed.data.SESSION_TTL_DAYS,
  n8nWebhookUrl: parsed.data.N8N_WEBHOOK_URL || null,
  n8nIntegrationSecret: parsed.data.N8N_INTEGRATION_SECRET || null,
  piiEncryptionKey: parsed.data.PII_ENCRYPTION_KEY
};
