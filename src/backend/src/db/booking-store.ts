import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { ApiError, conflict, dependencyUnavailable, notFound } from '../http/api-error.js';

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

type Occupancy = {
  booking_id: string | null; maintenance_id: string | null; start_at: Date; end_at: Date;
  group_size: number | null; purpose: string | null; status: string | null; reason: string | null;
};

export async function occupied(db: DB, roomId: string, start: Date, end: Date) {
  return (await db.query<Occupancy>(`
    SELECT o.booking_id, o.maintenance_id, o.start_at, o.end_at,
      b.group_size, b.purpose, b.status, m.reason
    FROM public.room_occupancy o
    LEFT JOIN public.booking_requests b ON b.id = o.booking_id
    LEFT JOIN public.maintenance_blocks m ON m.id = o.maintenance_id
    WHERE o.room_id = $1 AND tstzrange(o.start_at,o.end_at,'[)') && tstzrange($2,$3,'[)')
    ORDER BY o.start_at, o.id`, [roomId, start, end])).rows;
}

export function overlapError(hits: Occupancy[] = [], approval = false) {
  const conflicts = hits.map(hit => {
    const interval = {
      kind: hit.booking_id ? 'approved_booking' : 'maintenance_block',
      startAt: hit.start_at, endAt: hit.end_at,
    };
    // Student submissions expose only the same occupancy information as the room schedule.
    if (!approval) return interval;
    return hit.booking_id
      ? { ...interval, bookingRequestId: hit.booking_id, groupSize: hit.group_size, purpose: hit.purpose, status: hit.status }
      : { ...interval, maintenanceBlockId: hit.maintenance_id, reason: hit.reason };
  });
  return conflict('SCHEDULE_CONFLICT', 'Khoảng thời gian không còn phù hợp.', conflicts);
}

export async function assertSuspensionStorage(db: DB) {
  const ready = await first<{ permitted: boolean }>(db, `
    SELECT has_table_privilege('public.room_suspensions', 'SELECT')
       AND has_table_privilege('public.room_suspensions', 'INSERT')
       AND has_column_privilege('public.room_suspensions', 'end_at', 'UPDATE') AS permitted`, []);
  if (!ready?.permitted) throw new Error('Missing runtime grants for migration 003.');
}

export function postgresFailure(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string };
  if (code === '42501' || code === '42P01') {
    return new ApiError(503, 'DATABASE_SETUP_REQUIRED', 'Cơ sở dữ liệu chưa sẵn sàng. Báo quản trị viên kiểm tra migration và quyền truy cập.');
  }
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
