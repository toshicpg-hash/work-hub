/* Synthetic fixtures only. Google requests are intercepted; no live credentials or mutations.
   v1.50.198 受付のあとで依頼元（区分も）・物件名・号室を直す。受け付けた本人の端末だけ・理由は選ぶ・直しの記録・確定後の印・追加工事の子・カレンダーの件名と説明 */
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
 const mk=extra=>({...defs,company:'CP',type:'vacant',stage:'new',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'201',tantou:'トシ',receivedAt:'2026-09-18T00:00:00.000Z',...extra});
 db.seq=403;
 db.cases=[mk({id:'U-0400',planDate:'2026-11-30',addIds:['U-0403'],gcal:{id:'ev-400',cal:'test-calendar',calName:'CPG HUB',date:'2026-11-30',when:'2026-11-30|'}}),
  mk({id:'U-0401',stage:'paid',jobNo:'90401',orderDate:'2026-09-20',handedDate:'2026-09-21',builtDate:'2026-09-30',client:'見本不動産',property:'見本コーポ',room:'102'}),
  mk({id:'U-0402',ro:true}),mk({id:'U-0403',parentId:'U-0400',property:'見本ハイツ/追加工事'})];
 for(const width of [400,360])await check('依頼元・物件名を直す'+width+'px',async()=>{
  const {p,c,errors,calls}=await context(width,db);
  await openCase(p,'U-0400');
  assert.equal(await p.locator('[data-caseidentity]').count(),0,'old button removed');
  assert.equal(await p.locator('[data-act=infoedit]').count(),2);
  await p.locator('[data-act=infoedit]').first().click();
  let t=await p.textContent('#main');assert.match(t,/直す理由（必ず選んでください）/);assert.match(t,/追加工事の案件が1件あります/);assert.match(t,/予定の件名・説明も直します/);
  assert.ok(await overflow(p)<=0,'overflow (form)');
  /* 変わっていない・理由なし・その他で書かない：保存しない */
  await p.selectOption('#d_infowhy','打ち間違い');await p.click('[data-act=infosave]');
  await p.fill('#d_infoprop','見本ハイツ東');await p.selectOption('#d_infowhy','');await p.click('[data-act=infosave]');
  await p.selectOption('#d_infowhy','その他');await p.click('[data-act=infosave]');
  assert.equal(await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0400').property),'見本ハイツ','not saved yet');
  /* 保存（ログインしていない）。追加工事も一緒に直す */
  await p.selectOption('#d_infokind','大家さん');await p.fill('#d_infoclient','見本オーナー');await p.fill('#d_inforoom','202');
  await p.fill('#d_infowhytext','見本の理由');
  p.once('dialog',d=>{assert.match(d.message(),/追加工事が1件/);assert.match(d.message(),/見本ハイツ東\/追加工事/);d.accept()});
  await p.click('[data-act=infosave]');
  let x=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0400'));
  assert.deepEqual([x.clientKind,x.client,x.property,x.room],['大家さん','見本オーナー','見本ハイツ東','202']);assert.equal(x.gcal.descPending,true);
  assert.equal(x.caseFix.length,1);assert.equal(x.caseFix[0].kind,'info');assert.equal(x.caseFix[0].closed,false);
  assert.equal(x.caseFix[0].text,'依頼元 見本管理（管理会社）→見本オーナー（大家さん）・物件 見本ハイツ→見本ハイツ東・号室 201→202・この端末（見本の理由）');
  const k=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0403'));assert.equal(k.property,'見本ハイツ東/追加工事');assert.equal(k.caseFix.length,1);assert.equal(k.client,'見本管理','child client kept');
  t=await p.textContent('#main');assert.match(t,/予定（件名・説明）は、次の同期で直します/);assert.match(t,/依頼元・物件名を変更/);assert.equal(calls.length,0);
  assert.ok(await overflow(p)<=0,'overflow');
  /* ログインして、次の同期の分を直す：件名と説明だけ */
  await p.evaluate(()=>{CA.G.token='t';CA.G.exp=Date.now()+3600e3});
  await p.evaluate(async()=>{await CA.caseDescCal(CA.db.cases.find(c=>c.id==='U-0400'))});
  const patch=calls.filter(q=>q.m==='PATCH');assert.equal(patch.length,1);assert.match(patch[0].u,/events\/ev-400$/);
  assert.deepEqual(Object.keys(patch[0].body).sort(),['description','summary']);assert.equal(patch[0].body.summary,'【空室見積】見本ハイツ東 202');assert.match(patch[0].body.description,/依頼元：見本オーナー（大家さん）/);
  /* 確定した月の案件（施工完了 9月）：引渡のあとでも直せて、「確定後の直し」 */
  await openCase(p,'U-0401');await p.locator('[data-act=infoedit]').first().click();assert.match(await p.textContent('#main'),/記録に「確定後の直し」と出ます/);
  await p.fill('#d_infoclient','見本不動産管理');await p.selectOption('#d_infowhy','依頼元の変更');await p.click('[data-act=infosave]');
  x=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0401'));assert.equal(x.client,'見本不動産管理');assert.equal(x.caseFix[0].closed,true);assert.match(x.caseFix[0].text,/^確定後の直し・依頼元 見本不動産（管理会社）→見本不動産管理（管理会社）・この端末（依頼元の変更）$/);
  assert.equal(x.stage,'paid');assert.equal(x.jobNo,'90401');
  /* 見るだけの記録には出さない */
  await openCase(p,'U-0402');assert.equal(await p.locator('[data-act=infoedit]').count(),0);
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
