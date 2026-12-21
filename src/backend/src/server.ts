import { createApp } from './app.js';
import { createVerifyUid } from './auth/firebase.js';
import { createFindProfile } from './auth/users.js';
import { readServerConfig } from './config.js';
import { assertSuspensionStorage } from './db/booking-store.js';
import { createPool } from './db/pool.js';
import { Decision, fixtureProfile } from './db/decision.js';

async function start() {
  const config = readServerConfig();
  const useFixture = fixtureProfile(config.databaseUrl);
  const decision = new Decision(useFixture);
  const verifyUid = createVerifyUid(config.firebaseProjectId);
  const pool = createPool(config.databaseUrl);
  pool.on('error', () => console.error('An idle PostgreSQL connection failed.'));

  try {
    // Detect missing migrations and read grants before serving requests.
    await pool.query(`SELECT 1 FROM public.users, public.rooms, public.room_equipment,
      public.booking_requests, public.booking_events, public.maintenance_blocks, public.room_occupancy WHERE false`);
    try {
      await assertSuspensionStorage(pool);
    } catch (error) {
      throw new Error('Room suspension storage is not ready. Apply migration 003 and rerun scripts/grant-runtime.sql.', { cause: error });
    }
    if (useFixture) {
      await decision.now(pool);
      await pool.query('SELECT operation FROM test_support.fault_hook WHERE false');
    }
    const photoRefs = new Set((process.env.ROOM_PHOTO_REFS ?? '').split(',').map(ref => ref.trim()).filter(Boolean));
    const app = createApp({ verifyUid, findProfile: createFindProfile(pool) }, pool,
      { webOrigin: config.webOrigin, decision, photoRefs });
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
    const message = error instanceof Error && error.message.startsWith('Room suspension storage')
      ? error.message : 'Cannot read the Room4U schema. Check migrations, runtime grants, and fixture SQL for the test profile.';
    throw new Error(message, { cause: error });
  }
}

try {
  await start();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Cannot start Room4U API.');
  process.exitCode = 1;
}
