import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, '../..');

config({ path: resolve(packageRoot, '.env') });

const boolish = (def: boolean) =>
  z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => {
      if (typeof v === 'boolean') return v;
      if (typeof v === 'string') {
        const s = v.trim().toLowerCase();
        if (s === '') return def;
        return ['true', '1', 'yes', 'on'].includes(s);
      }
      return def;
    });

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.string().default('info'),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  STORAGE_DIR: z.string().default('./storage'),

  IMAP_HOST: z.string().default(''),
  IMAP_PORT: z.coerce.number().int().positive().default(993),
  IMAP_SECURE: boolish(true),
  IMAP_USER: z.string().default(''),
  IMAP_PASSWORD: z.string().default(''),
  IMAP_MAILBOX: z.string().default('INBOX'),
  IMAP_ALLOW_INVALID_CERT: boolish(false),
  GOAUDITS_FROM_FILTER: z.string().default(''),
  GOAUDITS_FROM_ADDRESS: z.string().default(''),
  GOAUDITS_SUBJECT_FILTER: z.string().default(''),

  INGEST_CRON: z.string().default('0 */5 * * *'),
  AUTO_INGEST: boolish(true),
  AUTO_SYNC: boolish(true),
  COMPANY_SYNC_CRON: z.string().default('30 4,9,14,19,23 * * *'),
  AUTO_COMPANY_SYNC: boolish(true),

  AUTH_SECRET: z.string().default('goaudits-dev-secret-change-me'),
  AUTH_TOKEN_TTL_HOURS: z.coerce.number().int().positive().default(12),
  ADMIN_USERNAME: z.string().default('admin'),
  ADMIN_PASSWORD: z.string().default('Admin@123'),

  ROUTESTAR_BASE_URL: z.string().default('https://emnrv.routestar.online'),
  ROUTESTAR_USERNAME: z.string().default(''),
  ROUTESTAR_PASSWORD: z.string().default(''),
  CUSTOMER_SYNC_CRON: z.string().default('0 3 * * *'),
  AUTO_CUSTOMER_SYNC: boolish(false),
  PUPPETEER_HEADLESS: boolish(true),

  GOAUDITS_USERNAME: z.string().default(''),
  GOAUDITS_PASSWORD: z.string().default(''),

  ZOHO_ACCOUNTS_DOMAIN: z.string().url().default('https://accounts.zoho.com'),
  ZOHO_API_DOMAIN: z.string().url().default('https://www.zohoapis.com'),
  BIGIN_CLIENT_ID: z.string().default(''),
  BIGIN_CLIENT_SECRET: z.string().default(''),
  BIGIN_REFRESH_TOKEN: z.string().default(''),
  BIGIN_PIPELINE_MODULE: z.string().default('Pipelines'),
  BIGIN_COMPANY_MODULE: z.string().default('Accounts'),
  BIGIN_CONTACT_MODULE: z.string().default('Contacts'),
  BIGIN_DEFAULT_PIPELINE: z.string().default(''),
  BIGIN_DEFAULT_STAGE: z.string().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const storageDir = resolve(packageRoot, env.STORAGE_DIR);

export const imapConfigured = Boolean(env.IMAP_HOST && env.IMAP_USER && env.IMAP_PASSWORD);

export const biginConfigured = Boolean(
  env.BIGIN_CLIENT_ID && env.BIGIN_CLIENT_SECRET && env.BIGIN_REFRESH_TOKEN,
);
