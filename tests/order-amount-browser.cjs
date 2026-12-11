/* Synthetic fixtures only. Google requests are intercepted; no live credentials or mutations.
   v1.50.202 受注のあとに受注額（先方の発注額）を別に入れる。見積額は残す。数字の受注額・請求額の初期値・記録シートの列・会社の数字の読み方 */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.CA={get db(){return DB},ui,go,emptyDB,CASE_DEFAULTS,save,G,render,roCase,numRowsToObjs,numCase,NUM_COLS,CASE_COLS};';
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
 const mk=extra=>({...defs,company:'AT',type:'vacant',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'101',tantou:'黒木',receivedAt:'2026-11-02T00:00:00.000Z',estAmount:100000,estSentDate:'2026-11-05',...extra});
 db.seq=703;db.cases=[mk({id:'U-0700',stage:'won',orderDate:'2026-11-10'}),mk({id:'U-0701',stage:'built',orderDate:'2026-11-12',handedDate:'2026-11-13',jobNo:'90701',builtDate:'2026-11-20',estAmount:50000,orderAmount:48000}),mk({id:'U-0702',stage:'quoted'}),mk({id:'U-0703',stage:'won',orderDate:'2026-11-11',ro:true})];
 for(const width of [400,360])await check('受注額（先方の発注額）を入れる・直す'+width+'px',async()=>{
  const {p,c,errors}=await context(width,db);
  await openCase(p,'U-0700');assert.equal(await p.locator('details.ordamt').count(),1);
  await p.evaluate(()=>{document.querySelector('details.ordamt').open=true});
  let t=await p.textContent('#main');assert.match(t,/受注額を入れる（先方の発注額が見積と違うとき）/);assert.match(t,/受注額（先方の発注額・税込・円）/);assert.match(t,/受注額は見積額 100,000円 で数えます/);
  assert.ok(await overflow(p)<=0,'overflow (form)');
  await p.fill('#d_ordamt','90000.5');await p.click('[data-act=ordamt]');assert.equal(await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0700').orderAmount),null,'decimal refused');
  await p.fill('#d_ordamt','90000');await p.click('[data-act=ordamt]');
  let x=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0700'));assert.equal(x.orderAmount,90000);assert.equal(x.estAmount,100000,'estimate kept');
  assert.equal(x.caseFix.at(-1).kind,'ordin');assert.match(x.caseFix.at(-1).text,/^受注額 なし→90,000円（見積 100,000円）・/);
  t=await p.textContent('#main');assert.match(t,/受注額90,000円（見積との差 −10,000円）/);assert.match(t,/受注額を入力/);
  /* 直すときは理由が必ず */
  await p.evaluate(()=>{document.querySelector('details.ordamt').open=true});await p.fill('#d_ordamt','95000');await p.click('[data-act=ordamt]');
  assert.equal(await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0700').orderAmount),90000,'no change without reason');
  await p.fill('#d_ordamtwhy','見本の理由');await p.click('[data-act=ordamt]');
  x=await p.evaluate(()=>CA.db.cases.find(c=>c.id==='U-0700'));assert.equal(x.orderAmount,95000);assert.equal(x.caseFix.at(-1).kind,'ordfix');assert.match(x.caseFix.at(-1).text,/^受注額 90,000円→95,000円（見積 100,000円）・.*（見本の理由）$/);
  assert.ok(await overflow(p)<=0,'overflow');
  /* 請求の初期値は受注額 */
  await openCase(p,'U-0701');assert.equal(await p.inputValue('#d_bamt'),'48000');assert.match(await p.textContent('#main'),/請求額の初期値は受注額です/);
  /* 受注前・見るだけの記録には出さない */
  await openCase(p,'U-0702');assert.equal(await p.locator('details.ordamt').count(),0);
  await openCase(p,'U-0703');assert.equal(await p.locator('details.ordamt').count(),0);
  /* 数字：受注額は入れた受注額で数える */
  await p.evaluate(()=>{CA.ui.statsPeriod='all';CA.go('stats')});t=await p.textContent('#main');
  assert.match(t,/受注額を入れた受注 2件：見積 150,000円 → 受注額 143,000円（差 −7,000円）/);
  assert.match(t,/受注額243,000円/,'won 100000(ro est)+95000+48000');
  assert.deepEqual(errors,[]);await c.close();
 });
 await check('記録シートの列・会社の数字の読み方',async()=>{
  const {p,c,errors}=await context(400);
  const r=await p.evaluate(()=>{const row={受付番号:'U-1',種類:'空室見積',段階キー:'won',受注日:'2026-11-10',見積額:'100000','受注額（入力）':'90000'};const a=CA.roCase(row,{s:{name:'x',sheetId:'s'}});const b=CA.roCase({...row,'受注額（入力）':''},{s:{name:'x',sheetId:'s'}});
   const old=CA.numRowsToObjs([CA.NUM_COLS,CA.NUM_COLS.map(()=>'')].map((r,i)=>i?r.map((_,j)=>j===8?'5000':'x'):r)),wide=CA.numRowsToObjs([[...CA.NUM_COLS,'受注額（入力）'],[...CA.NUM_COLS.map(()=>'x'),'4000']]),bad=CA.numRowsToObjs([['ちがう'],['x']]);
   return {a:a.orderAmount,b:b.orderAmount,last:CA.CASE_COLS.at(-1),old:old&&old.length,wide:wide&&wide[0]['受注額（入力）'],bad}});
  assert.equal(r.a,90000);assert.equal(r.b,null);assert.equal(r.last,'受注額（入力）');assert.equal(r.old,1,'old header still read');assert.equal(r.wide,'4000','extra column read by name');assert.equal(r.bad,null);
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
