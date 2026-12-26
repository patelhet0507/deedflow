import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function resolveSslOption(connectionString?: string): false | { rejectUnauthorized: boolean } | undefined {
  const override = process.env['DATABASE_SSL']?.toLowerCase();
  if (override === 'false' || override === '0') return false;
  if (override === 'true' || override === '1') return { rejectUnauthorized: false };
  if (!connectionString) return undefined;
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable') || lower.includes('localhost') || lower.includes('127.0.0.1')) {
    return false;
  }
  return { rejectUnauthorized: false };
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = (
      process.env['DATABASE_URL'] ||
      process.env['POSTGRES_URL'] ||
      process.env['POSTGRES_PRISMA_URL'] ||
      process.env['DATABASE_URL_UNPOOLED'] ||
      process.env['POSTGRES_URL_NON_POOLING']
    )?.trim();
    const maxConnections = process.env['VERCEL'] ? 3 : 10;
    const host = process.env['SQL_HOST'] || process.env['PGHOST'];
    const user = process.env['SQL_USER'] || process.env['PGUSER'] || process.env['POSTGRES_USER'];
    const password = process.env['SQL_PASSWORD'] || process.env['PGPASSWORD'] || process.env['POSTGRES_PASSWORD'];
    const database = process.env['SQL_DB_NAME'] || process.env['PGDATABASE'] || process.env['POSTGRES_DATABASE'];
    const useSsl = Boolean(!process.env['SQL_HOST'] && process.env['PGHOST']);

    global._postgresPool = databaseUrl
      ? new Pool({
          connectionString: databaseUrl,
          ssl: resolveSslOption(databaseUrl),
          max: maxConnections,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 15000,
        })
      : new Pool({
          host,
          user,
          password,
          database,
          ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
          max: maxConnections,
          connectionTimeoutMillis: 15000,
        });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
