import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { BACKEND_DIR, DATABASE_URL, MIGRATION_DATABASE_URL, EVIDENCE_DIR, BUILD_SHA } = process.env;
for (const url of [DATABASE_URL, MIGRATION_DATABASE_URL].map(value => new URL(value))) {
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.pathname, '/room4u_func_pa5');
}
const load = path => import(pathToFileURL(join(BACKEND_DIR, path)).href);
const { createApp } = await load('dist/app.js');
const { default: express } = await load('node_modules/express/index.js');
const { createPool } = await load('dist/db/pool.js');
const { createFindProfile } = await load('dist/auth/users.js');
const { Decision } = await load('dist/db/decision.js');
const owner = createPool(MIGRATION_DATABASE_URL);
const pool = createPool(DATABASE_URL);
const tokens = new Map();
const api = createApp({
  verifyUid: async token => tokens.get(token) ?? null,
  findProfile: createFindProfile(pool),
}, pool, { decision: new Decision(true), photoRefs: new Set(['fixture-r02.jpg']) });
const app = express();
app.get('/js/auth.js', (_request, response) => response.type('application/javascript').send(`
  const user = { email: window.room4uTestEmail, getIdToken: async () => window.room4uTestToken };
  export const getIdToken = user.getIdToken, getCurrentUser = () => user;
  export function observeAuthState(callback) { queueMicrotask(() => callback(user)); return () => {}; }
  export async function signOutCurrentUser() {}
  export async function signIn() { throw new Error("Use the prepared local test identity."); }
  export function getAuthErrorMessage(error) { return error.message; }
`));
app.use(express.static(process.env.FRONTEND_DIR));
app.use(api);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const evidence = { build: BUILD_SHA, origin, environment: 'Local PostgreSQL / Express; synthetic identity verifier', timestamp: new Date().toISOString(), cases: [], seeded: [] };
const actors = Object.fromEntries(['S-A', 'S-B', 'A-A', 'A-B'].map(alias => {
  const token = randomUUID();
  tokens.set(token, 'unprovisioned-' + alias);
  return [alias, token];
}));

async function sql(query, values) {
  return (await owner.query(query, values)).rows;
}

async function seed(id, variant = 'base') {
  await sql('SELECT fixture.reset_in_place()');
  const [{ manifest }] = await sql('SELECT fixture.seed($1,$2,NULL) AS manifest', [id, variant]);
  const [{ hash }] = await sql("SELECT hash FROM fixture.snapshots WHERE name='PRE'");
  return { manifest, pre: hash };
}

