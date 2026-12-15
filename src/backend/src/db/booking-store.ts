import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { conflict, dependencyUnavailable, notFound } from '../http/api-error.js';

export type DB = Pool | PoolClient;
export type Room = { id: string; code: string; name: string; floor: string | null; capacity: number;
  description: string | null; photo_ref: string | null; state: 'active' | 'suspended' };

export async function first<T extends QueryResultRow>(db: DB, sql: string, values: unknown[]) {
  return (await db.query<T>(sql, values)).rows[0];
}

export async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    await client.query("SET LOCAL lock_timeout = '3000ms'");
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function lockRoom(client: PoolClient, id: string) {
  const room = await first<Room>(client, 'SELECT * FROM public.rooms WHERE id = $1 FOR UPDATE', [id]);
  if (!room) throw notFound();
  return room;
}

type Occupancy = { room_id: string; booking_id: string | null; maintenance_id: string | null; start_at: Date; end_at: Date };

export async function occupied(db: DB, roomId: string, start: Date, end: Date) {
  return (await db.query<Occupancy>(`
    SELECT room_id, booking_id, maintenance_id, start_at, end_at
    FROM public.room_occupancy
    WHERE room_id = $1 AND tstzrange(start_at,end_at,'[)') && tstzrange($2,$3,'[)')
    ORDER BY start_at, id`, [roomId, start, end])).rows;
}

export function overlapError() {
  return conflict('SCHEDULE_CONFLICT', 'Khoảng thời gian không còn phù hợp.');
}

export function postgresFailure(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string };
  if (code === '23P01' && constraint === 'occupancy_no_overlap') return overlapError();
  if (code === '23505' && constraint === 'rooms_normalized_code') {
    return conflict('ROOM_CODE_CONFLICT', 'Mã phòng đã được sử dụng.');
  }
  if (code && (/^08/.test(code) || ['55P03', '57014', '40001', '40P01', '57P01', '57P02', '57P03',
    '53300', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE'].includes(code))) return dependencyUnavailable();
  if (error instanceof Error && /^(timeout exceeded when trying to connect|Connection terminated)/i.test(error.message)) {
    return dependencyUnavailable();
  }
  return error;
}
