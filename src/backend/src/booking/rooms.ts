import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { first, lockRoom, occupied, transaction, type Room } from '../db/booking-store.js';
import type { Decision } from '../db/decision.js';
import { conflict, invalid, notFound } from '../http/api-error.js';
import { equipment, type Actor } from './rules.js';

export type RoomInput = {
  code: string; name: string; floor: string | null; capacity: number; equipmentCodes: string[];
  description: string | null; photoRef: string | null;
};
type DisplayStatus = 'active' | 'suspended' | 'under_maintenance';
type RoomWithDisplay = Room & { equipmentCodes: string[]; displayStatus: DisplayStatus };
type ListedRoom = RoomWithDisplay & { hasAvailability: boolean | null };
type Block = {
  id: string; roomId: string; startAt: Date; endAt: Date; reason: string; state: 'active' | 'removed';
  createdBy: string; createdAt: Date; removedBy: string | null; removedAt: Date | null;
};
type MaintenanceFilters = {
  roomId?: string; state?: Block['state']; from?: Date; to?: Date; page: number; pageSize: number;
};
type MaintenanceListItem = Block & {
  roomCode: string; roomName: string; createdByName: string; removedByName: string | null;
};
type AvailabilitySummary = {
  total: number; available: number; inUse: number; underMaintenance: number; suspended: number;
};
const blockColumns = `id, room_id AS "roomId", start_at AS "startAt", end_at AS "endAt", reason, state,
  created_by AS "createdBy", created_at AS "createdAt", removed_by AS "removedBy", removed_at AS "removedAt"`;
// $1 is the decision clock for the S07 classification, which counts booked rooms as active.
const roomDisplayColumns = `r.*,
  CASE WHEN r.state = 'suspended' THEN 'suspended'
    WHEN EXISTS(SELECT 1 FROM public.room_occupancy o WHERE o.room_id=r.id
      AND o.maintenance_id IS NOT NULL AND o.start_at <= $1 AND $1 < o.end_at) THEN 'under_maintenance'
    ELSE 'active' END AS "displayStatus",
  ARRAY(SELECT e.equipment_code FROM public.room_equipment e WHERE e.room_id=r.id ORDER BY 1) AS "equipmentCodes"`;

function roomDto(room: Room, equipmentCodes: string[]) {
  return {
    id: room.id, code: room.code, name: room.name, floor: room.floor, capacity: room.capacity,
    description: room.description, state: room.state, photoRef: room.photo_ref, equipmentCodes,
    equipmentDescription: equipmentCodes.map(code => equipment[code as keyof typeof equipment]).join(', '),
  };
}

async function saveEquipment(client: PoolClient, id: string, equipmentCodes: string[]) {
  await client.query('DELETE FROM public.room_equipment WHERE room_id=$1', [id]);
  await client.query('INSERT INTO public.room_equipment SELECT $1, unnest($2::text[])', [id, equipmentCodes]);
}

export class Rooms {
  constructor(private readonly pool: Pool, private readonly decision: Decision) {}