async function call(actor, method, route, body) {
  const response = await fetch(origin + '/api/v1' + route, {
    method,
    headers: { Authorization: 'Bearer ' + actors[actor], 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

const approve = (actor, id) => call(actor, 'POST', '/admin/requests/' + id + '/approve');
const edit = (actor, id, data) => call(actor, 'PATCH', '/admin/rooms/' + id, data);
const cancel = id => call('S-A', 'POST', '/requests/' + id + '/cancel');
const suspend = id => call('A-B', 'POST', '/admin/rooms/' + id + '/suspend');
const maintenance = id => call('A-B', 'POST', '/admin/rooms/' + id + '/maintenance', {
  startAt: '2030-07-02T14:30:00+07:00', endAt: '2030-07-02T15:30:00+07:00', reason: 'AC maintenance',
});
const codes = results => results.map(result => result.status);
const refs = manifest => [manifest.aliases['P-A'].id, manifest.rooms.R02.id];

async function requestState(id) {
  const [result] = await sql(`SELECT b.status,
    (SELECT count(*)::int FROM public.booking_events e WHERE e.request_id=b.id) AS events
    FROM public.booking_requests b WHERE b.id=$1`, [id]);
  return result;
}

async function roomState(id) {
  const [result] = await sql(`SELECT state,capacity,
    (SELECT count(*)::int FROM public.room_occupancy WHERE room_id=r.id) AS occupancy,
    (SELECT count(*)::int FROM public.maintenance_blocks WHERE room_id=r.id) AS blocks
    FROM public.rooms r WHERE id=$1`, [id]);
  return result;
}

async function run(id, variant, expected, test) {
  const result = { id, variant, expected, status: 'Fail' };
  try {
    result.actual = await test();
    result.status = 'Pass';
  } catch (error) {
    result.actual = error.message;
    result.stack = error.stack;
  }
  evidence.cases.push(result);
  console.log(id, variant, result.status);
}

async function executePair(actions, mode) {
  const [first, second] = actions;
  if (mode === 'concurrent') return Promise.all([first(), second()]);
  if (mode === 'second-first') {
    const b = await second();
    return [await first(), b];
  }
  return [await first(), await second()];
}

async function browserTests() {
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_PACKAGE).href);
  const browser = await chromium.launch({ channel: 'chrome' });
  async function page(actor, manifest, route) {
    const context = await browser.newContext({ timezoneId: 'Asia/Ho_Chi_Minh' });
    await context.addInitScript(({ origin, token, email }) => {
      window.ROOM4U_API_BASE_URL = origin;
      window.room4uTestToken = token;
      window.room4uTestEmail = email;
    }, { origin, token: actors[actor], email: manifest.accounts[actor].email });
    const tab = await context.newPage();
    tab.setDefaultTimeout(6500);
    tab.on('dialog', dialog => dialog.dismiss());
    await tab.clock.setFixedTime(new Date(manifest.clock.utc));
    await tab.goto(origin + route);
    return tab;
  }
  async function fillRequest(actor, manifest, values = { start: '14:00', duration: '60', size: '4' }) {
    const tab = await page(actor, manifest, '/pages/student/room-availability.html?room=' +
      manifest.rooms.R02.id + '&date=2030-07-02');
    await tab.locator('.schedule-slot.is-free').first().click();
    await tab.locator('#sendBookingRequest').click();
    await tab.locator('#s03Participants').fill(values.size);
    await tab.locator('#s03Start').selectOption(values.start);
    await tab.locator('#s03Duration').selectOption(values.duration);
    await tab.locator('#s03Purpose').selectOption('GROUP_STUDY');
    await tab.locator('#s03Form button[type=submit]').click();
    return tab;
  }
  const waitPost = (tab, path) => tab.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1' + path);
  async function submitInBrowser(tab) {
    const response = waitPost(tab, '/requests');
    await tab.locator('#s03ConfirmSubmit').click();
    return response;
  }
  async function approveInBrowser(tab, request) {
    const response = waitPost(tab, '/admin/requests/' + request + '/approve');
    await tab.locator('#confirmApproval').click();
    return response;
  }
  const requestDetail = id => '/pages/admin/request-detail.html?id=' + id;
  async function capture(tab, name) {
    await tab.screenshot({ path: join(EVIDENCE_DIR, name) });
    return name;
  }
  try {
    await run('TC-10','browser','The S03 purpose list shows all five Vietnamese labels and Student detail shows the saved purpose.',async () => {
      const { manifest }=await seed('TC-10');
      const tab=await fillRequest('S-A',manifest);
      const options=await tab.locator('#s03Purpose option').allTextContents();
      assert.deepEqual(options.slice(1),['Học nhóm','Thảo luận đồ án','Làm bài tập','Nghiên cứu học tập','Hoạt động học tập khác']);
      const response=await submitInBrowser(tab);
      assert.equal(response.status(),201);
      const created=await response.json();
      await tab.goto(origin+'/pages/student/request-detail.html?id='+created.id);
      await tab.waitForFunction(()=>document.querySelector('#detailPurposeShort')?.textContent.trim()==='Học nhóm');
      return { options:options.slice(1), detail:'Học nhóm', screenshot:await capture(tab,'TC-10-browser.png') };
    });
    await run('TC-20','browser','A room without a photo displays the default image.',async () => {
      const { manifest }=await seed('TC-20');
      const response=await call('A-A','POST','/admin/rooms',{code:'R09',name:'PA4 Placeholder',capacity:6});
      assert.equal(response.status,201);
      const tab=await page('S-A',manifest,'/pages/student/room-availability.html?room='+response.data.id+'&date=2030-07-02');
      await tab.locator('.schedule-slot.is-free').first().click();
      await tab.locator('#sendBookingRequest').click();
      const src=await tab.locator('#s03RoomImage').getAttribute('src');
      assert.match(src,/room-r01\.(?:jpg|png)|placeholder/i);
      return { image:src,screenshot:await capture(tab,'TC-20-browser.png') };
    });
    await run('TC-04','browser','S02 identifies a fractional group size in the search form.',async () => {
      const { manifest }=await seed('TC-04');
      const tab=await page('S-A',manifest,'/pages/student/room-search.html');
      await tab.locator('#peopleCount').fill('1.5');
      await tab.locator('#roomSearchForm button[type=submit]').click();
      await tab.locator('#groupSizeError').waitFor();
      const feedback=await tab.locator('#groupSizeError').innerText();
      assert.ok(feedback.trim());
      return { feedback,screenshot:await capture(tab,'TC-04-browser.png') };
    });
    await run('TC-12','browser','Dismissing confirmation preserves the Approved booking and its occupied interval.',async()=>{
      const {manifest,pre}=await seed('TC-12','approved');
      const tab=await page('S-A',manifest,'/pages/student/request-detail.html?id='+manifest.aliases.Q.id);
      await tab.locator('#cancelRequestButton').click();
      await tab.locator('#cancelConfirmDialog .cancel-dialog-back').click();
      await tab.locator('#cancelConfirmDialog').waitFor({state:'hidden'});
      const [{post}]=await sql("SELECT fixture.take_snapshot('POST') AS post");
      assert.equal(pre,post);
      assert.equal((await roomState(manifest.rooms.R02.id)).occupancy,1);
      return {pre,post,screenshot:await capture(tab,'TC-12-browser.png')};
    });
    await run('TC-18','browser','The owner sees the stored rejection reason in S04.',async()=>{
      const {manifest}=await seed('TC-18','pending');
      const id=manifest.aliases.Q.id;
      const reason='PA4 lý do từ chối';
      const answer=await call('A-A','POST','/admin/requests/'+id+'/reject',{reason});
      assert.equal(answer.status,200);
      const tab=await page('S-A',manifest,'/pages/student/request-detail.html?id='+id);
      await tab.waitForFunction(reason=>document.querySelector('#rejectionReasonText')?.textContent.trim()===reason,reason);
      return {reason,screenshot:await capture(tab,'TC-18-browser.png')};
    });
    await run('TC-05','browser','Shared schedule identifies occupied times and omits another owner’s private data.',async()=>{
      const {manifest}=await seed('TC-05');
      const room=manifest.rooms.R02.id;
      const {status,data}=await call('S-A','GET','/rooms/'+room+'/schedule?date=2030-07-02');
      assert.equal(status,200);
      const toClock=value=>new Date(+new Date(value)+7*3600000).toISOString().slice(11,16);
      assert.deepEqual(data.intervals.map(x=>[toClock(x.startAt),toClock(x.endAt)]),[['09:00','10:00'],['11:00','12:00']]);
      const owner=manifest.accounts['S-B'];
      for(const privateValue of [owner.email,owner.userId])assert.ok(!JSON.stringify(data).includes(privateValue));
      for(const interval of data.intervals)assert.ok(!Object.keys(interval).some(key=>/owner|email|history|reason|student/i.test(key)));
      const view=await page('S-A',manifest,'/pages/student/room-availability.html?room='+room+'&date=2030-07-02');
      await view.locator('.schedule-slot').first().waitFor();
      const ui=await view.locator('main').innerText();
      assert.ok(!ui.includes(owner.email)&&!ui.includes(owner.userId));
      const r04=await call('S-A','GET','/rooms/'+manifest.rooms.R04.id);
      assert.equal(r04.status,200);
      assert.equal(r04.data.state,'suspended');
      return {intervals:2,r04:'suspended',screenshot:await capture(view,'TC-05-browser.png')};
    });
    await run('TC-13','browser','Admin queue defaults to Pending and applies every requested state filter.',async()=>{
      const {manifest}=await seed('TC-13');
      const tab=await page('A-A',manifest,'/pages/admin/request-management.html');
      const table=tab.locator('.admin-request-table');
      await table.locator('tbody tr').first().waitFor();
      const checks=[];
      for(const [filter,state,total] of [['pending','Pending',2],['approved','Approved',1],['rejected','Rejected',1],['cancelled','Cancelled',1]]){
        const path=filter==='pending'?'/admin/requests':'/admin/requests?status='+state;
        const api=await call('A-A','GET',path);
        assert.equal(api.status,200);
        assert.equal(api.data.total,total);
        assert.ok(api.data.items.every(item=>item.status===state));
        await tab.locator('[data-status-filter="'+filter+'"]').click();
        await tab.waitForFunction(total=>document.querySelectorAll('.admin-request-table tbody tr').length===total,total);
        checks.push({state,total});
      }
      assert.equal((await call('S-A','GET','/admin/requests')).status,403);
      return {filters:checks,studentHttp:403,screenshot:await capture(tab,'TC-13-browser.png')};
    });
    await run('TC-06', 'playwright', 'Two overlapping browser submissions become Pending without consuming occupancy.', async () => {
      const { manifest } = await seed('TC-06');
      const first = await fillRequest('S-A', manifest);
      const a = await submitInBrowser(first);
      assert.equal(a.status(), 201);
      const createdA = await a.json();
      assert.equal(createdA.status, 'Pending');
      const second = await fillRequest('S-B', manifest);
      const b = await submitInBrowser(second);
      assert.equal(b.status(), 201);
      const createdB = await b.json();
      assert.equal(createdB.status, 'Pending');
      assert.notEqual(createdA.id, createdB.id);
      assert.notEqual(a.request().postDataJSON().submissionKey, b.request().postDataJSON().submissionKey);
      for (const [created, alias] of [[createdA,'S-A'],[createdB,'S-B']]) {
        const events = await sql('SELECT actor_id,previous_status,new_status FROM public.booking_events WHERE request_id=$1', [created.id]);
        assert.deepEqual(events, [{ actor_id: manifest.accounts[alias].userId, previous_status: null, new_status: 'Pending' }]);
      }
      assert.equal((await roomState(manifest.rooms.R02.id)).occupancy, 0);
      await second.locator('#s03SuccessDialog[open]').waitFor();
      return { http: [201,201], occupancy: 0, screenshot: await capture(second, 'TC-06-playwright.png') };
    });
    await run('TC-08', 'playwright', 'S03 identifies a 19:30 booking lasting 60 minutes and saves nothing.', async () => {
      const { manifest, pre } = await seed('TC-08');
      const tab = await fillRequest('S-A', manifest, { start: '19:30', duration: '60', size: '4' });
      const warning = await tab.locator('[data-error="end"]').textContent();
      assert.match(warning, /20:00/);
      assert.equal(await tab.locator('#s03ConfirmDialog').isVisible(), false);
      const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
      assert.equal(pre, post);
      return { warning, pre, post, screenshot: await capture(tab, 'TC-08-playwright.png') };
    });
    await run('TC-09', 'browser', 'S03 rejects a group of seven in capacity-six R02 and preserves the other inputs.', async () => {
      const { manifest, pre } = await seed('TC-09');
      const tab = await fillRequest('S-A', manifest, { start: '14:00', duration: '60', size: '7' });
      const warning = await tab.locator('[data-error="participants"]').textContent();
      assert.ok(warning.trim());
      assert.equal(await tab.locator('#s03ConfirmDialog').isVisible(), false);
      assert.equal(await tab.locator('#s03Start').inputValue(), '14:00');
      assert.equal(await tab.locator('#s03Duration').inputValue(), '60');
      assert.equal(await tab.locator('#s03Purpose').inputValue(), 'GROUP_STUDY');
      const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
      assert.equal(pre, post);
      return { warning, pre, post, screenshot: await capture(tab, 'TC-09-browser.png') };
    });
    await run('TC-14', 'playwright', 'Administrator approves Pending and creates one occupancy.', async () => {
      const { manifest } = await seed('TC-14');
      const [id, room] = refs(manifest);
      const tab = await page('A-A', manifest, requestDetail(id));
      await tab.locator('#approveRequest').click();
      assert.equal((await approveInBrowser(tab, id)).status(), 200);
      await tab.locator('#approvalSuccessDialog[open]').waitFor();
      assert.deepEqual(await requestState(id), { status: 'Approved', events: 2 });
      assert.equal((await roomState(room)).occupancy, 1);
      const events = await sql('SELECT actor_id,previous_status,new_status FROM public.booking_events WHERE request_id=$1 AND new_status=$2', [id,'Approved']);
      assert.deepEqual(events, [{ actor_id: manifest.accounts['A-A'].userId, previous_status: 'Pending', new_status: 'Approved' }]);
      return { http: 200, occupancy: 1, screenshot: await capture(tab, 'TC-14-playwright.png') };
    });
    await run('TC-15', 'A2-pw', 'Stale administrator approval returns 409 without adding history or occupancy.', async () => {
      const { manifest } = await seed('TC-15', 'A2-pw');
      const [id, room] = refs(manifest);
      const first = await page('A-A', manifest, requestDetail(id));
      const second = await page('A-B', manifest, requestDetail(id));
      await first.locator('#approveRequest').click();
      await second.locator('#approveRequest').click();
      assert.equal((await approveInBrowser(first, id)).status(), 200);
      const [{ pre }] = await sql("SELECT fixture.take_snapshot('APPROVED') AS pre");
      assert.equal((await approveInBrowser(second, id)).status(), 409);
      const [{ post }] = await sql("SELECT fixture.take_snapshot('STALE') AS post");
      assert.equal(pre, post);
      assert.equal((await roomState(room)).occupancy, 1);
      return { http: [200,409], pre, post, screenshot: await capture(second, 'TC-15-A2-playwright.png') };
    });
    if(process.env.PA5_CAPTURE_FULL_DEMO==='1'){
      const {manifest}=await seed('TC-14');
      const [pending,room]=refs(manifest);
      const submit = time=>call('S-A','POST','/requests',{roomId:room,startAt:'2030-07-02T'+time+':00+07:00',
        durationMinutes:60,groupSize:4,purpose:'GROUP_STUDY',submissionKey:randomUUID()});
      const next=await submit('15:00');
      const later=await submit('16:00');
      assert.equal(next.status,201);
      assert.equal(later.status,201);
      assert.equal((await cancel(pending)).status,200);
      assert.equal((await call('A-A','POST','/admin/requests/'+next.data.id+'/reject',{reason:'PA5 demonstration'})).status,200);
      assert.equal((await approve('A-A',later.data.id)).status,200);
      assert.equal((await call('A-A','POST','/requests/'+later.data.id+'/cancel',{reason:'PA5 demonstration'})).status,200);
      const requests=await page('S-A',manifest,'/pages/student/my-requests.html');
      await requests.locator('.view-request-button').first().waitFor();
      await capture(requests,'demo-local-student-requests.png');
      const queue=await page('A-A',manifest,requestDetail(next.data.id));
      await queue.waitForFunction(()=>Boolean(document.querySelector('#requestTimeline')?.textContent.trim()));
      await capture(queue,'demo-local-admin-decision.png');
      const created=await call('A-A','POST','/admin/rooms',{code:'R09',name:'Phòng kiểm thử PA5',capacity:6,equipmentCodes:['WHITEBOARD']});
      assert.equal(created.status,201);
      const id=created.data.id;
      assert.equal((await edit('A-A',id,{capacity:5})).status,200);
      assert.equal((await suspend(id)).status,200);
      assert.equal((await roomState(id)).state,'suspended');
      const manage=await page('A-A',manifest,'/pages/admin/room-management.html');
      await manage.getByText('R09',{exact:true}).first().waitFor();
      await capture(manage,'demo-local-room-management.png');
      assert.equal((await call('A-A','POST','/admin/rooms/'+id+'/resume')).status,200);
      const block=await call('A-A','POST','/admin/rooms/'+id+'/maintenance',{
        startAt:'2030-07-02T10:00:00+07:00',endAt:'2030-07-02T11:00:00+07:00',reason:'Kiểm thử PA5',
      });
      assert.equal(block.status,201);
      const maintenancePage=await page('A-A',manifest,'/pages/admin/availability-maintenance.html');
      await maintenancePage.locator('[data-tab="maintenance"]').first().click();
      await maintenancePage.locator('#maintenanceList').getByText('Kiểm thử PA5',{exact:true}).waitFor();
      await capture(maintenancePage,'demo-local-maintenance.png');
      assert.equal((await call('A-A','POST','/admin/maintenance/'+block.data.id+'/remove')).status,200);
    }
  } finally {
    await browser.close();
  }
}

try {
  if (process.env.PA5_ADDITIONAL === '1') {
    const { runAdditional } = await import('./run-pa4-additional.mjs');
    await runAdditional({ run, seed, sql, call, approve, edit, requestState, roomState, origin, actors, evidenceDir: EVIDENCE_DIR });
  } else {
  const catalog = await sql('SELECT case_id, variant FROM fixture.catalog WHERE db_seed ORDER BY case_id,variant');
  for (const item of catalog) {
    try {
      const { manifest, pre } = await seed(item.case_id, item.variant);
      evidence.seeded.push({ id: item.case_id, variant: item.variant, pre, f0: manifest.f0Hash, clock: manifest.clock });
    } catch (error) {
      evidence.seeded.push({ id: item.case_id, variant: item.variant, error: error.message });
    }
  }
  console.log('Seed variants:', evidence.seeded.filter(item => !item.error).length, '/', catalog.length);

  await run('TC-07', 'base', 'Replay of the same key returns its original request and emits one creation event per owner.', async () => {
    const results = [];
    for (const mode of ['lost-response','after-start','changed-size','concurrent','second-owner']) {
      const { manifest } = await seed('TC-07');
      const payload = { roomId: manifest.rooms.R02.id, startAt: '2030-07-02T14:00:00+07:00',
        durationMinutes: 60, groupSize: 4, purpose: 'GROUP_STUDY', submissionKey: randomUUID() };
      const submit = (actor, data = payload) => call(actor, 'POST', '/requests', data);
      let first;
      let next;
      if (mode === 'concurrent') {
        [first,next] = (await Promise.all([submit('S-A'),submit('S-A')])).sort((a,b) => b.status - a.status);
      } else {
        if (mode === 'lost-response') {
          const cause = await fetch(origin + '/api/v1/requests', { method: 'POST',
            headers: { Authorization: 'Bearer ' + actors['S-A'], 'Content-Type': 'application/json' },
            body: JSON.stringify(payload) });
          await cause.body.cancel();
          const [created] = await sql('SELECT id FROM public.booking_requests WHERE owner_id=$1', [manifest.accounts['S-A'].userId]);
          first = { status: cause.status, data: created };
        } else {
          first = await submit('S-A');
        }
        if (mode === 'after-start') await sql("UPDATE test_support.clock SET fixed_at='2030-07-02 14:00:01+07' WHERE singleton");
        next = await submit(mode === 'second-owner' ? 'S-B' : 'S-A', mode === 'changed-size' ? { ...payload, groupSize: 5 } : payload);
      }
      assert.equal(first.status, 201);
      if (mode === 'changed-size') assert.equal(next.status, 409);
      else if (mode === 'second-owner') {
        assert.equal(next.status, 201);
        assert.notEqual(next.data.id, first.data.id);
        assert.deepEqual(await requestState(next.data.id), { status: 'Pending', events: 1 });
      } else {
        assert.equal(next.status, 200);
        assert.equal(next.data.id, first.data.id);
        assert.equal(next.data.status, 'Pending');
      }
      assert.deepEqual(await requestState(first.data.id), { status: 'Pending', events: 1 });
      assert.equal((await roomState(payload.roomId)).occupancy, 0);
      results.push({ mode, http: [first.status,next.status] });
    }
    return results;
  });
  async function bookingBoundaries(id, candidates) {
    const details = [];
    for (const candidate of candidates) {
      const { manifest, pre } = await seed(id);
      const { clock, expected, start, ...changes } = candidate;
      if (clock) await sql('UPDATE test_support.clock SET fixed_at=$1 WHERE singleton', [clock]);
      const payload = {
        roomId: manifest.rooms.R02.id, startAt: start ?? '2030-07-02T14:00:00+07:00',
        groupSize: 4, durationMinutes: 60, purpose: 'GROUP_STUDY', submissionKey: randomUUID(), ...changes,
      };
      const response = await call('S-A', 'POST', '/requests', payload);
      assert.equal(response.status, expected, JSON.stringify(candidate));
      if (expected === 201) assert.deepEqual(await requestState(response.data.id), { status: 'Pending', events: 1 });
      else {
        const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
        assert.equal(pre, post, JSON.stringify(candidate));
      }
      assert.equal((await roomState(payload.roomId)).occupancy, 0);
      details.push({ ...candidate, http: response.status });
    }
    return details;
  }
  await run('TC-08', 'api', 'All opening, closing, half-hour grid and lead-time PA4 boundaries match expected responses.', async () => {
    const times = [
      ['08:00:00',30,201], ['19:00:00',60,201], ['07:30:00',30,422],
      ['19:30:00',60,422], ['23:30:00',60,422], ['14:00:00',30,201],
      ['14:30:00',30,201], ['14:15:00',30,422], ['14:00:01',30,422],
    ].map(([time,durationMinutes,expected]) => ({ start: '2030-07-02T' + time + '+07:00', durationMinutes, expected }));
    const atStart = [['13:59:59',201], ['14:00:00',422], ['14:00:01',422]]
      .map(([time,expected]) => ({ clock: '2030-07-02T' + time + '+07:00', durationMinutes: 30, expected }));
    const lead = [['2030-07-01T08:00:00+07:00',201], ['2030-07-01T08:00:01+07:00',201], ['2030-07-01T07:59:59+07:00',422]]
      .map(([clock,expected]) => ({ clock, start: '2030-07-08T08:00:00+07:00', durationMinutes: 30, expected }));
    return bookingBoundaries('TC-08', [...times,...atStart,...lead]);
  });
  await run('TC-09', 'api', 'Only supported durations and group sizes within capacity are accepted.', async () => {
    const durations = [29,30,31,45,59,60,61,89,90,91,119,120,121,null,'abc',undefined]
      .map(durationMinutes => ({ durationMinutes, expected: [30,60,90,120].includes(durationMinutes) ? 201 : 422 }));
    const sizes = [0,1,2,4,5,6,7,1.5,null,'abc',undefined]
      .map(groupSize => ({ groupSize, expected: [1,2,4,5,6].includes(groupSize) ? 201 : 422 }));
    return bookingBoundaries('TC-09', [...durations,...sizes]);
  });
  await run('TC-15', 'A2-api', 'Approving an Approved request returns 409 and leaves the snapshot unchanged.', async () => {
    const { manifest, pre } = await seed('TC-15', 'A2-api');
    const [id] = refs(manifest);
    assert.equal((await approve('A-A', id)).status, 409);
    const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
    assert.equal(pre, post);
    return { pre, post, http: 409 };
  });
  await run('TC-15', 'A4b', 'A booking a second outside the seven-day limit remains Pending after 409.', async () => {
    const { manifest, pre } = await seed('TC-15', 'A4b');
    const [id, room] = refs(manifest);
    const response = await approve('A-A', id);
    assert.equal(response.status, 409);
    assert.equal(response.data.error.code, 'BOOKING_INELIGIBLE');
    const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
    assert.equal(pre, post);
    assert.equal((await roomState(room)).occupancy, 0);
    return { pre, post, http: 409, code: response.data.error.code, clock: manifest.clock };
  });
  for (const [variant, code] of [
    ['A3','ROOM_SUSPENDED'],['A4','STALE_STATE'],['A5','BOOKING_INELIGIBLE'],
    ['A6','SCHEDULE_CONFLICT'],['A7','SCHEDULE_CONFLICT'],
  ]) {
    await run('TC-15', variant, 'An ineligible approval returns HTTP 409 and leaves the fixture snapshot unchanged.', async () => {
      const { manifest, pre } = await seed('TC-15',variant);
      const [id] = refs(manifest);
      const response = await approve('A-A',id);
      assert.equal(response.status,409);
      assert.equal(response.data.error.code,code);
      assert.deepEqual(await requestState(id),{ status:'Pending',events:1 });
      const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
      assert.equal(pre,post);
      return { pre,post,http:409,code };
    });
  }
  await run('TC-15','A8','The pure eligibility policy rejects an otherwise valid booking lasting 45 minutes.', async () => {
    const { bookingViolation } = await load('dist/booking/rules.js');
    const now = Date.parse('2030-07-01T08:00:00+07:00');
    const start = Date.parse('2030-07-02T14:00:00+07:00');
    assert.equal(bookingViolation(start,start+45*60_000,4,6,now),'durationMinutes');
    assert.equal(bookingViolation(start,start+60*60_000,4,6,now),null);
    return { rejectedDuration:45,field:'durationMinutes',acceptedControl:60 };
  });
  await run('TC-04','api','Room search applies date, capacity and equipment, and rejects a fractional group size.', async () => {
    const { manifest } = await seed('TC-04');
    const get = query => call('S-A','GET','/rooms?'+new URLSearchParams(query));
    const query = { date:'2030-07-02',groupSize:'4',equipmentCodes:'WIFI' };
    const dates = [];
    for (const date of ['2030-07-02','2030-07-03']) {
      const response = await get({...query,date});
      assert.equal(response.status,200);
      const found = response.data.items;
      assert.ok(found.some(item=>item.id===manifest.rooms.R02.id));
      for (const room of found) {
        assert.ok(room.capacity>=4);
        assert.ok(room.equipmentCodes.includes('WIFI'));
      }
      dates.push({date,codes:found.map(room=>room.code)});
    }
    const fractional = await get({...query,groupSize:'1.5'});
    assert.equal(fractional.status,422);
    assert.ok(fractional.data.error.fieldErrors.groupSize);
    return { dates,fractionalHttp:422 };
  });
  await run('TC-23','api','Suspend and resume toggle intake while retaining prior commitments.', async () => {
    const { manifest } = await seed('TC-23');
    const [pending,room] = refs(manifest);
    const submit = () => call('S-A','POST','/requests',{
      roomId:room,startAt:'2030-07-02T15:00:00+07:00',durationMinutes:60,
      groupSize:4,purpose:'GROUP_STUDY',submissionKey:randomUUID(),
    });
    const original = await call('S-A','GET','/rooms/'+room+'/schedule?date=2030-07-02');
    assert.equal(original.status,200);
    assert.equal(original.data.intervals.length,2);
    assert.equal((await suspend(room)).status,200);
    assert.equal((await roomState(room)).state,'suspended');
    assert.equal((await submit()).status,409);
    assert.equal((await approve('A-A',pending)).status,409);
    assert.deepEqual(await requestState(pending),{status:'Pending',events:1});
    assert.equal((await call('A-A','POST','/admin/rooms/'+room+'/resume')).status,200);
    assert.equal((await roomState(room)).state,'active');
    assert.equal((await submit()).status,201);
    assert.equal((await approve('A-A',pending)).status,200);
    const final = await call('S-A','GET','/rooms/'+room+'/schedule?date=2030-07-02');
    assert.equal(final.status,200);
    assert.equal(final.data.intervals.length,3);
    assert.ok(original.data.intervals.every(old=>final.data.intervals.some(current=>old.startAt===current.startAt&&old.endAt===current.endAt)));
    return { retainedIntervals:2,approvedIntervals:3,finalState:'active' };
  });
  await run('TC-21','api','Room edits preserve identity, linked sessions and the image; invalid edits leave the snapshot unchanged.',async()=>{
    const trials=[];
    for(const [fields,expected] of [[{capacity:3},409],[{capacity:4},200],[{capacity:5},200],
      [{code:' r03 '},409],[{equipmentCodes:['INVALID_EQUIPMENT']},422],
      [{name:'Study Room East',equipmentCodes:['WHITEBOARD','WIFI']},200]]){
      const {manifest,pre}=await seed('TC-21');
      const id=manifest.rooms.R02.id;
      const response=await edit('A-A',id,fields);
      assert.equal(response.status,expected,JSON.stringify(fields));
      if(expected===200){
        const fetched=await call('S-A','GET','/rooms/'+id);
        assert.equal(fetched.status,200);
        assert.equal(fetched.data.id,id);
        assert.equal(fetched.data.capacity,fields.capacity??6);
        assert.equal(fetched.data.photoRef,'fixture-r02.jpg');
        const [[saved], [equipped]]=await Promise.all([
          sql('SELECT room_id,status FROM public.booking_requests WHERE id=$1',[manifest.aliases['B-A'].id]),
          sql('SELECT array_agg(equipment_code ORDER BY equipment_code) AS codes FROM public.room_equipment WHERE room_id=$1',[id]),
        ]);
        assert.deepEqual(saved,{room_id:id,status:'Approved'});
        assert.deepEqual(equipped.codes,fields.equipmentCodes?['WHITEBOARD','WIFI'].sort():['WHITEBOARD']);
      }else{
        const [{post}]=await sql("SELECT fixture.take_snapshot('POST') AS post");
        assert.equal(pre,post);
      }
      trials.push({fields,http:expected});
    }
    return trials;
  });
  for(const variant of ['approved','rejected','cancelled']){
    await run('TC-29',variant,'Prohibited roles and transitions preserve booking state and history.',async()=>{
      const {manifest,pre}=await seed('TC-29',variant);
      const id=manifest.aliases.Q.id;
      const room=manifest.rooms.R02.id;
      const write={
        roomId:room,startAt:'2030-07-02T16:00:00+07:00',durationMinutes:60,groupSize:4,
        purpose:'GROUP_STUDY',submissionKey:randomUUID(),
      };
      assert.equal((await call('A-A','POST','/requests',write)).status,403);
      assert.equal((await approve('A-A',id)).status,409);
      assert.equal((await call('A-A','POST','/admin/requests/'+id+'/reject',{reason:'Invalid repeat'})).status,409);
      if(variant!=='approved')assert.equal((await cancel(id)).status,409);
      const [{post}]=await sql("SELECT fixture.take_snapshot('POST') AS post");
      assert.equal(pre,post);
      return {pre,post,adminSubmission:403,transition:409};
    });
  }
  for (const variant of ['pending','approved','cancelled','rejected']) {
    await run('TC-12',variant,'Owner cancellation is allowed before start for Pending/Approved only.',async()=>{
      const trials = ['pending','approved'].includes(variant) ?
        [['S-A','13:59:59',200],['S-A','14:00:00',409],['S-A','14:00:01',409]] : [['S-A','13:59:59',409]];
      if(variant==='approved')trials.push(['S-B','13:59:59',403]);
      const results=[];
      for(const [actor,time,expected] of trials){
        const {manifest,pre}=await seed('TC-12',variant);
        const id=manifest.aliases.Q.id;
        const old=await requestState(id);
        await sql('UPDATE test_support.clock SET fixed_at=$1 WHERE singleton',['2030-07-02T'+time+'+07:00']);
        const response=await call(actor,'POST','/requests/'+id+'/cancel');
        assert.equal(response.status,expected,JSON.stringify({actor,time,variant}));
        if(expected===200){
          assert.deepEqual(await requestState(id),{status:'Cancelled',events:old.events+1});
          assert.equal((await roomState(manifest.rooms.R02.id)).occupancy,0);
        }else{
          const [{post}]=await sql("SELECT fixture.take_snapshot('POST') AS post");
          assert.equal(pre,post);
        }
        results.push({actor,time,http:response.status});
      }
      return results;
    });
  }
  for (const variant of ['pending','approved']) {
    await run('TC-18',variant,'Rejection validates the trimmed reason and processes late Pending only.',async()=>{
      const trials = variant==='pending' ? [
        ['   ','13:59:59',422],['A','13:59:59',200],['A'.repeat(249),'13:59:59',200],
        ['A'.repeat(250),'13:59:59',200],['A'.repeat(251),'13:59:59',422],['A','14:00:01',200],
      ] : [['A','13:59:59',409]];
      const results=[];
      for(const [reason,time,expected] of trials){
        const {manifest,pre}=await seed('TC-18',variant);
        const id=manifest.aliases.Q.id;
        await sql('UPDATE test_support.clock SET fixed_at=$1 WHERE singleton',['2030-07-02T'+time+'+07:00']);
        const response=await call('A-A','POST','/admin/requests/'+id+'/reject',{reason});
        assert.equal(response.status,expected,JSON.stringify({length:reason.length,time,variant}));
        if(expected===200){
          assert.deepEqual(await requestState(id),{status:'Rejected',events:2});
          const data=await call('S-A','GET','/requests/'+id);
          assert.equal(data.status,200);
          assert.equal(data.data.history.at(-1).reason,reason.trim());
        }else{
          const [{post}]=await sql("SELECT fixture.take_snapshot('POST') AS post");
          assert.equal(pre,post);
        }
        results.push({length:reason.length,time,http:response.status});
      }
      return results;
    });
  }
  await run('TC-42', 'base', 'Adjacent intervals and a different room can be approved; true overlap cannot.', async () => {
    const results = [];
    for (const [code,time,durationMinutes,allowed] of [
      ['R02','08:30',30,true], ['R02','10:00',30,true],
      ['R02','09:30',60,false], ['R03','09:30',60,true],
    ]) {
      const { manifest, pre } = await seed('TC-42');
      const room = manifest.rooms[code].id;
      const submission = await call('S-A', 'POST', '/requests', {
        roomId: room, startAt: '2030-07-02T' + time + ':00+07:00', durationMinutes,
        groupSize: 3, purpose: 'GROUP_STUDY', submissionKey: randomUUID(),
      });
      if (allowed) {
        assert.equal(submission.status, 201);
        assert.equal((await approve('A-A', submission.data.id)).status, 200);
        assert.deepEqual(await requestState(submission.data.id), { status: 'Approved', events: 2 });
        assert.equal((await roomState(room)).occupancy, code === 'R02' ? 2 : 1);
      } else {
        assert.equal(submission.status, 409);
        const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
        assert.equal(post, pre);
      }
      results.push({ code, time, durationMinutes, http: submission.status, approved: allowed });
    }
    return results;
  });
  await run('TC-31', 'base', 'Owner and Administrator retrieve ordered, immutable booking history after room edits.', async () => {
    const { manifest } = await seed('TC-31');
    const room = manifest.rooms.R02.id;
    await sql("UPDATE test_support.clock SET fixed_at='2030-07-01 08:00:00+07' WHERE singleton");
    const submit = time => call('S-A', 'POST', '/requests', {
      roomId: room, startAt: '2030-07-02T' + time + ':00+07:00', durationMinutes: 60,
      groupSize: 4, purpose: 'GROUP_STUDY', submissionKey: randomUUID(),
    });
    const events = id => sql(`SELECT actor_id,occurred_at,previous_status,new_status,reason
      FROM public.booking_events WHERE request_id=$1 ORDER BY occurred_at,id`, [id]);
    async function verify(id, states, actorAliases) {
      const log = await events(id);
      assert.deepEqual(log.map(row => row.new_status), states);
      assert.deepEqual(log.map(row => row.previous_status), [null,...states.slice(0,-1)]);
      assert.deepEqual(log.map(row => row.actor_id), actorAliases.map(alias => manifest.accounts[alias].userId));
      for (const alias of ['S-A','A-A']) {
        const result = await call(alias, 'GET', '/requests/' + id);
        assert.equal(result.status, 200);
        assert.equal(result.data.history.length, states.length);
      }
      return log;
    }
    const first = await submit('14:00');
    assert.equal(first.status, 201);
    const a = first.data.id;
    const [created] = await verify(a, ['Pending'], ['S-A']);
    assert.equal((await approve('A-A', a)).status, 200);
    await verify(a, ['Pending','Approved'], ['S-A','A-A']);
    assert.equal((await cancel(a)).status, 200);
    const oldA = await verify(a, ['Pending','Approved','Cancelled'], ['S-A','A-A','S-A']);
    assert.deepEqual(oldA[0], created);
    const second = await submit('16:00');
    assert.equal(second.status, 201);
    const b = second.data.id;
    await verify(b, ['Pending'], ['S-A']);
    assert.equal((await call('A-A', 'POST', '/admin/requests/' + b + '/reject', { reason: 'PA4 regression' })).status, 200);
    const oldB = await verify(b, ['Pending','Rejected'], ['S-A','A-A']);
    assert.equal(oldB[1].reason, 'PA4 regression');
    assert.equal((await edit('A-A', room, { capacity: 5 })).status, 200);
    assert.deepEqual(await verify(a, ['Pending','Approved','Cancelled'], ['S-A','A-A','S-A']), oldA);
    assert.deepEqual(await verify(b, ['Pending','Rejected'], ['S-A','A-A']), oldB);
    return { first: oldA, second: oldB };
  });
  await run('TC-24', 'base', 'Maintenance validates cross-day intervals and trimmed reason limits.', async () => {
    const start = '2030-07-02T21:30:00+07:00';
    const end = '2030-07-03T07:00:00+07:00';
    const details = [];
    for (const [label,startAt,endAt,reason,expected] of [
      ['cross-day',start,end,' PA4 ',201],
      ['equal',start,start,'PA4',422],
      ['reversed',end,start,'PA4',422],
      ...[0,1,249,250,251].map(length => ['reason-'+length,start,end,'x'.repeat(length),length>=1 && length<=250 ? 201 : 422]),
    ]) {
      const { manifest, pre } = await seed('TC-24');
      const id = manifest.rooms.R02.id;
      const response = await call('A-A', 'POST', '/admin/rooms/' + id + '/maintenance', { startAt,endAt,reason });
      assert.equal(response.status, expected, label);
      if (expected === 201) {
        const [row] = await sql('SELECT start_at,end_at,reason,state FROM public.maintenance_blocks WHERE room_id=$1', [id]);
        assert.equal(row.start_at.toISOString(), new Date(start).toISOString());
        assert.equal(row.end_at.toISOString(), new Date(end).toISOString());
        assert.equal(row.reason, reason.trim());
        assert.equal(row.state, 'active');
        assert.equal((await roomState(id)).occupancy, 1);
      } else {
        const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
        assert.equal(pre, post, label);
      }
      details.push({ label, http: response.status });
    }
    return details;
  });
  await run('TC-10', 'api', 'Stored purpose codes, optional note and note length match the API contract.', async () => {
    const cases = [
      ...['GROUP_STUDY','PROJECT_DISCUSSION','ASSIGNMENT_WORK','ACADEMIC_RESEARCH','OTHER'].map(purpose => ({ purpose })),
      ...[undefined,'UNLISTED'].map(purpose => ({ purpose, refused:true })),
      ...['', 'x', 'x'.repeat(249), 'x'.repeat(250), 'x'.repeat(251)].map(note => ({ purpose:'OTHER', note, refused:note.length>250 })),
    ];
    const details = [];
    for (const { purpose,note,refused } of cases) {
      const { manifest, pre } = await seed('TC-10');
      const response = await call('S-A','POST','/requests',{
        roomId:manifest.rooms.R02.id, startAt:'2030-07-02T14:00:00+07:00',
        durationMinutes:60, groupSize:4, purpose,note, submissionKey:randomUUID(),
      });
      assert.equal(response.status, refused ? 422 : 201);
      if (refused) {
        const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
        assert.equal(pre,post);
      } else {
        const [saved] = await sql('SELECT purpose,note FROM public.booking_requests WHERE id=$1',[response.data.id]);
        assert.deepEqual(saved,{ purpose,note:note||null });
      }
      details.push({ purpose:purpose??'(missing)', noteLength:note?.length??null, http:response.status });
    }
    return details;
  });
  await run('TC-20', 'api', 'Room creation persists bounded fields and equipment, while invalid inputs leave no partial records.', async () => {
    const candidates = [
      ...[0,1,2,49,50,51,1.5,'abc'].map(capacity => ({ fields:{capacity}, http:[1,2,49,50].includes(capacity)?201:422 })),
      ...[0,1,2,79,80,81].map(length => ({ fields:{name:' '+ 'X'.repeat(length)+' '}, http:length>0&&length<=80?201:422 })),
      { fields:{ code:' r02 ' },http:409 },
      { fields:{ equipmentCodes:[] },http:201 },
      { fields:{ equipmentCodes:['WIFI','WHITEBOARD'] },http:201 },
      { fields:{ equipmentCodes:['UNKNOWN'] },http:422 },
      { fields:{ photoRef:'fixture-r02.jpg',description:'Room test' },http:201 },
      { fields:{ photoRef:'unknown.jpg' },http:422 },
    ];
    const results = [];
    for (const { fields,http } of candidates) {
      const { pre } = await seed('TC-20');
      const payload = { code:'R09',name:'PA4 room',capacity:6,...fields };
      const response = await call('A-A','POST','/admin/rooms',payload);
      assert.equal(response.status,http,JSON.stringify(fields));
      if (http===201) {
        const [saved] = await sql('SELECT code,name,capacity,state,photo_ref,description FROM public.rooms WHERE id=$1',[response.data.id]);
        assert.deepEqual(saved,{ code:'R09',name:payload.name.trim(),capacity:payload.capacity,state:'active',
          photo_ref:payload.photoRef??null,description:payload.description??null });
        const equipment = await sql('SELECT equipment_code FROM public.room_equipment WHERE room_id=$1 ORDER BY equipment_code',[response.data.id]);
        assert.deepEqual(equipment.map(row=>row.equipment_code),[...(payload.equipmentCodes??[])].sort());
      } else {
        const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
        assert.equal(pre,post);
      }
      results.push({ fields,http });
    }
    return results;
  });
  await run('TC-28', 'base', 'Room statuses and global counts honor maintenance boundaries; photo updates preserve or clear as requested.', async () => {
    const { manifest } = await seed('TC-28');
    const room = manifest.rooms.R02.id;
    const route = '/admin/rooms?q=R02&status=under_maintenance&pageSize=1';
    const [before, start, end] = ['09:59:59','10:00:00','11:00:00'];
    const results = [];
    for (const time of [before,start,end]) {
      await sql('UPDATE test_support.clock SET fixed_at=$1 WHERE singleton', ['2030-07-02T'+time+'+07:00']);
      const view = await call('A-A', 'GET', route);
      assert.equal(view.status, 200);
      assert.equal(view.data.total, time===start ? 1 : 0);
      assert.deepEqual(view.data.summary, { total: 3, active: time===start ? 1 : 2,
        underMaintenance: time===start ? 1 : 0, suspended: 1 });
      const r03 = await call('A-A', 'GET', '/admin/rooms?q=R03&status=suspended&pageSize=1');
      assert.equal(r03.status, 200);
      assert.equal(r03.data.items.length, 1);
      assert.equal(r03.data.items[0].id, manifest.rooms.R03.id);
      results.push({ time, summary: view.data.summary, filtered: view.data.total });
    }
    for (const [fields,photo] of [[{ capacity: 5 },'fixture-r02.jpg'],[{ photoRef:null },null],[{ photoRef:'fixture-r02.jpg' },'fixture-r02.jpg']]) {
      assert.equal((await edit('A-A',room,fields)).status, 200);
      const [{ photo_ref }] = await sql('SELECT photo_ref FROM public.rooms WHERE id=$1', [room]);
      assert.equal(photo_ref,photo);
    }
    return results;
  });

  await run('TC-16', 'base', '100 concurrent trials with exactly one approval, one occupancy and no loser event.', async () => {
    const trials = [];
    for (let i = 0; i < 100; i++) {
      const { manifest, pre } = await seed('TC-16');
      const [a, room] = refs(manifest);
      const b = manifest.aliases['P-B'].id;
      for (const id of [a,b]) assert.deepEqual(await requestState(id), { status: 'Pending', events: 1 });
      assert.equal((await roomState(room)).occupancy, 0);
      const results = await Promise.all([approve('A-A', a), approve('A-B', b)]);
      assert.deepEqual(codes(results).sort(), [200,409]);
      const aWon = results[0].status === 200;
      assert.equal(results[aWon ? 1 : 0].data.error.code, 'SCHEDULE_CONFLICT');
      assert.deepEqual(await requestState(aWon ? a : b), { status: 'Approved', events: 2 });
      assert.deepEqual(await requestState(aWon ? b : a), { status: 'Pending', events: 1 });
      assert.equal((await roomState(room)).occupancy, 1);
      trials.push({ trial: i + 1, pre, winner: aWon ? 'P-A' : 'P-B', http: codes(results) });
    }
    return { valid: trials.length, trials };
  });

  for (const id of ['TC-17','TC-22','TC-40']) {
    await run(id, 'base', 'Concurrent operations and both serial orders end in a valid committed state without stray events.', async () => {
      const trials = [];
      const scenarios = id === 'TC-40' ? ['cancel','suspend'] : [id === 'TC-17' ? 'maintenance' : 'capacity'];
      for (const scenario of scenarios) for (const mode of ['concurrent','first-first','second-first']) {
        const { manifest, pre } = await seed(id);
        const [request, room] = refs(manifest);
        const actions = [
          () => approve(scenario === 'capacity' ? 'A-B' : 'A-A', request),
          () => ({
            cancel: () => cancel(request),
            suspend: () => suspend(room),
            maintenance: () => maintenance(room),
            capacity: () => edit('A-A', room, { capacity: 3 }),
          })[scenario](),
        ];
        const [approval, change] = await executePair(actions, mode);
        const approved = approval.status === 200;
        assert.ok([200,409].includes(approval.status));
        if (mode !== 'concurrent') assert.equal(approved, mode === 'first-first');
        const r = await roomState(room);
        const booking = await requestState(request);
        if (scenario === 'cancel') {
          assert.equal(change.status, 200);
          assert.deepEqual(booking, { status: 'Cancelled', events: approved ? 3 : 2 });
          assert.equal(r.occupancy, 0);
        } else {
          assert.deepEqual(booking, { status: approved ? 'Approved' : 'Pending', events: approved ? 2 : 1 });
          if (scenario === 'maintenance') {
            assert.equal(r.occupancy, 1);
            assert.equal(r.blocks, approved ? 0 : 1);
            assert.equal(change.status, approved ? 409 : 201);
          }
          if (scenario === 'capacity') {
            assert.equal(r.capacity, approved ? 6 : 3);
            assert.equal(r.occupancy, approved ? 1 : 0);
            assert.equal(change.status, approved ? 409 : 200);
          }
          if (scenario === 'suspend') {
            assert.equal(change.status, 200);
            assert.equal(r.state, 'suspended');
            assert.equal(r.occupancy, approved ? 1 : 0);
          }
        }
        trials.push({ scenario, mode, pre, approval: approval.status, other: change.status, room: r, booking });
      }
      return trials;
    });
  }

  for (const operation of ['approve','room_update']) {
    await run('TC-30', operation, 'Injected write failure returns 500, PRE = POST, retry succeeds after clearing hook.', async () => {
      const { manifest, pre } = await seed('TC-30');
      const [request, room] = refs(manifest);
      const change = operation === 'approve' ? () => approve('A-A', request) :
        () => edit('A-A', room, { capacity: 5, equipmentCodes: ['WHITEBOARD','WIFI'] });
      await sql('INSERT INTO test_support.fault_hook(operation) VALUES($1)', [operation]);
      const failure = await change();
      assert.equal(failure.status, 500);
      assert.equal(failure.data.error.code, 'INTERNAL_ERROR');
      const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
      assert.equal(post, pre);
      assert.deepEqual(await sql("SELECT * FROM fixture.compare('PRE','POST')"), []);
      await sql('DELETE FROM test_support.fault_hook');
      assert.equal((await change()).status, 200);
      if (operation === 'approve') {
        assert.deepEqual(await requestState(request), { status: 'Approved', events: 2 });
        assert.equal((await roomState(room)).occupancy, 1);
      } else {
        assert.equal((await roomState(room)).capacity, 5);
        const equipment = await sql('SELECT equipment_code FROM public.room_equipment WHERE room_id=$1 ORDER BY equipment_code', [room]);
        assert.deepEqual(equipment.map(row => row.equipment_code), ['WHITEBOARD','WIFI']);
      }
      return { pre, post, response: 500, retry: 200, equal: true };
    });
  }
  if (process.env.PLAYWRIGHT_PACKAGE) await browserTests();
  }
} finally {
  const report = process.env.PA5_ADDITIONAL === '1'
    ? process.env.PA5_ADDITIONAL_CASES === 'TC-38,TC-39' ? 'pa4-final-matrix.json' :
      process.env.PA5_ADDITIONAL_CASES ? 'pa4-additional-rerun.json' : 'pa4-additional.json'
    : 'pa4-local-api.json';
  await writeFile(join(EVIDENCE_DIR, report), JSON.stringify(evidence, null, 2) + '\n');
  server.close();
  await once(server, 'close');
  await pool.end();
  await owner.end();
}
