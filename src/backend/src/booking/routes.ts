import { Router, type Request, type Response } from 'express';
import type { Pool } from 'pg';
import type { Decision } from '../db/decision.js';
import { forbidden, invalid } from '../http/api-error.js';
import { choice, instant, integer, object, optionalText, queryInt, text, uuid } from '../http/input.js';
import { Bookings } from './bookings.js';
import { Rooms, type RoomInput } from './rooms.js';
import { durations, equipment, localDay, minute, purposes, statuses, type Actor } from './rules.js';

const equipmentOptions = Object.keys(equipment);
const displayOptions = ['active', 'suspended', 'under_maintenance'] as const;

function actor(res: Response): Actor {
  return res.locals.auth;
}

function student(res: Response) {
  const current = actor(res);
  if (current.role !== 'Student') throw forbidden();
  return current;
}

function paging(req: Request) {
  return {
    page: queryInt(req.query.page, 'page', 1, 1_000_000),
    pageSize: queryInt(req.query.pageSize, 'pageSize', 20, 100),
  };
}

function equipmentCodes(input: unknown[]) {
  return [...new Set(input.map(code => choice(code, 'equipmentCodes', equipmentOptions)))].sort();
}

function onDate(input: unknown) {
  const period = typeof input === 'string' ? localDay(input) : null;
  if (!period) throw invalid('date');
  return period;
}

function command(res: Response, result: object, status = 200) {
  res.status(status).json({ ...result, requestId: res.locals.requestId });
}

function roomFields(body: Record<string, unknown>, partial: false, photos: ReadonlySet<string>): RoomInput;
function roomFields(body: Record<string, unknown>, partial: true, photos: ReadonlySet<string>): Partial<RoomInput>;
function roomFields(body: Record<string, unknown>, partial: boolean, photos: ReadonlySet<string>) {
  const fields: Partial<RoomInput> = {};
  if (!partial || 'code' in body) fields.code = text(body.code, 'code', 100);
  if (!partial || 'name' in body) fields.name = text(body.name, 'name', 80);
  if (!partial || 'capacity' in body) fields.capacity = integer(body.capacity, 'capacity', 1, 50);
  if (!partial || 'floor' in body) fields.floor = optionalText(body.floor, 'floor', 250);
  if (!partial || 'description' in body) fields.description = optionalText(body.description, 'description', 250);
  if (!partial || 'photoRef' in body) {
    const photoRef = optionalText(body.photoRef, 'photoRef', 500);
    if (photoRef && !photos.has(photoRef)) throw invalid('photoRef', 'Chọn ảnh có sẵn trong danh mục.');
    fields.photoRef = photoRef;
  }
  if ('equipmentCodes' in body) {
    if (!Array.isArray(body.equipmentCodes)) throw invalid('equipmentCodes');
    fields.equipmentCodes = equipmentCodes(body.equipmentCodes);
  } else if (!partial) {
    fields.equipmentCodes = [];
  }
  if (!Object.keys(fields).length) throw invalid('body');
  return fields;
}

