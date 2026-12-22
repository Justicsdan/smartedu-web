import { Pool, QueryResult, QueryResultRow } from 'pg';
import { env } from '../config/env';

export const pool = new Pool({
  connectionString: env.databaseUrl,
  max: 10,
  keepAlive: true,
  idleTimeoutMillis: 0,
  connectionTimeoutMillis: 10000,
  application_name: 'smartedu-backend',
});

pool.on('error', (error) => {
  console.error('Unexpected database pool error:', error.message);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  try {
    return await pool.query<T>(text, params as never[]);
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (!/connection terminated|connection timeout|ECONNRESET|ETIMEDOUT/i.test(msg)) throw error;
    await new Promise(r => setTimeout(r, 250));
    return pool.query<T>(text, params as never[]);
  }
}

export async function warmPool(count = 4): Promise<void> {
  await Promise.allSettled(Array.from({ length: count }, async () => {
    const client = await pool.connect();
    try { await client.query('select 1'); } finally { client.release(); }
  }));
}

export async function checkDatabaseConnection(): Promise<boolean> {
  const result = await query<{ ok: number }>('select 1 as ok');
  return result.rows[0]?.ok === 1;
}

export async function closePool(): Promise<void> {
  await pool.end();
}
