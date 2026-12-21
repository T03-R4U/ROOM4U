import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { first, lockRoom, occupied, overlapError, transaction, type DB, type Room } from '../db/booking-store.js';
import type { Decision } from '../db/decision.js';
import { conflict, forbidden, invalid, notFound } from '../http/api-error.js';
import { bookingViolation, transitionAllowed, type Actor, type Status } from './rules.js';

export type Submission = {
  roomId: string; startAt: Date; endAt: Date; groupSize: number; purpose: string;
  note: string | null; submissionKey: string;
};
type Booking = {
  id: string; owner_id: string; room_id: string; start_at: Date; end_at: Date; group_size: number;
  status: Status; purpose: string; note: string | null; created_at: Date; updated_at: Date;
};
type VisibleBooking = Booking & {
  roomCode: string; roomName: string; requester: { id: string; email: string; fullName: string;
    studentCode: string | null; phone: string | null };
};

function bookingDto(row: Booking) {
  return {
    id: row.id, roomId: row.room_id, status: row.status, startAt: row.start_at, endAt: row.end_at,
    groupSize: row.group_size, purpose: row.purpose, note: row.note, createdAt: row.created_at,
    updatedAt: row.updated_at, requiresApproval: row.status === 'Pending',
  };
}

function visibleDto(row: VisibleBooking) {
  return { ...bookingDto(row), roomCode: row.roomCode, roomName: row.roomName, requester: row.requester };
}

const visibleSelect = `
  SELECT b.*, r.code AS "roomCode", r.name AS "roomName",
    jsonb_build_object('id', u.id, 'email', u.email, 'fullName', u.full_name,
                       'studentCode', u.student_code, 'phone', u.phone) AS requester
  FROM public.booking_requests b
  JOIN public.rooms r ON r.id = b.room_id
  JOIN public.users u ON u.id = b.owner_id`;

function checkAccess(actor: Actor, row: Booking) {
  if (actor.role === 'Student' && actor.userId !== row.owner_id) throw forbidden('NOT_OWNER');
}

function replay(row: Booking, input: Submission) {
  if (row.room_id !== input.roomId || +row.start_at !== +input.startAt || +row.end_at !== +input.endAt ||
      row.group_size !== input.groupSize || row.purpose !== input.purpose || row.note !== input.note) {
    throw conflict('SUBMISSION_KEY_CONFLICT', 'Mã gửi đã được dùng cho một yêu cầu khác.');
  }
  return { created: false, request: bookingDto(row) };
}

function event(db: PoolClient, id: string, actor: Actor, now: Date, from: Status | null, to: Status, reason: string | null) {
  return db.query(`INSERT INTO public.booking_events (request_id,actor_id,occurred_at,previous_status,new_status,reason)
    VALUES ($1,$2,$3,$4,$5,$6)`, [id, actor.userId, now, from, to, reason]);
}

async function eligibility(db: DB, room: Room, start: Date, end: Date, groupSize: number, now: Date, approval: boolean) {
  if (room.state !== 'active') throw conflict('ROOM_SUSPENDED', 'Phòng đang tạm dừng.');
  const field = bookingViolation(+start, +end, groupSize, room.capacity, +now);
  if (field) {
    const message = field === 'groupSize' ? 'Số người vượt sức chứa hiện tại.' : 'Thời gian đặt phòng không hợp lệ.';
    if (approval) throw conflict('BOOKING_INELIGIBLE', message);
    throw invalid(field, message);
  }
  const hits = await occupied(db, room.id, start, end);
  if (hits.length) throw overlapError(hits, approval);
}

export class Bookings {
  constructor(private readonly pool: Pool, private readonly decision: Decision) {}

  async submit(actor: Actor, input: Submission) {
    const find = (db: DB) => first<Booking>(db,
      'SELECT * FROM public.booking_requests WHERE owner_id=$1 AND submission_key=$2',
      [actor.userId, input.submissionKey]);
    const existing = await find(this.pool);
    if (existing) return replay(existing, input);

    try {
      return await transaction(this.pool, async client => {
        const room = await lockRoom(client, input.roomId);
        const previous = await find(client);
        if (previous) return replay(previous, input);

        const now = await this.decision.now(client);
        await eligibility(client, room, input.startAt, input.endAt, input.groupSize, now, false);
        const row = await first<Booking>(client, `INSERT INTO public.booking_requests
          (id, owner_id, room_id, start_at, end_at, group_size, status, purpose, note, submission_key, created_at, updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,'Pending',$7,$8,$9,$10,$10) RETURNING *`,
        [randomUUID(), actor.userId, room.id, input.startAt, input.endAt, input.groupSize,
          input.purpose, input.note, input.submissionKey, now]);
        await event(client, row.id, actor, now, null, 'Pending', null);
        await this.decision.beforeCommit(client, 'submit');
        return { created: true, request: bookingDto(row) };
      });
    } catch (error) {
      // Different rooms have different locks. The owner/key unique constraint resolves that race.
      if ((error as { constraint?: string }).constraint === 'booking_owner_submission') {
        const winner = await find(this.pool);
        if (winner) return replay(winner, input);
      }
      throw error;
    }
  }

