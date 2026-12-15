import type { PoolClient } from 'pg';
import { first, type DB } from './booking-store.js';

export type Operation = 'submit' | 'approve' | 'reject' | 'cancel' | 'room_create' | 'room_update' |
  'suspend' | 'resume' | 'maintenance' | 'maintenance_remove';

export class Decision {
  constructor(private readonly fixture = false) {}

  async now(db: DB) {
    if (!this.fixture) return new Date();
    // Evaluate the real-time fallback at this statement, after any room-lock wait.
    const clock = await first<{ at: Date }>(db,
      'SELECT coalesce(fixed_at, statement_timestamp()) AS at FROM test_support.clock WHERE singleton', []);
    if (!clock) throw new Error('Missing PA4 decision clock.');
    return clock.at;
  }

  async beforeCommit(client: PoolClient, operation: Operation) {
    if (this.fixture && await first(client, 'SELECT 1 FROM test_support.fault_hook WHERE operation=$1', [operation])) {
      throw new Error('Injected PA4 persistence failure.');
    }
  }
}

export function fixtureProfile(databaseUrl: string) {
  const profile = process.env.ROOM4U_PROFILE;
  if (profile === undefined || profile === 'release') return false;
  if (profile !== 'test' || process.env.NODE_ENV === 'production' ||
      !/^\/room4u_(?:func|test)(?:_[a-z0-9]+)*$/.test(new URL(databaseUrl).pathname)) {
    throw new Error('ROOM4U_PROFILE=test requires a dedicated room4u_func or room4u_test database and a non-production process.');
  }
  return true;
}
