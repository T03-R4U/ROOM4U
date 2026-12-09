import { readdir, readFile } from 'node:fs/promises';
import { requiredEnv } from '../config.js';
import { createPool } from './pool.js';

async function migrate() {
  const directory = new URL('../../migrations/', import.meta.url);
  const files = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
  if (!files.length) {
    throw new Error('No SQL migrations found.');
  }

  const pool = createPool(requiredEnv('MIGRATION_DATABASE_URL'));
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Serialize migration runs on the same database, including first-time setup.
      await client.query('SELECT pg_advisory_xact_lock(662026)');
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
          name text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      const { rows } = await client.query<{ name: string }>('SELECT name FROM public.schema_migrations');
      const applied = new Set(rows.map(({ name }) => name));
      const pending = files.filter((name) => !applied.has(name));

      for (const file of pending) {
        await client.query(await readFile(new URL(file, directory), 'utf8'));
        await client.query('INSERT INTO public.schema_migrations (name) VALUES ($1)', [file]);
      }
      await client.query('COMMIT');
      console.log(pending.length ? `Applied: ${pending.join(', ')}` : 'No pending migrations.');
    } finally {
      // Discard the connection so an open transaction is rolled back even after a failure.
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}

try {
  await migrate();
} catch (error) {
  const code = (error as { code?: string }).code;
  console.error('Migration failed.', code ?? (error instanceof Error ? error.message : ''));
  process.exitCode = 1;
}
