/* Synthetic fixtures only. Google requests are intercepted; no live credentials or mutations.
   v1.50.197 受付のあとで担当を直す。受け付けた本人の端末だけ・理由は必ず・直しの記録と入金タブ・カレンダーの説明も直す */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.CA={get db(){return DB},ui,go,emptyDB,CASE_DEFAULTS,save,G,render,gRegister,caseDescCal};';
let server,browser,origin;
async function context(width,db){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.addInitScript(({db})=>{if(!localStorage.getItem('testSeed')){if(db)localStorage.setItem('workhub_proto_v1',JSON.stringify(db));localStorage.setItem('testSeed','1')}},{db});
 const errors=[],calls=[];
 await c.route('**/*',async r=>{
  const u=r.request().url(),m=r.request().method();
  if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});
  if(u.startsWith(origin+'/'))return r.continue();
  if(u.startsWith('https://www.googleapis.com/')){calls.push({u,m,body:r.request().postData()?JSON.parse(r.request().postData()):null});return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({htmlLink:'https://www.google.com/calendar/event?eid=x',items:[]})})}
  return r.fulfill({status:200,body:''});
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-11-24T03:00:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CA);
 await require('./scope-selection-helper').allPeople(p);
 return {c,p,errors,calls};
}
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row,details')].map(x=>x.scrollWidth-x.clientWidth))});
const openCase=(p,id)=>p.evaluate(id=>{CA.ui.caseId=id;CA.go('detail')},id);
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const seed=await context(400);const defs=await seed.p.evaluate(()=>CA.CASE_DEFAULTS());const db=await seed.p.evaluate(()=>CA.emptyDB());await seed.c.close();
 const mk=extra=>({...defs,company:'CP',type:'vacant',stage:'new',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'201',tantou:'トシ',receivedAt:'2026-11-18T00:00:00.000Z',...extra});
 db.seq=303;
 db.cases=[mk({id:'U-0300',planDate:'2026-11-30',gcal:{id:'ev-300',cal:'test-calendar',calName:'CPG HUB',date:'2026-11-30',when:'2026-11-30|'}}),mk({id:'U-0301'}),mk({id:'U-0302',ro:true}),mk({id:'U-0303',planDate:'2026-12-01',gcal:{id:'ev-303',cal:'test-calendar',calName:'CPG HUB',date:'2026-12-01',when:'2026-12-01|'}})];
 for(const width of [400,360])await check('担当を直す（理由は必ず・記録・カレンダー）'+width+'px',async()=>{
  const {p,c,errors,calls}=await context(width,db);
  await openCase(p,'U-0300');
  await p.click('[data-act=tantouedit]');
  let t=await p.textContent('#main');assert.match(t,/直す理由（必ず入れてください）/);assert.match(t,/Googleカレンダーの予定の説明の「担当」も直します/);
  assert.ok(await overflow(p)<=0,'overflow (form)');
  /* 担当を変えないで保存：何もしない */
  await p.fill('#d_tantouwhy','見本の理由');await p.click('[data-act=tantousave]');
  assert.equal(await p.evaluate(()=>(CA.db.cases.find(c=>c.id==='U-0300').caseFix||[]).length),0);
  /* 理由がないと保存しない */
  await p.selectOption('#d_tantou','黒木');await p.fill('#d_tantouwhy','');await p.click('[data-act=tantousave]');
  assert.equal(await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0300').tantou),'トシ','no save without reason');
  /* ログインしていない：担当と記録を保存し、カレンダーは次の同期で直す印 */
  await p.fill('#d_tantouwhy','受付のときに選びまちがえた');await p.click('[data-act=tantousave]');
  let x=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0300'));
  assert.equal(x.tantou,'黒木');assert.equal(x.gcal.descPending,true);assert.equal(x.gcal.id,'ev-300');
  assert.equal(x.caseFix.length,1);assert.equal(x.caseFix[0].kind,'tantou');assert.equal(x.caseFix[0].reason,'受付のときに選びまちがえた');
  assert.match(x.caseFix[0].text,/^担当 トシ→黒木・.*（受付のときに選びまちがえた）$/);
  t=await p.textContent('#main');assert.match(t,/Googleカレンダーの予定（件名・説明）は、次の同期で直します/);assert.match(t,/直しの記録 1件/);assert.match(t,/担当を変更/);
  assert.equal(calls.length,0);assert.ok(await overflow(p)<=0,'overflow');
  /* ログインしている：すぐ説明を直す（担当の行が新しい担当） */
  await p.evaluate(()=>{CA.G.token='t';CA.G.exp=Date.now()+3600e3});
  /* 社員の端末では、いまの担当が社長でなければ社長は選べない（v1.50.72 のまま） */
  await p.click('[data-act=tantouedit]');assert.equal(await p.locator('#d_tantou option[value="トシ"]').count(),0);await p.click('[data-act=tantouno]');
  await openCase(p,'U-0303');await p.click('[data-act=tantouedit]');await p.selectOption('#d_tantou','黒木');await p.fill('#d_tantouwhy','見本の直し');await p.click('[data-act=tantousave]');
  await p.waitForFunction(()=>!CA.db.cases.find(c=>c.id==='U-0303').gcal.descPending);
  const patch=calls.filter(q=>q.m==='PATCH');assert.equal(patch.length,1);assert.match(patch[0].u,/calendars\/test-calendar\/events\/ev-303$/);
  assert.deepEqual(Object.keys(patch[0].body).sort(),['description','summary']);assert.match(patch[0].body.description,/担当：黒木/);assert.match(patch[0].body.description,/受付番号：U-0303/);
  x=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0303'));assert.equal(x.caseFix.length,1);assert.equal(x.gcal.date,'2026-12-01','other calendar info kept');
  /* 次の同期で、残っている印（U-0300）を直す */
  await p.evaluate(async()=>{await CA.caseDescCal(CA.db.cases.find(c=>c.id==='U-0300'))});
  assert.equal(await p.evaluate(()=>!!CA.db.cases.find(c=>c.id==='U-0300').gcal.descPending),false);
  assert.match(calls.filter(q=>q.m==='PATCH').at(-1).u,/ev-300$/);
  /* カレンダーに入れていない案件：担当だけ */
  await openCase(p,'U-0301');await p.click('[data-act=tantouedit]');assert.doesNotMatch(await p.textContent('#main'),/予定の説明の「担当」/);
  await p.selectOption('#d_tantou','黒木');await p.fill('#d_tantouwhy','見本');await p.click('[data-act=tantousave]');
  assert.equal(await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0301').tantou),'黒木');assert.equal(calls.filter(q=>q.m==='PATCH').length,2,'no calendar call');
  /* ほかの人の記録（読むだけ）には「直す」を出さない */
  await openCase(p,'U-0302');assert.equal(await p.locator('[data-act=tantouedit]').count(),0);
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