  async list(filters: { q?: string; floor?: string; status?: DisplayStatus; groupSize?: number;
    equipmentCodes: string[]; dayStart?: Date; page: number; pageSize: number; admin: boolean }) {
    const asOf = await this.decision.now(this.pool);
    const { rows: [result] } = await this.pool.query<{
      items: ListedRoom[]; total: number; summary: { total: number; active: number; underMaintenance: number; suspended: number };
    }>(`
      WITH classified AS (
        SELECT ${roomDisplayColumns} FROM public.rooms r
      ), filtered AS MATERIALIZED (
        SELECT r.* FROM classified r
        WHERE ($2::text IS NULL OR strpos(lower(r.code),lower($2)) > 0 OR strpos(lower(r.name),lower($2)) > 0)
          AND ($3::text IS NULL OR lower(r.floor)=lower($3))
          AND ($4::text IS NULL OR r."displayStatus"=$4)
          AND ($5::integer IS NULL OR r.capacity >= $5)
          AND r."equipmentCodes" @> $6::text[]
      ), paged AS (
        SELECT r.*, CASE WHEN $7::timestamptz IS NULL THEN NULL ELSE r.state='active' AND EXISTS (
          SELECT 1 FROM generate_series($7 + interval '8 hours', $7 + interval '19 hours 30 minutes', interval '30 minutes') t(slot)
          WHERE t.slot > $1 AND t.slot <= $1 + interval '168 hours' AND NOT EXISTS (
            SELECT 1 FROM public.room_occupancy o WHERE o.room_id=r.id
              AND tstzrange(o.start_at,o.end_at,'[)') && tstzrange(t.slot,t.slot + interval '30 minutes','[)'))
        ) END AS "hasAvailability"
        FROM filtered r ORDER BY lower(r.code),r.id LIMIT $8 OFFSET $9
      )
      SELECT COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY lower(p.code),p.id) FROM paged p), '[]') AS items,
        (SELECT count(*)::int FROM filtered) AS total,
        (SELECT jsonb_build_object('total', count(*),
          'active', count(*) FILTER (WHERE "displayStatus"='active'),
          'underMaintenance', count(*) FILTER (WHERE "displayStatus"='under_maintenance'),
          'suspended', count(*) FILTER (WHERE "displayStatus"='suspended')) FROM classified) AS summary`,
    [asOf, filters.q ?? null, filters.floor ?? null, filters.status ?? null, filters.groupSize ?? null,
      filters.equipmentCodes, filters.dayStart ?? null, filters.pageSize, (filters.page - 1) * filters.pageSize]);
    return {
      items: result.items.map(row => ({ ...roomDto(row, row.equipmentCodes), displayStatus: row.displayStatus,
        ...(row.hasAvailability === null ? {} : { hasAvailability: row.hasAvailability }) })),
      total: result.total, page: filters.page, pageSize: filters.pageSize, asOf,
      ...(filters.admin ? { summary: result.summary } : {}),
    };
  }

  async detail(id: string) {
    const asOf = await this.decision.now(this.pool);
    const room = await first<RoomWithDisplay>(this.pool, `
      SELECT ${roomDisplayColumns} FROM public.rooms r WHERE r.id=$2`, [asOf, id]);
    if (!room) throw notFound();
    return { ...roomDto(room, room.equipmentCodes), displayStatus: room.displayStatus };
  }

  async availabilitySummary(asOf?: Date) {
    const at = asOf ?? await this.decision.now(this.pool);
    // The exclusion constraint allows at most one occupancy per room at the selected instant.
    const { rows: [summary] } = await this.pool.query<AvailabilitySummary>(`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE r.state='active' AND o.id IS NULL)::int AS available,
        count(*) FILTER (WHERE r.state='active' AND o.booking_id IS NOT NULL)::int AS "inUse",
        count(*) FILTER (WHERE r.state='active' AND o.maintenance_id IS NOT NULL)::int AS "underMaintenance",
        count(*) FILTER (WHERE r.state='suspended')::int AS suspended
      FROM public.rooms r
      LEFT JOIN public.room_occupancy o ON o.room_id=r.id
        AND tstzrange(o.start_at,o.end_at,'[)') @> $1::timestamptz`, [at]);
    return { asOf: at, summary };
  }

  async schedule(id: string, date: string, period: { start: Date; end: Date }) {
    const result = await first<{ state: Room['state']; intervals: unknown[] }>(this.pool, `
      SELECT r.state, COALESCE((
        SELECT jsonb_agg(jsonb_build_object('roomId',o.room_id,'startAt',o.start_at,'endAt',o.end_at,
          'type',CASE WHEN o.booking_id IS NULL THEN 'maintenance_block' ELSE 'approved_booking' END)
          ORDER BY o.start_at,o.id) FROM public.room_occupancy o WHERE o.room_id=r.id
          AND tstzrange(o.start_at,o.end_at,'[)') && tstzrange($2,$3,'[)')), '[]') AS intervals
      FROM public.rooms r WHERE r.id=$1`, [id, period.start, period.end]);
    if (!result) throw notFound();
    return { roomId: id, date, ...result };
  }

  async create(input: RoomInput) {
    return transaction(this.pool, async client => {
      const now = await this.decision.now(client);
      const room = await first<Room>(client, `INSERT INTO public.rooms
        (id,code,name,floor,capacity,description,photo_ref,state,created_at,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'active',$8,$8) RETURNING *`,
      [randomUUID(), input.code, input.name, input.floor, input.capacity, input.description, input.photoRef, now]);
      await saveEquipment(client, room.id, input.equipmentCodes);
      await this.decision.beforeCommit(client, 'room_create');
      return roomDto(room, input.equipmentCodes);
    });
  }

