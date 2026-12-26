import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = (
  process.env['DATABASE_URL_UNPOOLED'] ||
  process.env['POSTGRES_URL_NON_POOLING'] ||
  process.env['DATABASE_URL'] ||
  process.env['POSTGRES_URL']
)?.trim();

function buildCredentials() {
  if (databaseUrl) {
    const lower = databaseUrl.toLowerCase();
    const disableSsl =
      process.env['DATABASE_SSL']?.toLowerCase() === 'false' ||
      lower.includes('sslmode=disable') ||
      lower.includes('localhost') ||
      lower.includes('127.0.0.1');
    return {
      url: databaseUrl,
      ssl: disableSsl ? false : { rejectUnauthorized: false },
    };
  }

  const sqlHost = process.env['SQL_HOST'];
  const sqlDbName = process.env['SQL_DB_NAME'];
  const user = process.env['SQL_ADMIN_USER'];
  const password = process.env['SQL_ADMIN_PASSWORD'];

  if (!sqlHost) throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
  if (!user) throw new Error('SQL_ADMIN_USER must be set in environment variables.');
  if (!password) throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');

  return {
    host: sqlHost,
    user,
    password,
    database: sqlDbName,
    ssl: false as const,
  };
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: buildCredentials(),
  verbose: true,
});
