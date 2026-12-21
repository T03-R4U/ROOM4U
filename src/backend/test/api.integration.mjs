import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../dist/app.js';
import { createFindProfile } from '../dist/auth/users.js';
import { createPool } from '../dist/db/pool.js';
import { assertSuspensionStorage } from '../dist/db/booking-store.js';
import { Decision } from '../dist/db/decision.js';

test('PA5 booking and room API against disposable PostgreSQL', async t => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? 'http://missing');
  assert.match(url.pathname, /^\/room4u_test(?:_[a-z0-9]+)*$/, 'Use a fresh room4u_test database');
  const owner = createPool(url.toString());
  t.after(() => owner.end());
  const pool = createPool(process.env.TEST_RUNTIME_DATABASE_URL ?? url.toString());
  t.after(() => pool.end());
  assert.equal((await owner.query('SELECT count(*)::int n FROM public.rooms')).rows[0].n, 0);

  const actors = {};
  for (const [name, role] of [['sa', 'Student'], ['sb', 'Student'], ['aa', 'Administrator'], ['ab', 'Administrator']]) {
    actors[name] = randomUUID();
    await owner.query(`INSERT INTO public.users (id,firebase_uid,email,full_name,role,created_at)
      VALUES ($1,$2,$3,$4,$5,now())`, [actors[name], name, name + '@example.test', name, role]);
  }
  await owner.query(`
    CREATE SCHEMA test_support;
    CREATE TABLE test_support.clock (singleton boolean PRIMARY KEY CHECK (singleton), fixed_at timestamptz);
    CREATE TABLE test_support.fault_hook (operation text PRIMARY KEY);
    INSERT INTO test_support.clock VALUES (true,NULL)`);
  const { rows: [{ username }] } = await pool.query('SELECT current_user AS username');
  const { rows: [{ identifier }] } = await owner.query('SELECT quote_ident($1) AS identifier', [username]);
  await owner.query(`GRANT USAGE ON SCHEMA test_support TO ${identifier};
    GRANT SELECT ON ALL TABLES IN SCHEMA test_support TO ${identifier}`);
  const baseline = new Date('2030-07-01T08:00:00+07:00');
  const setClock = instant => owner.query('UPDATE test_support.clock SET fixed_at=$1', [instant]);
  await setClock(baseline);
  const server = createApp({ verifyUid: async token => token, findProfile: createFindProfile(pool) }, pool, {
    decision: new Decision(true), webOrigin: 'http://127.0.0.1:5000', photoRefs: new Set(['fixture-r02.jpg']),
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  async function request(actor, route, method = 'GET', body) {
    const headers = actor ? { Authorization: 'Bearer ' + actor } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  }
  async function expect(status, ...args) {
    const result = await request(...args);
    assert.equal(result.status, status, JSON.stringify(result.data));
    return result.data;
  }
  const at = hour => '2030-07-02T' + hour + ':00+07:00';
  const booking = (roomId, startAt = at('14:00')) =>
    ({ roomId, startAt, durationMinutes: 60, groupSize: 4, purpose: 'GROUP_STUDY', note: 'Ghi chú', submissionKey: randomUUID() });
  const approve = (id, actor = 'aa') => request(actor, '/admin/requests/' + id + '/approve', 'POST');
  const submit = (input, actor = 'sa') => expect(201, actor, '/requests', 'POST', input);
  const room = async (code, extras = {}) => expect(201, 'aa', '/admin/rooms', 'POST', {
    code, name: 'Room ' + code, capacity: 6, floor: '2', equipmentCodes: ['WHITEBOARD'], ...extras,
  });
  const schedule = id => expect(200, 'sa', '/rooms/' + id + '/schedule?date=2030-07-02');
  const block = (id, start, end) => request('aa', '/admin/rooms/' + id + '/maintenance', 'POST',
    { startAt: at(start), endAt: at(end), reason: 'AC maintenance' });

  await t.test('search, ownership, queue, idempotent submission, shared schedule and cancellation', async () => {
    const r = await room('R02', { equipmentCodes: ['WIFI', 'WHITEBOARD'], photoRef: 'fixture-r02.jpg' });
    await expect(409, 'aa', '/admin/rooms', 'POST', { code: ' r02 ', name: 'Duplicate', capacity: 6 });
    await expect(422, 'aa', '/admin/rooms', 'POST', { code: 'BAD', name: 'Bad', capacity: 6, photoRef: 'unknown.jpg' });
    await expect(401, null, '/rooms');
    await expect(403, 'sa', '/admin/rooms');
    await expect(403, 'aa', '/requests/mine');
    const listing = await expect(200, 'sa', '/rooms?date=2030-07-02&groupSize=6&equipmentCodes=WIFI&equipmentCodes=WHITEBOARD&pageSize=1');
    assert.equal(listing.total, 1);
    assert.equal(listing.items[0].hasAvailability, true);
    assert.equal((await expect(200, 'sa', '/rooms?equipmentCodes=WIFI&page=5')).total, 1);
    const input = booking(r.id);
    const p = await submit(input);
    assert.equal(p.status, 'Pending');
    assert.equal(p.requiresApproval, true);
    assert.equal((await expect(200, 'sa', '/requests', 'POST', input)).id, p.id);
    await expect(409, 'sa', '/requests', 'POST', { ...input, note: 'Changed' });
    assert.deepEqual((await schedule(r.id)).intervals, []);
    assert.equal((await expect(200, 'sa', '/requests/mine')).total, 1);
    assert.equal((await expect(200, 'sb', '/requests/mine')).total, 0);
    assert.equal((await expect(403, 'sb', '/requests/' + p.id)).error.code, 'NOT_OWNER');
    await expect(403, 'sb', '/requests/' + p.id + '/cancel', 'POST');
    const detail = await expect(200, 'aa', '/requests/' + p.id);
    assert.equal(detail.requester.id, actors.sa);
    assert.equal(detail.note, input.note);
    assert.equal(detail.history.length, 1);
    assert.equal((await expect(200, 'aa', '/admin/requests')).items[0].id, p.id);
    assert.equal((await approve(p.id)).status, 200);
    await expect(409, 'aa', '/admin/rooms/' + r.id, 'PATCH', { capacity: 3 });
    assert.deepEqual(Object.keys((await schedule(r.id)).intervals[0]).sort(), ['endAt', 'roomId', 'startAt', 'type']);
    await expect(409, 'sb', '/requests', 'POST', booking(r.id, at('14:30')));
    const touches = await submit(booking(r.id, at('15:00')), 'sb');
    assert.equal((await approve(touches.id)).status, 200);
    await expect(422, 'aa', '/requests/' + touches.id + '/cancel', 'POST', { reason: ' ' });
    assert.equal((await expect(200, 'aa', '/requests/' + touches.id + '/cancel', 'POST', { reason: '  Cancel meeting  ' })).status, 'Cancelled');
    assert.equal((await expect(200, 'sb', '/requests/' + touches.id)).history.at(-1).reason, 'Cancel meeting');
    await expect(200, 'sa', '/requests/' + p.id + '/cancel', 'POST');
    assert.deepEqual((await schedule(r.id)).intervals, []);
    const updated = await expect(200, 'aa', '/admin/rooms/' + r.id, 'PATCH', { equipmentCodes: [], capacity: 3 });
    assert.equal(updated.photoRef, 'fixture-r02.jpg');
    assert.deepEqual(updated.equipmentCodes, []);
    assert.equal((await expect(200, 'aa', '/admin/rooms/' + r.id, 'PATCH', { photoRef: null })).photoRef, null);
  });

  await t.test('approval boundary TC-15 A4b, suspension, stale state and late rejection', async () => {
    const r = await room('BOUND');
    const p = await submit(booking(r.id, '2030-07-08T08:00:00+07:00'));
    await setClock(new Date(+baseline - 1000));
    assert.equal((await approve(p.id)).data.error.code, 'BOOKING_INELIGIBLE');
    assert.equal((await expect(200, 'aa', '/requests/' + p.id)).history.length, 1);
    await setClock(baseline);
    await expect(200, 'aa', '/admin/rooms/' + r.id + '/suspend', 'POST');
    await expect(409, 'aa', '/admin/rooms/' + r.id + '/suspend', 'POST');
    assert.equal((await approve(p.id)).data.error.code, 'ROOM_SUSPENDED');
    await expect(409, 'sa', '/requests', 'POST', booking(r.id));
    await expect(200, 'aa', '/admin/rooms/' + r.id + '/resume', 'POST');
    await setClock(new Date('2030-07-08T08:00:00+07:00'));
    await expect(409, 'sa', '/requests/' + p.id + '/cancel', 'POST');
    await expect(422, 'aa', '/admin/requests/' + p.id + '/reject', 'POST', { reason: 'x'.repeat(251) });
    await expect(200, 'aa', '/admin/requests/' + p.id + '/reject', 'POST', { reason: 'Late' });
    assert.equal((await expect(200, 'sa', '/requests/' + p.id)).history.at(-1).reason, 'Late');
    assert.equal((await approve(p.id)).data.error.code, 'STALE_STATE');
    await setClock(baseline);
  });

  await t.test('room detail matches the list and admin status=all preserves the queue contract', async () => {
    const r = await room('DETAIL', { equipmentCodes: ['WIFI', 'WHITEBOARD'], photoRef: 'fixture-r02.jpg' });
    const detail = await expect(200, 'sa', '/rooms/' + r.id);
    const { items } = await expect(200, 'aa', '/admin/rooms?q=DETAIL');
    assert.deepEqual(detail, items[0]);
    assert.deepEqual(detail.equipmentCodes, ['WHITEBOARD', 'WIFI']);
    await expect(200, 'aa', '/rooms/' + r.id);
    await expect(401, null, '/rooms/' + r.id);
    await expect(404, 'sa', '/rooms/' + randomUUID());
    await expect(422, 'sa', '/rooms/DETAIL');

    await submit(booking(r.id));
    const approvedRequest = await submit(booking(r.id, at('10:00')));
    assert.equal((await approve(approvedRequest.id)).status, 200);
    const queue = await expect(200, 'aa', '/admin/requests');
    assert.ok(queue.total > 0);
    assert.ok(queue.items.every(item => item.status === 'Pending'));
    const all = await expect(200, 'aa', '/admin/requests?status=all');
    assert.deepEqual([...new Set(all.items.map(item => item.status))].sort(),
      ['Approved', 'Cancelled', 'Pending', 'Rejected']);
    const page = await expect(200, 'aa', '/admin/requests?status=all&page=2&pageSize=1');
    assert.equal(page.total, all.total);
    assert.deepEqual(page.items, all.items.slice(1, 2));
    const approved = await expect(200, 'aa', '/admin/requests?status=Approved');
    assert.deepEqual(approved.items, all.items.filter(item => item.status === 'Approved'));
    await expect(422, 'aa', '/admin/requests?status=unknown');
    await expect(403, 'sa', '/admin/requests?status=all');
  });

  await t.test('system maintenance listing filters retained history before paging', async () => {
    const r = await room('MAINTLIST');
    const other = await room('MAINTOTHER');
    assert.equal((await block(other.id, '12:00', '13:00')).status, 201);
    const m = await block(r.id, '13:00', '14:00');
    const second = await block(r.id, '14:00', '15:00');
    assert.equal(m.status, 201);
    assert.equal(second.status, 201);
    await expect(200, 'ab', '/admin/maintenance/' + m.data.id + '/remove', 'POST');
    const all = await expect(200, 'aa', '/admin/maintenance');
    assert.deepEqual(new Set(all.items.map(item => item.roomId)), new Set([r.id, other.id]));
    const filter = '/admin/maintenance?roomId=' + r.id;
    const removed = await expect(200, 'aa', filter + '&state=removed');
    assert.equal(removed.total, 1);
    assert.equal(removed.items[0].id, m.data.id);
    assert.equal(removed.items[0].roomCode, r.code);
    assert.equal(removed.items[0].roomName, r.name);
    assert.equal(removed.items[0].reason, m.data.reason);
    assert.equal(removed.items[0].createdBy, actors.aa);
    assert.equal(removed.items[0].createdByName, 'aa');
    assert.equal(removed.items[0].removedBy, actors.ab);
    assert.equal(removed.items[0].removedByName, 'ab');
    assert.equal(+new Date(removed.items[0].removedAt), +baseline);

    const page = await expect(200, 'aa', filter + '&page=2&pageSize=1');
    assert.equal(page.total, 2);
    assert.equal(page.items[0].id, second.data.id);
    const window = new URLSearchParams({ from: at('14:00'), to: at('15:00') });
    const overlapping = await expect(200, 'aa', filter + '&' + window);
    assert.deepEqual(overlapping.items.map(item => item.id), [second.data.id]);
    const before = await expect(200, 'aa', filter + '&to=' + encodeURIComponent(at('14:00')));
    assert.deepEqual(before.items.map(item => item.id), [m.data.id]);
    await expect(403, 'sa', '/admin/maintenance');
    await expect(422, 'aa', filter + '&state=inactive');
    await expect(422, 'aa', filter + '&from=' + encodeURIComponent(at('14:00')) + '&to=' + encodeURIComponent(at('13:00')));
  });

  await t.test('S08 availability classifies each room at one instant and excludes pending and removed periods', async () => {
    const route = '/admin/availability/summary?date=2030-07-02';
    const at14 = route + '&time=14:00';
    const { summary: before } = await expect(200, 'aa', at14);
    const pending = await room('STATP');
    const booked = await room('STATB');
    const maintained = await room('STATM');
    const suspended = await room('STATS');
    await submit(booking(pending.id));
    const gone = await block(pending.id, '14:00', '15:00');
    assert.equal(gone.status, 201);
    await expect(200, 'aa', '/admin/maintenance/' + gone.data.id + '/remove', 'POST');
    const accepted = await submit(booking(booked.id));
    assert.equal((await approve(accepted.id)).status, 200);
    assert.equal((await block(maintained.id, '14:00', '15:00')).status, 201);
    assert.equal((await block(suspended.id, '14:00', '15:00')).status, 201);
    await expect(200, 'aa', '/admin/rooms/' + suspended.id + '/suspend', 'POST');

    const result = await expect(200, 'aa', at14);
    assert.equal(result.asOf, new Date(at('14:00')).toISOString());
    assert.deepEqual(result.summary, {
      total: before.total + 4,
      available: before.available + 1,
      inUse: before.inUse + 1,
      underMaintenance: before.underMaintenance + 1,
      suspended: before.suspended + 1,
    });
    const end = await expect(200, 'aa', route + '&time=15:00');
    assert.equal(end.summary.underMaintenance, 0);
    assert.equal(end.summary.inUse, 0);
    assert.equal(end.summary.total, end.summary.available + end.summary.suspended);
    assert.equal((await expect(200, 'aa', route)).asOf, new Date(at('08:00')).toISOString());
    assert.equal((await expect(200, 'aa', '/admin/availability/summary')).asOf, baseline.toISOString());
    await expect(403, 'sa', at14);
    await expect(422, 'aa', route + '&time=24:00');
    await expect(422, 'aa', '/admin/availability/summary?date=2030-02-30');
  });

  await t.test('maintenance conflict priority, admin status summary and retained removal', async () => {
    const r = await room('MAINT');
    const p = await submit(booking(r.id));
    assert.equal((await approve(p.id)).status, 200);
    const m = await block(r.id, '13:00', '14:00');
    assert.equal(m.status, 201, JSON.stringify(m.data));
    const overlap = await block(r.id, '13:30', '14:30');
    assert.equal(overlap.status, 409);
    assert.deepEqual(overlap.data.error.conflicts.map(item => [item.kind, item.bookingRequestId]), [['approved_booking', p.id]]);
    assert.equal((await block(r.id, '13:00', '13:30')).data.error.conflicts[0].kind, 'maintenance_block');
    await setClock(new Date(at('13:15')));
    const list = await expect(200, 'aa', '/admin/rooms?status=under_maintenance&q=aint&floor=2');
    assert.equal(list.items[0].id, r.id);
    assert.equal(list.summary.underMaintenance, 1);
    await expect(409, 'aa', '/admin/maintenance/' + m.data.id + '/remove', 'POST');
    await setClock(baseline);
    await expect(200, 'aa', '/admin/maintenance/' + m.data.id + '/remove', 'POST');
    await expect(409, 'aa', '/admin/maintenance/' + m.data.id + '/remove', 'POST');
    assert.equal((await expect(200, 'aa', '/admin/rooms/' + r.id + '/maintenance')).items[0].state, 'removed');
    assert.equal((await schedule(r.id)).intervals.length, 1);
  });

  await t.test('booking conflicts disclose details only to the approving admin and respect adjacent slots', async () => {
    const r = await room('R98');
    const pending = await submit(booking(r.id), 'sb');
    const winner = await submit({ ...booking(r.id), durationMinutes: 30 });
    assert.equal((await approve(winner.id)).status, 200);
    const maintenance = await block(r.id, '14:30', '15:00');
    assert.equal(maintenance.status, 201);
    const intervals = [
      { kind: 'approved_booking', startAt: '2030-07-02T07:00:00.000Z', endAt: '2030-07-02T07:30:00.000Z' },
      { kind: 'maintenance_block', startAt: '2030-07-02T07:30:00.000Z', endAt: '2030-07-02T08:00:00.000Z' },
    ];
    const student = await expect(409, 'sb', '/requests', 'POST', booking(r.id));
    assert.equal(student.error.code, 'SCHEDULE_CONFLICT');
    assert.deepEqual(student.error.conflicts, intervals);
    const admin = await expect(409, 'aa', '/admin/requests/' + pending.id + '/approve', 'POST');
    assert.equal(admin.error.code, 'SCHEDULE_CONFLICT');
    assert.deepEqual(admin.error.conflicts, [
      { ...intervals[0], bookingRequestId: winner.id, groupSize: 4, purpose: 'GROUP_STUDY', status: 'Approved' },
      { ...intervals[1], maintenanceBlockId: maintenance.data.id, reason: 'AC maintenance' },
    ]);
    assert.equal((await expect(200, 'sb', '/requests/' + pending.id)).status, 'Pending');
    await submit(booking(r.id, at('15:00')));
  });

  await t.test('competing approvals, maintenance, suspension, cancellation and capacity updates', async () => {
    const r = await room('RACE');
    for (let i = 0; i < 100; i++) {
      const localDate = new Date(+baseline + (i + 1) * 86_400_000);
      await setClock(new Date(+localDate - 86_400_000));
      const start = new Date(+localDate + 6 * 3_600_000).toISOString();
      const a = await submit(booking(r.id, start));
      const b = await submit(booking(r.id, start), 'sb');
      const results = await Promise.all([approve(a.id), approve(b.id, 'ab')]);
      assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
      const loser = results[0].status === 409 ? a : b;
      const detail = await expect(200, 'aa', '/requests/' + loser.id);
      assert.equal(detail.status, 'Pending');
      assert.equal(detail.history.length, 1);
    }
    await setClock(baseline);
    const m = await room('RACEM');
    const pending = await submit(booking(m.id));
    const first = await Promise.all([approve(pending.id), block(m.id, '14:00', '15:00')]);
    assert.equal(first.filter(result => result.status === 409).length, 1);
    assert.equal((await schedule(m.id)).intervals.length, 1);

    const s = await room('RACES');
    const st = await submit(booking(s.id));
    const [a, suspended] = await Promise.all([approve(st.id), request('ab', '/admin/rooms/' + s.id + '/suspend', 'POST')]);
    assert.equal(suspended.status, 200);
    assert.ok([200, 409].includes(a.status));
    assert.equal((await schedule(s.id)).intervals.length, a.status === 200 ? 1 : 0);

    const c = await room('RACEC');
    const ct = await submit(booking(c.id));
    const [approval, cancellation] = await Promise.all([approve(ct.id), request('sa', '/requests/' + ct.id + '/cancel', 'POST')]);
    assert.ok([200, 409].includes(approval.status));
    assert.equal(cancellation.status, 200);
    assert.equal((await schedule(c.id)).intervals.length, 0);

    const cap = await room('RACECAP');
    const potential = await submit(booking(cap.id));
    const results = await Promise.all([approve(potential.id), request('ab', '/admin/rooms/' + cap.id, 'PATCH', { capacity: 3 })]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  });

  await t.test('same submission key across rooms commits one request and can be replayed after start', async () => {
    const a = await room('KEYA');
    const b = await room('KEYB');
    const payload = booking(a.id);
    const inputs = [payload, { ...payload, roomId: b.id }];
    const results = await Promise.all(inputs.map(input => request('sa', '/requests', 'POST', input)));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
    const winner = results.findIndex(result => result.status === 201);
    await setClock(new Date(at('14:01')));
    const replay = await expect(200, 'sa', '/requests', 'POST', inputs[winner]);
    assert.equal(replay.id, results[winner].data.id);
    assert.equal((await expect(200, 'sa', '/requests/' + replay.id)).history.length, 1);
    await setClock(baseline);
  });

  await t.test('CORS preflight only matches the configured origin', async () => {
    const ui = 'http://127.0.0.1:5000';
    for (const origin of [ui, 'http://localhost:5000']) {
      const response = await fetch(base + '/admin/rooms', { method: 'OPTIONS', headers: {
        Origin: origin, 'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'authorization,content-type',
      } });
      assert.equal(response.status, 204);
      assert.equal(response.headers.get('access-control-allow-origin'), ui);
      assert.match(response.headers.get('access-control-allow-methods'), /PATCH/);
      assert.match(response.headers.get('access-control-allow-headers'), /authorization/i);
    }
  });

  await t.test('AC-16 retains Pending, Approved and maintenance and records actual suspension periods', async () => {
    const r = await room('R97', { description: 'Quiet' });
    const url = '/admin/rooms/' + r.id;
    const usage = '/admin/availability/usage?from=2030-07-01&to=2030-07-02';
    await expect(403, 'sa', usage);
    await expect(422, 'aa', usage.replace('07-02', '09-01'));
    const p = await submit(booking(r.id));
    const a = await submit(booking(r.id, at('15:00')), 'sb');
    assert.equal((await approve(a.id)).status, 200);
    assert.equal((await block(r.id, '16:00', '17:00')).status, 201);
    const before = await schedule(r.id);
    const suspended = await expect(200, 'aa', url + '/suspend', 'POST');
    assert.deepEqual(suspended.retained, { pending: 1, approved: 1 });
    assert.equal((await approve(p.id)).data.error.code, 'ROOM_SUSPENDED');
    await expect(409, 'sa', '/requests', 'POST', booking(r.id, at('12:00')));
    assert.equal((await expect(200, 'sa', '/requests/' + p.id)).status, 'Pending');
    assert.deepEqual((await schedule(r.id)).intervals, before.intervals);
    await setClock(new Date(+baseline + 3600000));
    await expect(200, 'aa', url, 'PATCH', { description: 'Updated' });
    assert.equal((await expect(200, 'sa', '/rooms/' + r.id)).description, 'Updated');
    const periods = async () => (await expect(200, 'aa', usage)).intervals.filter(i => i.roomId === r.id);
    assert.equal((await periods())[0].endAt, '2030-07-01T02:00:00.000Z');
    await expect(200, 'aa', url + '/resume', 'POST');
    await setClock(new Date(+baseline + 7200000));
    const history = await periods();
    assert.deepEqual(history.map(i => i.type), ['suspended', 'approved_booking', 'maintenance_block']);
    assert.equal(history[0].startAt, baseline.toISOString());
    assert.equal(history[0].endAt, '2030-07-01T02:00:00.000Z');
    assert.deepEqual((await schedule(r.id)).intervals, before.intervals);
    assert.equal((await approve(p.id)).status, 200);
    await setClock(baseline);
  });

  await t.test('rollback after writes but before commit preserves status, history and occupancy', async () => {
    const r = await room('ROLL');
    const p = await submit(booking(r.id));
    await owner.query("INSERT INTO test_support.fault_hook VALUES ('approve')");
    try {
      assert.equal((await approve(p.id)).status, 500);
      const state = await expect(200, 'aa', '/requests/' + p.id);
      assert.equal(state.status, 'Pending');
      assert.equal(state.history.length, 1);
      assert.deepEqual((await schedule(r.id)).intervals, []);
    } finally {
      await owner.query('DELETE FROM test_support.fault_hook');
    }
    assert.equal((await approve(p.id)).status, 200);
  });
  await t.test('an upgraded database with missing runtime grants cannot partially change room state', async t => {
    if (!process.env.TEST_RUNTIME_DATABASE_URL) return t.skip('Requires a distinct runtime role');
    const r = await room('RGRANT');
    const path = '/admin/rooms/' + r.id;
    const usage = '/admin/availability/usage?from=2030-07-01&to=2030-07-01';
    await expect(422, 'aa', usage + 'x');
    await expect(404, 'aa', '/admin/rooms/' + randomUUID() + '/suspend', 'POST');
    await expect(409, 'aa', path + '/resume', 'POST');
    await owner.query(`REVOKE SELECT, INSERT ON public.room_suspensions FROM ${identifier}`);
    try {
      await assert.rejects(assertSuspensionStorage(pool), /runtime grants/);
      const result = await request('aa', usage);
      assert.equal(result.status, 503, JSON.stringify(result.data));
      assert.equal(result.data.error.code, 'DATABASE_SETUP_REQUIRED');
      const suspended = await request('aa', path + '/suspend', 'POST');
      assert.equal(suspended.status, 503, JSON.stringify(suspended.data));
      assert.equal((await expect(200, 'aa', '/rooms/' + r.id)).state, 'active');
    } finally {
      await owner.query(`GRANT SELECT, INSERT ON public.room_suspensions TO ${identifier}`);
    }
    await assertSuspensionStorage(pool);
    await expect(200, 'aa', path + '/suspend', 'POST');
    await expect(200, 'aa', path + '/resume', 'POST');
    assert.equal((await expect(200, 'aa', '/rooms/' + r.id)).state, 'active');
  });

});
