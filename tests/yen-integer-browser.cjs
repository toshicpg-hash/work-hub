/* v1.50.185 金額は円の整数だけ。小数点つきの金額は保存せず知らせ、すでに入っている小数は案件とホームで知らせる。
   Synthetic only (fictional names, U-92xx numbers, fictional amounts); no Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.YI={get db(){return DB},get ui(){return ui},go,save,render,CASE_DEFAULTS};';
let server,browser,origin;const results=[];
const check=async(n,fn)=>{await fn();results.push(n);console.log('PASS',n)};
const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
async function run(label,ctxOpts){
 const c=await browser.newContext({...ctxOpts,timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.clock.install({time:new Date('2026-12-07T02:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.YI);
 await p.evaluate(()=>{const d=YI.db.settings.data;d.ob={legacy:true};d.admin=true;YI.db.settings.rcpt.name='見本 太郎';
  const mk=(id,stage,o)=>Object.assign(YI.CASE_DEFAULTS(),{id,type:'reno',company:'AT',stage,client:'見本管理',property:'見本ハイツ',room:'101',tantou:'見本',receivedAt:'2026-11-01T00:00:00.000Z',payments:[]},o||{});
  YI.db.cases.push(
   mk('U-9201','won',{estAmount:141.504,estSentDate:'2026-12-02',orderDate:'2026-12-04'}),
   mk('U-9202','won',{estAmount:88215,estSentDate:'2026-12-01',orderDate:'2026-12-01'}),
   mk('U-9203','site',{siteDate:'2026-12-05'}),
   mk('U-9204','built',{estAmount:50000,estSentDate:'2026-11-20',orderDate:'2026-11-21',builtDate:'2026-12-05'}),
   mk('U-9205','quoted',{estAmount:12.5,estSentDate:'2026-10-01'}));
  YI.save();YI.go('home')});
 const cs=id=>p.evaluate(id=>JSON.parse(JSON.stringify(YI.db.cases.find(c=>c.id===id))),id);
 const toastText=()=>p.evaluate(()=>[...document.querySelectorAll('.toast,#toast')].map(e=>e.textContent).join(' '));
 await check('ホームの各社のHUBの動き：今月に数えた小数の見積額の件数と受付番号を知らせる（先月の小数は数えない）（'+label+'）',async()=>{
  const b=p.locator('#home-coflow .coflow-frac');assert.equal(await b.count(),1);
  assert.equal(await b.getAttribute('data-frac'),'1');assert.match(await b.textContent(),/見積額に小数点がある案件が1件.*U-9201/);
  assert.ok(await overflow(p)<=0,'no horizontal overflow on home');
 });
 await check('案件の画面：小数の見積額に知らせの帯。小数のままでは直せず、円の整数なら直せて帯が消える（'+label+'）',async()=>{
  await p.evaluate(()=>YI.go('detail',{caseId:'U-9201'}));
  assert.match(await p.textContent('.frac-warn'),/金額に小数点があります.*見積額 141\.504.*見積額を直す/);
  await p.$eval('details.estfix',d=>d.open=true);await p.fill('#d_estfix','270.974');await p.fill('#d_estfixwhy','単位の入れ間違い');await p.click('[data-act="estfix"]');
  assert.equal((await cs('U-9201')).estAmount,141.504,'decimal not saved');assert.match(await toastText(),/円の整数で入れてください/);
  assert.ok(await overflow(p)<=0,'no horizontal overflow on detail');
  await p.$eval('details.estfix',d=>d.open=true);await p.fill('#d_estfix','141504');await p.fill('#d_estfixwhy','単位の入れ間違い');await p.click('[data-act="estfix"]');
  const x=await cs('U-9201');assert.equal(x.estAmount,141504);assert.deepEqual(x.estLog.map(l=>[l.from,l.to]),[[141.504,141504]]);
  assert.equal(await p.locator('.frac-warn').count(),0);
  await p.evaluate(()=>YI.go('home'));assert.equal(await p.locator('#home-coflow .coflow-frac').count(),0,'home notice gone');
  assert.match(await p.textContent('#home-coflow [data-coflow="AT"] [data-k="won"] .coflow-amt'),/^229,719円$/);
 });
 await check('見積の提出：小数の見積額は保存しない。円の整数なら提出済みになる（'+label+'）',async()=>{
  await p.evaluate(()=>YI.go('detail',{caseId:'U-9203'}));
  await p.fill('#d_est','12.5');await p.click('[data-act="quote"]');
  let x=await cs('U-9203');assert.equal(x.stage,'site');assert.ok(x.estAmount==null||x.estAmount==='','not saved');
  await p.fill('#d_est','12500');await p.click('[data-act="quote"]');
  x=await cs('U-9203');assert.equal(x.stage,'quoted');assert.equal(x.estAmount,12500);
 });
 await check('請求：小数の請求額は保存しない（'+label+'）',async()=>{
  await p.evaluate(()=>YI.go('detail',{caseId:'U-9204'}));
  await p.fill('#d_bamt','50000.5');await p.fill('#d_bdate','2026-12-07');await p.fill('#d_pdue','2026-12-31');await p.click('[data-act="bill"]');
  assert.equal((await cs('U-9204')).stage,'built');
  await p.fill('#d_bamt','50000');await p.click('[data-act="bill"]');
  const x=await cs('U-9204');assert.equal(x.stage,'billed');assert.equal(x.billAmount,50000);
  assert.ok(await overflow(p)<=0);
 });
 assert.deepEqual(errors,[]);await c.close();
}
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({headless:true});
 await run('400px',{viewport:{width:400,height:900}});
 await run('360px',{viewport:{width:360,height:800}});
 await run('Android（Pixel 7 のまね）',{...playwright.devices['Pixel 7']});
 await browser.close();server.close();console.log('ALL PASS',results.length);
})().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