  async update(id: string, patch: Partial<RoomInput>) {
    return transaction(this.pool, async client => {
      const room = await lockRoom(client, id);
      const now = await this.decision.now(client);
      if (patch.capacity !== undefined && patch.capacity < room.capacity) {
        const tooLarge = await first(client, `SELECT id FROM public.booking_requests
          WHERE room_id=$1 AND status='Approved' AND start_at>$2 AND group_size>$3 LIMIT 1`, [id, now, patch.capacity]);
        if (tooLarge) throw conflict('CAPACITY_CONFLICT', 'Sức chứa mới thấp hơn số người của lịch đặt sắp tới.');
      }
      const updated = await first<Room>(client, `UPDATE public.rooms SET
        code=$2,name=$3,floor=$4,capacity=$5,description=$6,photo_ref=$7,updated_at=$8
        WHERE id=$1 RETURNING *`,
      [id, patch.code ?? room.code, patch.name ?? room.name, patch.floor === undefined ? room.floor : patch.floor,
        patch.capacity ?? room.capacity, patch.description === undefined ? room.description : patch.description,
        patch.photoRef === undefined ? room.photo_ref : patch.photoRef, now]);
      if (patch.equipmentCodes) await saveEquipment(client, id, patch.equipmentCodes);
      const { rows } = await client.query<{ equipment_code: string }>(
        'SELECT equipment_code FROM public.room_equipment WHERE room_id=$1 ORDER BY equipment_code', [id]);
      await this.decision.beforeCommit(client, 'room_update');
      return roomDto(updated, rows.map(row => row.equipment_code));
    });
  }

  async usage(start: Date, end: Date) {
    const asOf = await this.decision.now(this.pool);
    // Only elapsed suspension time belongs in history. Show current intake state separately.
    const { rows } = await this.pool.query(`
      SELECT room_id AS "roomId", start_at AS "startAt", end_at AS "endAt",
        CASE WHEN booking_id IS NULL THEN 'maintenance_block' ELSE 'approved_booking' END AS type
      FROM public.room_occupancy WHERE start_at < $2 AND end_at > $1
      UNION ALL
      SELECT room_id, start_at, LEAST(end_at, $3::timestamptz), 'suspended'
      FROM public.room_suspensions
      WHERE start_at < $2 AND LEAST(end_at, $3::timestamptz) > GREATEST($1, start_at)
      ORDER BY 2, 1, 4`, [start, end, asOf]);
    return { asOf, intervals: rows };
  }

  async setState(id: string, state: Room['state']) {
    return transaction(this.pool, async client => {
      const room = await lockRoom(client, id);
      if (room.state === state) throw conflict('STALE_STATE', 'Trạng thái phòng đã thay đổi.');
      const now = await this.decision.now(client);
      // The same lock serializes submission, approval and state changes (FR-22/23).
      const retained = await first<{ pending: number; approved: number }>(client, `
        SELECT count(*) FILTER (WHERE status='Pending')::int AS pending,
               count(*) FILTER (WHERE status='Approved')::int AS approved
        FROM public.booking_requests WHERE room_id=$1 AND end_at > $2`, [id, now]);
      await client.query('UPDATE public.rooms SET state=$2,updated_at=$3 WHERE id=$1', [id, state, now]);
      if (state === 'suspended') {
        await client.query('INSERT INTO public.room_suspensions (room_id,start_at) VALUES ($1,$2)', [id, now]);
      } else {
        await client.query(`UPDATE public.room_suspensions SET end_at=$2
          WHERE room_id=$1 AND end_at IS NULL`, [id, now]);
      }
      await this.decision.beforeCommit(client, state === 'suspended' ? 'suspend' : 'resume');
      return { id, state, retained };
    });
  }

  async maintenance(id: string, page: number, pageSize: number) {
    const result = await first<{ items: Block[]; total: number }>(this.pool, `
      WITH blocks AS MATERIALIZED (SELECT ${blockColumns} FROM public.maintenance_blocks WHERE room_id=$1),
      paged AS (SELECT * FROM blocks ORDER BY "startAt",id LIMIT $2 OFFSET $3)
      SELECT (SELECT count(*)::int FROM blocks) AS total,
        COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p."startAt",p.id) FROM paged p),'[]') AS items
      FROM public.rooms WHERE id=$1`, [id, pageSize, (page - 1) * pageSize]);
    if (!result) throw notFound();
    return { ...result, page, pageSize };
  }

