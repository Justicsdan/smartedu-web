import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required env: ${name}`);
  }
  if (value.startsWith('replace_with_')) {
    throw new Error(`Env still uses placeholder value: ${name}`);
  }
  return value;
}

function optional(name: string): string | null {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith('replace_with_')) {
    return null;
  }
  return value;
}

function parsePort(value: string | undefined): number {
  const port = Number(value ?? '4000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return port;
}

function parseOrigins(value: string | undefined): string[] {
  const origins = (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGINS must contain at least one origin');
  }

  for (const origin of origins) {
    new URL(origin);
  }

  return origins;
}

function parseUrl(name: string, value: string): string {
  try {
    return new URL(value).toString().replace(/\/$/, '');
  } catch {
    throw new Error(`${name} must be a valid URL`);
  }
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV?.trim() || 'development',
  port: parsePort(process.env.PORT),
  logLevel: process.env.LOG_LEVEL?.trim() || 'info',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  supabaseUrl: parseUrl('SUPABASE_URL', required('SUPABASE_URL')),
  supabaseServiceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
  groqApiKey: optional('GROQ_API_KEY'),
  storageDriver: (process.env.STORAGE_DRIVER?.trim() || 'supabase').toLowerCase(),
  storageLocalDir: process.env.STORAGE_LOCAL_DIR?.trim() || 'data/storage',
  publicBackendUrl: optional('PUBLIC_BACKEND_URL') ? parseUrl('PUBLIC_BACKEND_URL', optional('PUBLIC_BACKEND_URL') as string) : null,
});

export type Env = typeof env;
