import { createApp } from './app.js';
import { createVerifyUid } from './auth/firebase.js';
import { createFindProfile } from './auth/users.js';
import { readServerConfig } from './config.js';
import { createPool } from './db/pool.js';

async function start() {
  const config = readServerConfig();
  const verifyUid = createVerifyUid(config.firebaseProjectId);
  const pool = createPool(config.databaseUrl);
  pool.on('error', () => console.error('An idle PostgreSQL connection failed.'));

  try {
    // Detect missing migrations and missing runtime grants before serving requests.
    await pool.query('SELECT id, firebase_uid, email, full_name, role, student_code, phone FROM public.users WHERE false');
    const app = createApp({ verifyUid, findProfile: createFindProfile(pool) }, config.webOrigin);
    const server = app.listen(config.port, config.host);
    server.once('listening', () => console.log(`Room4U API listening on ${config.host}:${config.port}`));
    server.once('error', (error: NodeJS.ErrnoException) => {
      console.error('HTTP server failed.', error.code ?? '');
      process.exitCode = 1;
      void pool.end();
    });

    const shutdown = () => server.close(() => void pool.end());
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    await pool.end();
    throw new Error('Cannot read public.users. Check PostgreSQL, migrations, and runtime grants.', { cause: error });
  }
}

try {
  await start();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Cannot start Room4U API.');
  process.exitCode = 1;
}