  async maintenanceList({ roomId, state, from, to, page, pageSize }: MaintenanceFilters) {
    const { rows: [result] } = await this.pool.query<{ items: MaintenanceListItem[]; total: number }>(`
      WITH filtered AS MATERIALIZED (
        SELECT ${blockColumns} FROM public.maintenance_blocks
        WHERE ($1::uuid IS NULL OR room_id=$1) AND ($2::text IS NULL OR state=$2)
          AND ($3::timestamptz IS NULL OR end_at > $3)
          AND ($4::timestamptz IS NULL OR start_at < $4)
      ), paged AS (
        SELECT * FROM filtered ORDER BY "startAt",id LIMIT $5 OFFSET $6
      ), enriched AS (
        SELECT p.*, r.code AS "roomCode", r.name AS "roomName",
          creator.full_name AS "createdByName", remover.full_name AS "removedByName"
        FROM paged p JOIN public.rooms r ON r.id=p."roomId"
        JOIN public.users creator ON creator.id=p."createdBy"
        LEFT JOIN public.users remover ON remover.id=p."removedBy"
      )
      SELECT (SELECT count(*)::int FROM filtered) AS total,
        COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e."startAt",e.id) FROM enriched e),'[]') AS items`,
    [roomId ?? null, state ?? null, from ?? null, to ?? null, pageSize, (page - 1) * pageSize]);
    return { ...result, page, pageSize };
  }

  async addBlock(actor: Actor, roomId: string, start: Date, end: Date, reason: string) {
    if (start >= end) throw invalid('endAt', 'Giờ kết thúc phải sau giờ bắt đầu.');
    return transaction(this.pool, async client => {
      await lockRoom(client, roomId);
      const hits = await occupied(client, roomId, start, end);
      if (hits.length) {
        const bookings = hits.filter(hit => hit.booking_id);
        const conflicts = bookings.length
          ? bookings.map(hit => ({ kind: 'approved_booking', bookingRequestId: hit.booking_id, startAt: hit.start_at, endAt: hit.end_at }))
          : [{ kind: 'maintenance_block', maintenanceBlockId: hits[0].maintenance_id, startAt: hits[0].start_at, endAt: hits[0].end_at }];
        throw conflict('SCHEDULE_CONFLICT', 'Khoảng bảo trì trùng lịch hiện tại.', conflicts);
      }
      const block = await first<Block>(client, `INSERT INTO public.maintenance_blocks
        (id,room_id,start_at,end_at,reason,state,created_by,created_at)
        VALUES ($1,$2,$3,$4,$5,'active',$6,$7) RETURNING ${blockColumns}`,
      [randomUUID(), roomId, start, end, reason, actor.userId, await this.decision.now(client)]);
      await client.query(`INSERT INTO public.room_occupancy (room_id,maintenance_id,start_at,end_at)
        VALUES ($1,$2,$3,$4)`, [roomId, block.id, start, end]);
      await this.decision.beforeCommit(client, 'maintenance');
      return block;
    });
  }

  async removeBlock(actor: Actor, id: string) {
    return transaction(this.pool, async client => {
      const location = await first<{ room_id: string }>(client, 'SELECT room_id FROM public.maintenance_blocks WHERE id=$1', [id]);
      if (!location) throw notFound();
      await lockRoom(client, location.room_id);
      const block = await first<Block>(client, `SELECT ${blockColumns} FROM public.maintenance_blocks WHERE id=$1`, [id]);
      const now = await this.decision.now(client);
      if (!block) throw notFound();
      if (block.state !== 'active' || block.startAt <= now) {
        throw conflict('STALE_STATE', 'Chỉ có thể gỡ lịch bảo trì chưa bắt đầu.');
      }
      const deleted = await client.query('DELETE FROM public.room_occupancy WHERE maintenance_id=$1', [id]);
      if (deleted.rowCount !== 1) throw new Error('Missing maintenance occupancy');
      const removed = await first<Block>(client, `UPDATE public.maintenance_blocks
        SET state='removed', removed_by=$2, removed_at=$3 WHERE id=$1 RETURNING ${blockColumns}`, [id, actor.userId, now]);
      await this.decision.beforeCommit(client, 'maintenance_remove');
      return removed;
    });
  }
}