  async change(actor: Actor, id: string, to: 'Approved' | 'Rejected' | 'Cancelled', reason: string | null) {
    return transaction(this.pool, async client => {
      const before = await first<Booking>(client, 'SELECT * FROM public.booking_requests WHERE id=$1', [id]);
      if (!before) throw notFound();
      checkAccess(actor, before);
      const room = await lockRoom(client, before.room_id);
      const row = await first<Booking>(client, 'SELECT * FROM public.booking_requests WHERE id=$1', [id]);
      if (!row) throw notFound();
      const now = await this.decision.now(client);
      if (!transitionAllowed(row.status, to, actor.role, row.start_at, now)) {
        throw conflict('STALE_STATE', 'Yêu cầu không thể đổi trạng thái lúc này.');
      }
      if (to === 'Approved') {
        await eligibility(client, room, row.start_at, row.end_at, row.group_size, now, true);
        await client.query(`INSERT INTO public.room_occupancy (room_id, booking_id, start_at, end_at)
          VALUES ($1,$2,$3,$4)`, [room.id, id, row.start_at, row.end_at]);
      } else if (row.status === 'Approved') {
        const deleted = await client.query('DELETE FROM public.room_occupancy WHERE booking_id=$1', [id]);
        if (deleted.rowCount !== 1) throw new Error('Missing booking occupancy');
      }
      const updated = await first<Booking>(client,
        'UPDATE public.booking_requests SET status=$2, updated_at=$3 WHERE id=$1 RETURNING *', [id, to, now]);
      await event(client, id, actor, now, row.status, to, reason);
      await this.decision.beforeCommit(client, to === 'Approved' ? 'approve' : to === 'Rejected' ? 'reject' : 'cancel');
      return bookingDto(updated);
    });
  }

  async list(actor: Actor, status: Status | null, page: number, pageSize: number) {
    const student = actor.role === 'Student';
    const owner = student ? actor.userId : null;
    const filter = 'WHERE ($1::uuid IS NULL OR b.owner_id=$1) AND ($2::text IS NULL OR b.status=$2)';
    const order = student ? 'b.created_at DESC, b.id DESC' : 'b.created_at, b.id';
    const { rows: [result] } = await this.pool.query<{ items: VisibleBooking[]; total: number }>(`
      WITH filtered AS MATERIALIZED (${visibleSelect} ${filter}),
      paged AS (SELECT * FROM filtered b ORDER BY ${order} LIMIT $3 OFFSET $4)
      SELECT (SELECT count(*)::int FROM filtered) AS total,
        COALESCE((SELECT jsonb_agg(to_jsonb(b) ORDER BY ${order}) FROM paged b), '[]') AS items`,
    [owner, status, pageSize, (page - 1) * pageSize]);
    return { items: result.items.map(visibleDto), total: result.total, page, pageSize };
  }

  async detail(actor: Actor, id: string) {
    // Read the booking and its history from one snapshot.
    const row = await first<VisibleBooking & { history: unknown[] }>(this.pool, `
      WITH visible AS (${visibleSelect} WHERE b.id=$1 AND ($2::uuid IS NULL OR b.owner_id=$2))
      SELECT v.*, COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', e.id::text, 'actorId', e.actor_id,
          'occurredAt', e.occurred_at, 'previousStatus', e.previous_status,
          'newStatus', e.new_status, 'reason', e.reason) ORDER BY e.occurred_at,e.id)
        FROM public.booking_events e WHERE e.request_id=v.id), '[]') AS history
      FROM visible v`, [id, actor.role === 'Student' ? actor.userId : null]);
    if (!row) {
      if (actor.role === 'Student' && await first(this.pool, 'SELECT id FROM public.booking_requests WHERE id=$1', [id])) {
        throw forbidden('NOT_OWNER');
      }
      throw notFound();
    }
    return { ...visibleDto(row), history: row.history };
  }
}
