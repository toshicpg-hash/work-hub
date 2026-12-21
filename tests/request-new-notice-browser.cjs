/* v1.50.216 自分あてに新しいタスクリクエストが届いたら、ホームのいちばん上に案内を出す。押すと指示一覧で「新」。
   Synthetic fixtures only (fictional names, example.com). No Google requests; nothing is written to real data. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.RN={get db(){return DB},ui,go,render,save,roBuild};';
const TODAY='2026-10-30';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function page(width,setup){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();
  if(u===origin+'/'||u===origin+'/index.html'){const s=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();');return r.fulfill({contentType:'text/html',body:s})}
  if(u.startsWith(origin+'/'))return r.continue();
  return r.fulfill({status:200,body:''})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.install({time:new Date(TODAY+'T00:30:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.RN);
 await p.evaluate(setup);await require('./scope-selection-helper').allPeople(p);
 return {c,p,errors};
}
/* 前の日に届いたもの1件（見たことにする）と、今日届いたもの1件（新） */
const staffSetup=()=>{const D=RN.db;D.settings.rcpt.name='見本 一郎';D.settings.data.sheetId='sheetMine000000000000000001';
 D.todos=[{id:'I-20261020-aaaaaa',order:true,title:'前に届いたリクエスト（テスト）',due:'2026-11-20',orderedAt:'2026-10-20',tantou:'見本 一郎',done:false},
  {id:'I-20261030-bbbbbb',order:true,title:'今日届いた会議資料の確認（テスト）',due:'2026-10-30',orderedAt:'2026-10-30',tantou:'見本 一郎',done:false},
  {id:'I-20261019-dddddd',order:true,title:'済んだリクエスト（テスト）',due:'2026-10-25',orderedAt:'2026-10-30',tantou:'見本 一郎',done:true,synced:true}];
 RN.save();RN.go('home')};
const banner=p=>p.evaluate(()=>{const b=document.getElementById('home-newreq');return b?b.textContent:''});
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [400,360])await check('社員の端末：今日届いたタスクリクエストだけ「新しいタスクリクエストが届いています」。押すと指示一覧で「新」、そのあとは出さない '+width+'px',async()=>{
  const {c,p,errors}=await page(width,staffSetup);
  const t=await banner(p);assert.match(t,/新しいタスクリクエストが届いています1件今日届いた会議資料の確認（テスト）（押すと指示一覧で見られます）/);
  assert.doesNotMatch(t,/前に届いた|済んだ/);
  const firstTop=await p.evaluate(()=>{const b=document.getElementById('home-newreq'),s=document.getElementById('home-sync');return !!b&&!!s&&(s.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)>0});assert.ok(firstTop,'v1.50.217 just below the sync button (the sync button stays first)');
  if(width===400&&process.env.SHOT){await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:process.env.SHOT})}
  await p.click('#home-newreq');await p.waitForFunction(()=>/指示一覧/.test(document.querySelector('main h2')?.textContent||''));
  const news=await p.evaluate(()=>[...document.querySelectorAll('.req-new')].filter(x=>x.offsetParent).map(x=>x.parentElement.textContent));
  if(width===400&&process.env.SHOT2)await p.screenshot({path:process.env.SHOT2});
  assert.equal(news.length,1,'one new mark');assert.match(news[0],/今日届いた会議資料の確認/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,'no horizontal overflow');
  /* ホームに戻ると、もう出さない。再読込しても出さない */
  await p.evaluate(()=>RN.go('home'));assert.equal(await banner(p),'');
  await p.reload();await p.waitForFunction(()=>!!window.RN);await p.evaluate(()=>RN.go('home'));assert.equal(await banner(p),'','remembered on this device');
  /* もう1件届いた：また出る */
  await p.evaluate(()=>{RN.db.todos.push({id:'I-20261030-eeeeee',order:true,title:'もう1件のリクエスト（テスト）',due:'',orderedAt:'2026-10-30',tantou:'見本 一郎',done:false});RN.save();RN.go('home')});
  assert.match(await banner(p),/届いています1件もう1件のリクエスト/);
  /* ToDoの画面で見ても「見た」になる（期限が5日以内のとき） */
  await p.evaluate(()=>{RN.db.todos.find(t=>t.id==='I-20261030-eeeeee').due='2026-10-31';RN.save();RN.go('todo',{tPeriod:'today',tTantou:'all'})});
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.reqbox .req-new')].length===1));
  await p.evaluate(()=>RN.go('home'));assert.equal(await banner(p),'');
  assert.deepEqual(errors,[]);await c.close();
 });
 await check('見る側（社長・専務・GM）の端末：自分あてに届いた分で案内を出し、指示一覧の先に「自分あてに届いた分」',async()=>{
  const {c,p,errors}=await page(400,()=>{const D=RN.db;const d=D.settings.data;d.viewListId='synthetic-view-list-000001';d.viewEmail='gm@example.com';d.sheetId='sheetGM00000000000000000001';
   D.todos=[{id:'I-20261030-gm0001',order:true,title:'会議資料の確認（テスト）',due:'2026-10-30',orderedAt:'2026-10-30',tantou:'見本 GM',done:false}];RN.save();RN.go('home')});
  assert.match(await banner(p),/届いています1件会議資料の確認（テスト）/);
  await p.click('#home-newreq');await p.waitForFunction(()=>/指示一覧/.test(document.querySelector('main h2')?.textContent||''));
  assert.equal(await p.evaluate(()=>RN.ui.sentRequests),false,'opens the list addressed to me, not the sent list');
  assert.ok(await p.evaluate(()=>!!document.querySelector('.mine-req .req-new')),'my own section with the new mark');
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
