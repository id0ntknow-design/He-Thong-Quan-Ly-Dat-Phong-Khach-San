import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const { PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD, APP_RW_PASSWORD, REPORTING_RO_PASSWORD } = process.env;
const url = new URL('postgresql://localhost');
url.hostname = PGHOST ?? 'localhost';
url.port = PGPORT ?? '5432';
url.pathname = PGDATABASE ?? 'hotel_ota';
url.username = PGUSER ?? 'db_migrator';
url.password = PGPASSWORD ?? '';

execFileSync('node', ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: url.href },
  stdio: 'inherit',
});

const client = new pg.Client({ connectionString: url.href });
await client.connect();
try {
  await client.query('SELECT pg_advisory_lock(117707)');
  for (const [role, password] of [['app_rw', APP_RW_PASSWORD], ['reporting_ro', REPORTING_RO_PASSWORD]]) {
    if (!password) throw new Error(`Missing password for ${role}`);
    const { rowCount } = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
    if (rowCount && rowCount > 0) {
      const { rows } = await client.query("SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', $1::text, $2::text) AS sql", [role, password]);
      await client.query(rows[0].sql);
    }
  }
  const seedUrl = new URL('./seed_demo.sql', import.meta.url);
  if (process.env.SEED_DEMO === 'true' && existsSync(seedUrl)) {
    const { rows: tableCheck } = await client.query("SELECT to_regclass('public.users') IS NOT NULL AS has_users_table");
    if (tableCheck[0]?.has_users_table) {
      const { rows } = await client.query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
      if (!rows[0].has_users) {
        await client.query(await readFile(seedUrl, 'utf8'));
      }
    }
  }
} finally {
  await client.end();
}
