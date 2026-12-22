import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const day = '2030-07-02';
const at = time => day + 'T' + time + (time.length === 5 ? ':00' : '') + '+07:00';
const studentDetail = id => '/pages/student/request-detail.html?id=' + id;
const adminDetail = id => '/pages/admin/request-detail.html?id=' + id;
const maintenancePage = '/pages/admin/availability-maintenance.html';
const availability = room => '/pages/student/room-availability.html?room=' + room + '&date=' + day;

export async function runAdditional({ run, seed, sql, call, approve, edit, requestState, roomState, origin, actors, evidenceDir }) {
  const selected = new Set((process.env.PA5_ADDITIONAL_CASES ?? '').split(',').filter(Boolean));
  const shouldRun = id => selected.size === 0 || selected.has(id);
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_PACKAGE).href);
  const browser = await chromium.launch({ channel: 'chrome' });
  async function browserCase(id, variant, expected, check) {
    if (!shouldRun(id)) return;
    const sessions = [];
    async function open(alias, manifest, path, clock = manifest.clock.utc) {
      const context = await browser.newContext({ timezoneId: 'Asia/Ho_Chi_Minh' });
      sessions.push(context);
      await context.addInitScript(({ origin, token, email }) => {
        window.ROOM4U_API_BASE_URL = origin;
        window.room4uTestToken = token;
        window.room4uTestEmail = email;
      }, { origin, token: actors[alias], email: manifest.accounts[alias].email });
      const page = await context.newPage();
      page.setDefaultTimeout(5500);
      await page.clock.setFixedTime(new Date(clock));
      page.on('dialog', dialog => dialog.dismiss());
      await page.goto(origin + path);
      return page;
    }
    const screenshot = async (page, suffix) => {
      const name = id + '-' + suffix + '.png';
      await page.screenshot({ path: join(evidenceDir, name) });
      return name;
    };
    await run(id, variant, expected, async () => {
      try {
        return await check(open, screenshot);
      } catch (error) {
        const page = sessions.at(-1)?.pages().at(-1);
        if (page && !page.isClosed()) {
          const name = await screenshot(page, variant + '-failure').catch(() => null);
          if (name) error.message += '\nScreenshot: ' + name;
        }
        throw error;
      } finally {
        await Promise.all(sessions.map(context => context.close()));
      }
    });
  }

  async function postSnapshot(pre) {
    const [{ post }] = await sql("SELECT fixture.take_snapshot('POST') AS post");
    assert.equal(post, pre);
    return post;
  }
  const schedule = id => call('S-A', 'GET', '/rooms/' + id + '/schedule?date=' + day);
  const snapshot = async () => (await sql('SELECT fixture.hash(fixture.snapshot()) AS hash'))[0].hash;
  const setDecision = time => sql('UPDATE test_support.clock SET fixed_at=$1 WHERE singleton', [at(time)]);
  const createBlock = (id, start, end) => call('A-A','POST','/admin/rooms/'+id+'/maintenance',{
    startAt:at(start),endAt:at(end),reason:'AC maintenance',
  });
  const removeBlock = id => call('A-A','POST','/admin/maintenance/'+id+'/remove');
  const adminCancel = (id, reason) => call('A-A','POST','/requests/'+id+'/cancel',{reason});
  const makeBooking = (roomId, start='14:00',durationMinutes=60,groupSize=4) => ({
    roomId, startAt:at(start),durationMinutes,groupSize,purpose:'GROUP_STUDY',submissionKey:randomUUID(),
  });
  const submit = (actor,room,start,duration,size) => call(actor,'POST','/requests',makeBooking(room,start,duration,size));
  const sameSlot = (item,start,end) => +new Date(item.startAt)===+new Date(at(start)) && +new Date(item.endAt)===+new Date(at(end));
  const responseFor = (page, method, path) => page.waitForResponse(response =>
    response.request().method()===method && new URL(response.url()).pathname==='/api/v1'+path);
  async function selectBooking(page, start='14:00', duration='60', size='4') {
    await page.locator('.schedule-slot.is-free').first().click();
    await page.locator('#sendBookingRequest').click();
    await page.locator('#s03Participants').fill(size);
    await page.locator('#s03Start').selectOption(start);
    await page.locator('#s03Duration').selectOption(duration);
    await page.locator('#s03Purpose').selectOption('GROUP_STUDY');
  }
  async function submitInBrowser(page) {
    await page.locator('#s03Form button[type=submit]').click();
    const submitted=responseFor(page,'POST','/requests');
    await page.locator('#s03ConfirmSubmit').click();
    return submitted;
  }
  async function s08(page) {
    await page.locator('[data-tab="maintenance"]').click();
    await page.locator('#maintenanceList').waitFor();
  }
  async function createInBrowser(page,id,start,end) {
    await page.locator('[data-tab="usage"]').click();
    await page.locator('#createMaintenance').click();
    await page.locator('#maintenanceRoom').selectOption(id);
    await page.locator('#maintenanceStartDate').fill(day);
    await page.locator('#maintenanceEndDate').fill(day);
    await page.locator('#maintenanceStartTime').fill(start);
    await page.locator('#maintenanceEndTime').fill(end);
    await page.locator('#maintenanceReason').fill('AC maintenance');
    const posted=responseFor(page,'POST','/admin/rooms/'+id+'/maintenance');
    await page.locator('#maintenanceForm button[type=submit]').click();
    return posted;
  }

  try {
    if (shouldRun('TC-02')) await run('TC-02','local-api','Protect reads and commands from missing, invalid, wrong-role and nonowner test identities.',async()=>{
      const {manifest,pre}=await seed('TC-02');
      const id=manifest.aliases['REQ-B'].id;
      const room=manifest.rooms.R02.id;
      const observations=[];
      for(const [label,headers] of [['missing',{}],['invalid',{Authorization:'Bearer invalid-test-token'}]]){
        const res=await fetch(origin+'/api/v1/requests/'+id,{headers});
        const body=await res.json();
        assert.equal(res.status,401);
        assert.ok(body.error && !body.roomId && !body.history);
        observations.push({label,http:res.status});
      }
      const denied=[
        ['S-A','GET','/requests/'+id],['S-A','POST','/requests/'+id+'/cancel'],
        ['S-A','GET','/admin/requests'],['S-A','GET','/admin/rooms'],
        ['S-A','POST','/admin/requests/'+id+'/approve'],
        ['S-A','PATCH','/admin/rooms/'+room,{capacity:5}],
        ['S-A','POST','/admin/rooms/'+room+'/suspend'],
        ['A-A','POST','/requests',makeBooking(room)],
      ];
      for(const [actor,method,route,payload] of denied){
        const res=await call(actor,method,route,payload);
        assert.equal(res.status,403,method+' '+route);
        assert.ok(res.data.error && !res.data.history && !res.data.ownerId);
        observations.push({actor,method,route,http:res.status});
      }
      assert.equal((await call('S-B','GET','/requests/'+id)).status,200);
      assert.equal((await call('A-A','GET','/admin/requests')).status,200);
      assert.equal((await call('S-A','GET','/requests/mine')).data.total,0);
      const post=await postSnapshot(pre);
      return {observations,controls:[200,200],pre,post,scope:'Synthetic identity verifier; real token expiry/browser expiry was not exercised.'};
    });

    await browserCase('TC-11','base','Student sees only own lifecycle records, reasons and ordered events.',async(open,shot)=>{
      const {manifest}=await seed('TC-11');
      const all=Object.entries(manifest.aliases).filter(([alias])=>alias.startsWith('S-A-'));
      const other=manifest.aliases['S-B-PENDING'].id;
      const mine=await call('S-A','GET','/requests/mine');
      assert.equal(mine.status,200);
      assert.deepEqual(new Set(mine.data.items.map(x=>x.id)),new Set(all.map(([,x])=>x.id)));
      const list=await open('S-A',manifest,'/pages/student/my-requests.html');
      await list.locator('.view-request-button').first().waitFor();
      assert.equal(await list.locator('a[href$="'+other+'"]').count(),0);
      const history=await open('S-A',manifest,'/pages/student/history.html');
      await history.locator('#historyTableBody tr').first().waitFor();
      assert.equal(await history.locator('a[href$="'+other+'"]').count(),0);
      const reviewed=[];
      const screenshots=[];
      for(const [alias,{id}] of all){
        const detail=await call('S-A','GET','/requests/'+id);
        assert.equal(detail.status,200);
        const item=detail.data;
        const expected=alias.split('-').at(-1);
        assert.equal(item.status.toUpperCase(),expected);
        assert.ok(item.history.every((event,i,a)=>i===0||+new Date(event.occurredAt)>=+new Date(a[i-1].occurredAt)));
        assert.equal(item.history.at(-1).newStatus,item.status);
        const tab=await open('S-A',manifest,studentDetail(id));
        await tab.waitForFunction(()=>document.querySelector('#detailPurposeShort')?.textContent.trim()!=='—');
        await tab.waitForFunction(()=>/R02/.test(document.querySelector('#detailRoomName')?.textContent??''));
        assert.match(await tab.locator('#detailTime').innerText(),/\d{2}:\d{2}/);
        assert.match(await tab.locator('#detailPeople').innerText(),new RegExp(String(item.groupSize)));
        if(['REJECTED','CANCELLED'].includes(expected)){
          assert.equal(await tab.locator('#rejectionReasonText').innerText(),item.history.at(-1).reason);
          screenshots.push(await shot(tab,expected.toLowerCase()));
        }
        reviewed.push({status:item.status,eventCount:item.history.length});
      }
      return {ownCount:all.length,otherExcluded:true,reviewed,screenshots};
    });

    await browserCase('TC-19','base','Admin cancellation checks dismissal, reason limits and start boundary; retains the other booking.',async(open,shot)=>{
      const {manifest,pre}=await seed('TC-19');
      const id=manifest.aliases['B-A'].id;
      const room=manifest.rooms.R02.id;
      const page=await open('A-A',manifest,adminDetail(id));
      await page.locator('#cancelBooking').click();
      await page.locator('#keepBooking').click();
      await postSnapshot(pre);
      await page.locator('#cancelBooking').click();
      await page.locator('#cancelBookingReason').fill('Room unavailable');
      const posted=responseFor(page,'POST','/requests/'+id+'/cancel');
      await page.locator('#confirmCancelBooking').click();
      assert.equal((await posted).status(),200);
      assert.deepEqual(await requestState(id),{status:'Cancelled',events:3});
      const intervals=(await schedule(room)).data.intervals;
      assert.equal(intervals.length,1);
      assert.ok(sameSlot(intervals[0],'15:00','16:00'));
      await page.waitForFunction(()=>/hủy/i.test(document.querySelector('#requestStatus')?.textContent??''));
      const screenshot=await shot(page,'admin-cancel');
      const trials=[];
      for(const [time,reason,expected] of [
        ['13:59:59','   ',422],['13:59:59','A',200],['13:59:59','A'.repeat(250),200],['13:59:59','A'.repeat(251),422],
        ['14:00:00','Room unavailable',409],['14:00:01','Room unavailable',409],
      ]){
        const run=await seed('TC-19');
        const first=run.manifest.aliases['B-A'].id;
        const second=run.manifest.aliases['B-B'].id;
        await setDecision(time);
        const result=await adminCancel(first,reason);
        assert.equal(result.status,expected);
        if(expected===200){
          assert.deepEqual(await requestState(first),{status:'Cancelled',events:3});
          const detail=await call('S-A','GET','/requests/'+first);
          assert.equal(detail.data.history.at(-1).reason,reason);
          assert.equal((await roomState(run.manifest.rooms.R02.id)).occupancy,1);
        }else await postSnapshot(run.pre);
        assert.deepEqual(await requestState(second),{status:'Approved',events:2});
        trials.push({time,reasonLength:reason.length,http:expected});
      }
      return {dismissedWithoutChange:true,onlyReleased:'14:00–15:00',trials,screenshot};
    });

    for(const variant of ['M1','M2','M3','M4']){
      await browserCase('TC-26',variant,'Only successful removal releases the target; history and neighbouring commitments remain.',async(open,shot)=>{
        const {manifest,pre}=await seed('TC-26',variant);
        const id=manifest.aliases['M-A'].id;
        const room=manifest.rooms.R02.id;
        const admin=await open('A-A',manifest,maintenancePage);
        await s08(admin);
        const button=admin.locator('[data-remove-maintenance="'+id+'"]');
        await button.waitFor();
        const attempts=[];
        if(variant==='M1'||variant==='M2'){
          await button.click();
          const dialog=admin.locator('#maintenanceRemoveConfirmDialog[open]');
          if(variant==='M2'){
            await dialog.locator('.s08-remove-cancel').click();
            await postSnapshot(pre);
          }else{
            const response=responseFor(admin,'POST','/admin/maintenance/'+id+'/remove');
            await dialog.locator('[data-remove-confirm]').click();
            assert.equal((await response).status(),200);
            const [{state,removed_at}]=await sql('SELECT state,removed_at FROM public.maintenance_blocks WHERE id=$1',[id]);
            assert.equal(state,'removed');
            assert.ok(removed_at);
            const removed=await snapshot();
            assert.equal((await removeBlock(id)).status,409);
            assert.equal(await snapshot(),removed);
            await button.locator('..').locator('..').locator('..').getByText('Đã gỡ',{exact:true}).waitFor();
          }
        }else{
          assert.equal(await button.isDisabled(),true);
          const times=variant==='M4'?['10:00:00','10:00:01']:['09:59:59'];
          for(const time of times){
            await setDecision(time);
            assert.equal((await removeBlock(id)).status,409);
            await postSnapshot(pre);
            attempts.push({time,http:409});
          }
        }
        const intervals=(await schedule(room)).data.intervals;
        assert.equal(intervals.some(x=>sameSlot(x,'10:00','11:00')),variant==='M2'||variant==='M4');
        assert.ok(intervals.some(x=>sameSlot(x,'11:00','12:00')));
        assert.ok(intervals.some(x=>sameSlot(x,'12:00','13:00')));
        return {variant,attempts,retainedIntervals:intervals.length,screenshot:await shot(admin,variant)};
      });
    }

    for(const [variant,roomCode,start,end] of [
      ['C3','R02','10:00','11:30'],['C4','R02','12:00','12:30'],['C5','R02','10:30','12:30'],
      ['started','R02','10:30','11:30'],['AC17','R03','10:00','12:00'],
    ]){
      await browserCase('TC-25',variant,'Resolve the exact reported conflict without a partial booking or maintenance change.',async(open,shot)=>{
        const {manifest,pre}=await seed('TC-25',variant);
        const room=manifest.rooms[roomCode].id;
        const old=manifest.aliases['B-A'].id;
        const admin=await open('A-A',manifest,maintenancePage);
        await s08(admin);
        const response=await createInBrowser(admin,room,start,end);
        assert.equal(response.status(),409);
        const {error}=await response.json();
        assert.equal(error.code,'SCHEDULE_CONFLICT');
        assert.ok(error.requestId);
        assert.equal(error.conflicts.length,1);
        const hit=error.conflicts[0];
        assert.equal(hit.kind,variant==='C4'?'maintenance_block':'approved_booking');
        assert.equal(variant==='C4'?hit.maintenanceBlockId:hit.bookingRequestId,variant==='C4'?manifest.aliases['M-B'].id:old);
        assert.ok(sameSlot(hit,variant==='C4'?'12:00':'10:00',variant==='C4'?'13:00':'11:00'));
        await postSnapshot(pre);
        const feedback=admin.locator('#maintenanceFormError');
        await admin.waitForFunction(()=>/xung đột|trùng/i.test(document.querySelector('#maintenanceFormError')?.innerText??''));
        const screenshot=await shot(admin,variant);
        const actions=[];
        const feedbackText=await feedback.innerText();
        if(variant==='started'){
          assert.equal((await adminCancel(old,'Room unavailable')).status,409);
          await postSnapshot(pre);
          actions.push('started booking cannot be cancelled');
        }
        if(variant==='C3'||variant==='AC17'){
          if(variant==='C3'){
            const link=admin.locator('a[href*="request-detail.html"]').filter({visible:true}).first();
            await link.waitFor();
            assert.ok((await link.getAttribute('href')).includes(old));
          }
          assert.equal((await adminCancel(old,'Room unavailable')).status,200);
          const replacement=await createBlock(room,start,end);
          assert.equal(replacement.status,201);
          actions.push('explicit cancellation then maintenance success');
          if(variant==='AC17'){
            const after=await snapshot();
            assert.equal((await submit('S-B',room,'10:00',120,3)).status,409);
            const pending=manifest.aliases['P-C'].id;
            assert.equal((await approve('A-A',pending)).status,409);
            assert.deepEqual(await requestState(pending),{status:'Pending',events:1});
            assert.equal(await snapshot(),after);
            actions.push('new submission and approval remain blocked');
          }
        }
        return {variant,http:response.status(),conflict:hit.kind,actions,feedbackText,
          presentedMaintenanceId:variant==='C4'?feedbackText.includes(hit.maintenanceBlockId):null,screenshot};
      });
    }

    for(const variant of ['capacity','maintenance']){
      await browserCase('TC-27',variant,'Stale Student and Admin views cannot bypass committed room changes.',async(open,shot)=>{
        const {manifest}=await seed('TC-27',variant);
        const id=manifest.aliases['P-A'].id;
        const room=manifest.rooms.R02.id;
        const student=await open('S-A',manifest,availability(room));
        await selectBooking(student);
        await student.locator('#s03Form button[type=submit]').click();
        await student.locator('#s03ConfirmDialog[open]').waitFor();
        const admin=await open('A-A',manifest,adminDetail(id));
        await admin.locator('#approveRequest').click();
        let block;
        if(variant==='capacity'){
          assert.equal((await edit('A-A',room,{capacity:3})).status,200);
          const search=await call('S-A','GET','/rooms?date='+day+'&groupSize=4');
          assert.equal(search.status,200);
          assert.ok(search.data.items.every(x=>x.id!==room));
        }else{
          const blocked=await createBlock(room,'14:00','15:00');
          assert.equal(blocked.status,201);
          block=blocked.data.id;
          assert.ok((await schedule(room)).data.intervals.some(x=>sameSlot(x,'14:00','15:00')));
        }
        const before=await snapshot();
        const booking=responseFor(student,'POST','/requests');
        await student.locator('#s03ConfirmSubmit').click();
        assert.equal((await booking).status(),variant==='capacity'?422:409);
        const approval=responseFor(admin,'POST','/admin/requests/'+id+'/approve');
        await admin.locator('#confirmApproval').click();
        assert.equal((await approval).status(),409);
        assert.deepEqual(await requestState(id),{status:'Pending',events:1});
        assert.equal(await snapshot(),before);
        const screenshot=await shot(student,variant);
        if(block){
          assert.equal((await removeBlock(block)).status,200);
          assert.ok((await schedule(room)).data.intervals.every(x=>!sameSlot(x,'14:00','15:00')));
          assert.equal((await submit('S-A',room,'14:00')).status,201);
          assert.equal((await approve('A-A',id)).status,200);
        }
        return {variant,staleSubmission:variant==='capacity'?422:409,staleApproval:409,screenshot};
      });
    }

    await browserCase('TC-33','axe-and-keyboard','Measure contrast and keyboard activation across the PA4 application screens.',async(open,shot)=>{
      const {manifest}=await seed('TC-33');
      const room=manifest.rooms.R02.id;
      const pending=manifest.aliases['P-A'].id;
      const own=Object.values(manifest.aliases).find(x=>x.kind==='booking_request'&&x.id!==pending)?.id;
      assert.ok(own);
      const axePath=join(dirname(process.env.PLAYWRIGHT_PACKAGE),'..','axe-core','axe.min.js');
      async function keyboardActivate(tab,selector){
        const element=tab.locator(selector).first();
        await element.waitFor();
        let focused=false;
        for(let n=0;n<95;n++){
          await tab.keyboard.press('Tab');
          focused=await element.evaluate(el=>el===document.activeElement);
          if(focused)break;
        }
        assert.ok(focused,'Tab could not reach '+selector);
        await tab.keyboard.press('Enter');
      }
      const outcomes=[];
      const login=await open('S-A',manifest,'/index.html');
      await keyboardActivate(login,'#togglePassword');
      await login.waitForFunction(()=>document.querySelector('#password')?.type==='text');
      const search=await open('S-A',manifest,'/pages/student/room-search.html');
      await keyboardActivate(search,'#roomSearchForm button[type=submit]');
      const booking=await open('S-A',manifest,availability(room));
      await keyboardActivate(booking,'.schedule-slot.is-free');
      await keyboardActivate(booking,'#sendBookingRequest');
      await booking.locator('#s03BookingDialog[open]').waitFor();
      await booking.keyboard.press('Escape');
      await booking.locator('#s03BookingDialog').waitFor({state:'hidden'});
      const owner=await open('S-A',manifest,studentDetail(own));
      await keyboardActivate(owner,'#cancelRequestButton');
      await owner.locator('#cancelConfirmDialog[open]').waitFor();
      const admin=await open('A-A',manifest,adminDetail(pending));
      await keyboardActivate(admin,'#approveRequest');
      await admin.locator('#approvalDialog[open]').waitFor();
      for(const [screen,tab] of [
        ['S01',login],['S02',search],['S03',booking],['S04',owner],
        ['S05',await open('A-A',manifest,'/pages/admin/request-management.html')],['S06',admin],
        ['S07',await open('A-A',manifest,'/pages/admin/room-management.html')],['S08',await open('A-A',manifest,maintenancePage)],
      ]){
        await tab.addScriptTag({path:axePath});
        const result=await tab.evaluate(()=>axe.run({runOnly:{type:'rule',values:['label','color-contrast','button-name']}}));
        outcomes.push({screen,issues:result.violations.map(r=>({rule:r.id,nodes:r.nodes.map(n=>n.target.join(' '))})),
          needsReview:result.incomplete.map(r=>r.id)});
      }
      const screenshot=await shot(admin,'keyboard-approval');
      return {keyboardActivation:['password toggle','search','booking dialog','owner cancellation dialog','approval dialog'],
        scope:'Keyboard activation samples and automated WCAG checks; typing through end-to-end sign-in and measuring all focus indicators were not performed.',
        outcomes,screenshot};
    });

    await browserCase('TC-38','base','Vietnamese labels and correct ICT conversion on core Student and Admin pages.',async(open,shot)=>{
      const {manifest}=await seed('TC-38');
      const id=manifest.aliases['P-A'].id;
      const room=manifest.rooms.R02.id;
      const edge='2030-07-02T17:00:00Z';
      const midnight=await call('A-A','POST','/admin/rooms/'+manifest.rooms.R04.id+'/maintenance',{
        startAt:edge,endAt:'2030-07-02T18:00:00Z',reason:'PA4 midnight local time',
      });
      assert.equal(midnight.status,201);
      const checked=[];
      const inventory=[];
      for(const [screen,actor,path,selector,label] of [
        ['S01','S-A','/index.html','#loginForm',/Đăng nhập/],
        ['S02','S-A','/pages/student/room-search.html','main',/Tìm phòng/],
        ['S03','S-A',availability(room),'main',/Lịch|đặt phòng/i],
        ['S04','S-A',studentDetail(id),'main',/Chi tiết|Mục đích/i],
        ['S05','A-A','/pages/admin/request-management.html','main',/Yêu cầu|Chờ duyệt/i],
        ['S06','A-A',adminDetail(id),'main',/Chi tiết yêu cầu/],
        ['S07','A-A','/pages/admin/room-management.html','main',/Quản lý phòng/],
        ['S08','A-A',maintenancePage,'main',/Lịch bảo trì/],
      ]){
        const page=await open(actor,manifest,path);
        assert.match(await page.locator(selector).innerText(),label);
        assert.match(await page.locator('html').getAttribute('lang'),/^vi/i);
        const labels=await page.locator(selector).evaluate(root=>{
          const nodes=root.querySelectorAll('h1,h2,h3,button,label,[role="status"],[role="alert"],th');
          const entries=[...nodes].filter(node=>node.getClientRects().length>0 && !node.closest('[hidden]'))
            .map(node=>node.innerText.trim()).filter(text=>text && /[A-Za-zÀ-ỹ]/.test(text));
          return [...new Set(entries)];
        });
        assert.ok(labels.length>=2,screen+' lacks visible application labels');
        inventory.push({screen,labels});
        if(screen==='S04'||screen==='S06'){
          await page.waitForFunction(sel=>document.querySelector(sel)?.textContent.includes('14:00'),screen==='S04'?'#detailTime':'#usageTime');
          const date=await page.locator(screen==='S04'?'#detailDate':'#usageTime').innerText();
          assert.match(date,/02\/07|2\/7|2 tháng 7/i);
          assert.match(await page.locator('header').innerText(),/Asia\/Ho_Chi_Minh.*UTC\+07:00/);
        }
        checked.push(screen);
      }
      const maintenance=await open('A-A',manifest,maintenancePage);
      await s08(maintenance);
      const row=maintenance.locator('#maintenanceList tr').filter({hasText:'PA4 midnight local time'});
      await row.waitFor();
      assert.match(await row.innerText(),/00:00\s*[–-]\s*01:00/);
      assert.match(await row.innerText(),/(?:03\/07|3\/7|3 tháng 7)/);
      return {sampledScreens:checked,inventory,utc:edge,ict:'2030-07-03 00:00',
        scope:'Rendered visible Vietnamese labels, headings, controls and status text inventoried on S01–S08; detail date/time and midnight conversion verified.',
        screenshot:await shot(maintenance,'midnight')};
    });

    await browserCase('TC-39','local-matrix','Corrective feedback preserves form values and DB state across negative input scenarios.',async(open,shot)=>{
      const results=[];
      const screenshots=[];
      for(const [id,expected,start,size] of [['TC-08','end','19:30','4'],['TC-09','participants','14:00','7']]){
        const {manifest,pre}=await seed(id);
        const page=await open('S-A',manifest,availability(manifest.rooms.R02.id));
        await selectBooking(page,start,'60',size);
        await page.locator('#s03Note').fill('PA5 retained note');
        await page.locator('#s03Form button[type=submit]').click();
        const error=await page.locator('[data-error="'+expected+'"]').innerText();
        assert.ok(error.trim());
        assert.equal(await page.locator('#s03Note').inputValue(),'PA5 retained note');
        assert.equal(await page.locator('#s03Start').inputValue(),start);
        assert.equal(await page.locator('#s03Duration').inputValue(),'60');
        assert.equal(await page.locator('#s03Purpose').inputValue(),'GROUP_STUDY');
        assert.equal(await page.locator('#s03ConfirmDialog').isVisible(),false);
        await postSnapshot(pre);
        screenshots.push(await shot(page,expected));
        results.push({id,field:expected,feedback:error});
      }
      const roomFixture=await seed('TC-20');
      const admin=await open('A-A',roomFixture.manifest,'/pages/admin/room-management.html');
      await admin.locator('#addRoomButton').click();
      await admin.locator('#formRoomCode').fill('R02');
      await admin.locator('#formRoomName').fill('PA5 retained name');
      await admin.locator('#formCapacity').fill('6');
      await admin.locator('#roomForm button[type=submit]').click();
      await admin.waitForFunction(()=>Boolean(document.querySelector('#roomFormError')?.textContent.trim()));
      assert.equal(await admin.locator('#formRoomName').inputValue(),'PA5 retained name');
      await postSnapshot(roomFixture.pre);
      screenshots.push(await shot(admin,'duplicate'));
      for(const [id,variant] of [['TC-15','A2-api'],['TC-15','A3'],['TC-15','A5'],['TC-15','A6'],['TC-15','A7']]){
        const {manifest,pre}=await seed(id,variant);
        const response=await approve('A-A',manifest.aliases['P-A'].id);
        assert.equal(response.status,409);
        await postSnapshot(pre);
        results.push({id,variant,http:409,code:response.data.error.code});
      }
      const invalidWrites=[
        ['TC-09','duration not allowed',({room})=>call('S-A','POST','/requests',makeBooking(room,'14:00',45,4)),422],
        ['TC-09','room missing',({room})=>call('S-A','POST','/requests',{...makeBooking(room),roomId:undefined}),422],
        ['TC-09','room unavailable id',()=>call('S-A','POST','/requests',makeBooking(randomUUID())),404],
        ['TC-24','inverted maintenance interval',({room})=>createBlock(room,'15:00','14:00'),422],
        ['TC-24','maintenance reason too long',({room})=>call('A-A','POST','/admin/rooms/'+room+'/maintenance',{
          startAt:at('14:00'),endAt:at('15:00'),reason:'R'.repeat(251),
        }),422],
        ['TC-21','capacity below booking size',({room})=>edit('A-A',room,{capacity:3}),409],
        ['TC-23','booking during maintenance',({room})=>submit('S-A',room,'10:00'),409],
      ];
      for(const [id,label,attempt,expected] of invalidWrites){
        const {manifest}=await seed(id);
        const room=manifest.rooms.R02.id;
        const before=await snapshot();
        const response=await attempt({room});
        assert.equal(response.status,expected,label);
        assert.ok(response.data.error.message,label);
        assert.equal(await snapshot(),before,label);
        results.push({id,label,http:expected,code:response.data.error.code});
      }
      const suspendedFixture=await seed('TC-23');
      const suspendedRoom=suspendedFixture.manifest.rooms.R02.id;
      assert.equal((await call('A-A','POST','/admin/rooms/'+suspendedRoom+'/suspend')).status,200);
      const suspendedPre=await snapshot();
      const forbidden=await submit('S-A',suspendedRoom,'15:00');
      assert.equal(forbidden.status,409);
      assert.equal(forbidden.data.error.code,'ROOM_SUSPENDED');
      assert.equal(await snapshot(),suspendedPre);
      results.push({id:'TC-23',label:'booking while suspended',http:409,code:forbidden.data.error.code});
      const control=await seed('TC-42');
      const controlRoom=control.manifest.rooms.R02.id;
      const accepted=await submit('S-A',controlRoom,'10:00',30,4);
      assert.equal(accepted.status,201);
      assert.deepEqual(await requestState(accepted.data.id),{status:'Pending',events:1});
      assert.equal((await roomState(controlRoom)).occupancy,1);
      return {results,screenshots,control:'Touching interval accepted as Pending without new occupancy.',
        scope:'Separate reset for listed negative input scenarios and a positive control; detailed rule matrices are in TC-07/08/09/18/19/20/24/29/42.'};
    });
  } finally {
    await browser.close();
  }
}