export function bookingRoutes(pool: Pool, decision: Decision, photos: ReadonlySet<string>) {
  const api = Router();
  const bookings = new Bookings(pool, decision);
  const rooms = new Rooms(pool, decision);

  api.get('/rooms', async (req, res) => {
    const date = req.query.date === undefined ? undefined : onDate(req.query.date);
    const equipmentFilter = req.query.equipmentCodes;
    res.json(await rooms.list({
      ...paging(req), admin: false, dayStart: date?.start,
      groupSize: req.query.groupSize === undefined ? undefined : queryInt(req.query.groupSize, 'groupSize', 1, 50),
      equipmentCodes: equipmentCodes(equipmentFilter === undefined ? [] : Array.isArray(equipmentFilter) ? equipmentFilter : [equipmentFilter]),
    }));
  });
  api.get('/rooms/:id/schedule', async (req, res) => {
    const period = onDate(req.query.date);
    res.json(await rooms.schedule(uuid(req.params.id, 'id'), req.query.date as string, period));
  });
  api.get('/rooms/:id', async (req, res) => {
    res.json(await rooms.detail(uuid(req.params.id, 'id')));
  });
  api.post('/requests', async (req, res) => {
    const user = student(res);
    const body = object(req.body);
    const duration = integer(body.durationMinutes, 'durationMinutes', 30, 120);
    if (!durations.has(duration)) throw invalid('durationMinutes');
    const startAt = instant(body.startAt, 'startAt');
    const result = await bookings.submit(user, {
      roomId: uuid(body.roomId, 'roomId'), startAt, endAt: new Date(+startAt + duration * minute),
      groupSize: integer(body.groupSize, 'groupSize', 1, 50), purpose: choice(body.purpose, 'purpose', purposes),
      note: optionalText(body.note, 'note', 250), submissionKey: uuid(body.submissionKey, 'submissionKey'),
    });
    command(res, result.request, result.created ? 201 : 200);
  });
  api.get('/requests/mine', async (req, res) => {
    const user = student(res);
    const { page, pageSize } = paging(req);
    const status = req.query.status === undefined ? null : choice(req.query.status, 'status', statuses);
    res.json(await bookings.list(user, status, page, pageSize));
  });
  api.get('/requests/:id', async (req, res) => {
    res.json(await bookings.detail(actor(res), uuid(req.params.id, 'id')));
  });
  api.post('/requests/:id/cancel', async (req, res) => {
    const user = actor(res);
    const reason = user.role === 'Administrator' ? text(object(req.body).reason, 'reason', 250) : null;
    command(res, await bookings.change(user, uuid(req.params.id, 'id'), 'Cancelled', reason));
  });

  const admin = Router();
  admin.use((_req, res, next) => {
    if (actor(res).role !== 'Administrator') throw forbidden();
    next();
  });
  admin.get('/requests', async (req, res) => {
    const { page, pageSize } = paging(req);
    const status = req.query.status === undefined ? 'Pending'
      : req.query.status === 'all' ? null : choice(req.query.status, 'status', statuses);
    res.json(await bookings.list(actor(res), status, page, pageSize));
  });
  admin.post('/requests/:id/approve', async (req, res) => {
    command(res, await bookings.change(actor(res), uuid(req.params.id, 'id'), 'Approved', null));
  });
  admin.post('/requests/:id/reject', async (req, res) => {
    const reason = text(object(req.body).reason, 'reason', 250);
    command(res, await bookings.change(actor(res), uuid(req.params.id, 'id'), 'Rejected', reason));
  });
  admin.get('/rooms', async (req, res) => {
    res.json(await rooms.list({
      ...paging(req), admin: true, equipmentCodes: [],
      status: req.query.status === undefined ? undefined : choice(req.query.status, 'status', displayOptions),
      q: optionalText(req.query.q, 'q', 250) ?? undefined,
      floor: optionalText(req.query.floor, 'floor', 250) ?? undefined,
    }));
  });
  admin.get('/availability/usage', async (req, res) => {
    const { start } = onDate(req.query.from);
    const { end } = onDate(req.query.to);
    if (end <= start || +end - +start > 42 * 86400000) throw invalid('to');
    res.json(await rooms.usage(start, end));
  });
  admin.get('/availability/summary', async (req, res) => {
    const { date, time } = req.query;
    if (date === undefined && time === undefined) {
      res.json(await rooms.availabilitySummary());
      return;
    }
    const period = onDate(date);
    const localTime = time === undefined ? '08:00' : time;
    if (typeof localTime !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(localTime)) throw invalid('time');
    const [hours, minutes] = localTime.split(':').map(Number);
    res.json(await rooms.availabilitySummary(new Date(+period.start + (hours * 60 + minutes) * minute)));
  });
  admin.post('/rooms', async (req, res) => {
    command(res, await rooms.create(roomFields(object(req.body), false, photos)), 201);
  });
  admin.patch('/rooms/:id', async (req, res) => {
    command(res, await rooms.update(uuid(req.params.id, 'id'), roomFields(object(req.body), true, photos)));
  });
  admin.post('/rooms/:id/suspend', async (req, res) => {
    command(res, await rooms.setState(uuid(req.params.id, 'id'), 'suspended'));
  });
  admin.post('/rooms/:id/resume', async (req, res) => {
    command(res, await rooms.setState(uuid(req.params.id, 'id'), 'active'));
  });
  admin.get('/rooms/:id/maintenance', async (req, res) => {
    const { page, pageSize } = paging(req);
    res.json(await rooms.maintenance(uuid(req.params.id, 'id'), page, pageSize));
  });
  admin.get('/maintenance', async (req, res) => {
    const { roomId, state, from, to } = req.query;
    const start = from === undefined ? undefined : instant(from, 'from');
    const end = to === undefined ? undefined : instant(to, 'to');
    if (start && end && start >= end) throw invalid('to', 'Giờ kết thúc phải sau giờ bắt đầu.');
    res.json(await rooms.maintenanceList({
      ...paging(req), from: start, to: end,
      roomId: roomId === undefined ? undefined : uuid(roomId, 'roomId'),
      state: state === undefined ? undefined : choice(state, 'state', ['active', 'removed'] as const),
    }));
  });
  admin.post('/rooms/:id/maintenance', async (req, res) => {
    const body = object(req.body);
    command(res, await rooms.addBlock(actor(res), uuid(req.params.id, 'id'),
      instant(body.startAt, 'startAt'), instant(body.endAt, 'endAt'), text(body.reason, 'reason', 250)), 201);
  });
  admin.post('/maintenance/:id/remove', async (req, res) => {
    command(res, await rooms.removeBlock(actor(res), uuid(req.params.id, 'id')));
  });
  api.use('/admin', admin);
  return api;
}
