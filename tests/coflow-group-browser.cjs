/* v1.50.186 各社のHUBの動きをグループ全体で全社員に。社長の端末が数えた会社ごとの件数・見積額を「売上報告（見るだけ）」に書き出し、
   社長以外の端末はそれをグループ全体として出す（案件・担当・受付番号は渡さない）。Synthetic only (fictional names, U-93xx numbers); no Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.CG={get db(){return DB},get ui(){return ui},go,save,render,CASE_DEFAULTS,salesViewRows,salesViewParse,salesViewUse,coFlowExport};';
let server,browser,origin;const results=[];
const check=async(n,fn)=>{await fn();results.push(n);console.log('PASS',n)};
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('#home-coflow,#home-coflow .coflow')].map(x=>x.scrollWidth-x.clientWidth))});
const RAW={all:['2026-12','2026-12 会社'],v:{'2026-12':[['見本']],'2026-12 会社':[['会社']]},modified:'',name:'見本の売上報告'};
async function run(label,ctxOpts){
 const c=await browser.newContext({...ctxOpts,timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.install({time:new Date('2026-12-08T01:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CG);
 const rows=await p.evaluate(RAW=>{const d=CG.db.settings.data;d.ob={legacy:true};d.admin=true;
  const mk=(id,company,stage,o)=>Object.assign(CG.CASE_DEFAULTS(),{id,company,stage,type:'reno',property:'見本物件',room:'101',tantou:'見本',receivedAt:'2026-11-20T00:00:00Z',lossReason:'価格'},o);
  CG.db.cases=[
   mk('U-9301','CP','won',{estSentDate:'2026-12-02',orderDate:'2026-12-07',estAmount:500000}),
   mk('U-9302','AT','quoted',{estSentDate:'2026-12-07',estAmount:120000}),
   mk('U-9303','AT','lost',{estSentDate:'2026-12-01',lossDate:'2026-12-03',estAmount:80000}),
   mk('U-9304','CPY','won',{estSentDate:'2026-11-25',orderDate:'2026-11-28',estAmount:999000})];
  CG.ui.corp={at:Date.parse('2026-12-07T22:10:00Z'),data:[{ok:false,s:{name:'見本 未読',sheetId:'fake-unread',company:'AT'}}]};CG.save();
  return CG.salesViewRows(RAW,'2026-12-07T22:15:00Z')},RAW);
 await check('社長の書き出しに「HUBの動き」：会社ごとの件数と見積額だけ（受付番号・担当・物件は入らない）、読めなかった人の数（'+label+'）',async()=>{
  const r=rows.find(x=>x[0]==='HUBの動き');assert.ok(r,'row exported');
  assert.doesNotMatch(r[1],/U-93|見本物件|見本"|tantou|受付/,'no case details');
  const x=JSON.parse(r[1]);assert.equal(x.t,'2026-12-08');assert.equal(x.miss,1);assert.equal(r[2],'2026-12-07T22:10:00.000Z');
  const co=k=>x.cos.find(c=>c.co===k);
  assert.deepEqual(co('CP').m.won,{n:1,a:500000});assert.deepEqual(co('CP').y.won,{n:1,a:500000});
  assert.deepEqual(co('AT').m.sent,{n:2,a:200000});assert.deepEqual(co('AT').m.lost,{n:1,a:80000});
  assert.deepEqual(co('CPY').m.won,{n:0,a:0},'last month not counted');
 });
 await check('社員の端末：グループ全体（3社）を出し、いつの時点か・読めなかった人の数を書く。会社・人の選択に従わない。横のはみ出しなし（'+label+'）',async()=>{
  const back=await p.evaluate(rows=>CG.salesViewParse(rows),rows);assert.ok(back.coflow,'parsed');
  await p.evaluate(back=>{CG.db.settings.data.admin=false;CG.db.cases=[];CG.ui.corp=null;CG.salesViewUse(back);CG.go('home')},back);
  assert.deepEqual(await p.$$eval('#home-coflow [data-coflow]',a=>a.map(e=>e.dataset.coflow)),['CP','AT','CPY']);
  assert.match(await p.textContent('#home-coflow .coflow-src'),/グループ全体（3社）・社長の端末が社員の記録を読んだ時点（12\/8 07:10）・読めなかった1人の分は入っていません/);
  const t=(co,k)=>p.$eval('#home-coflow [data-coflow="'+co+'"] [data-k="'+k+'"]',e=>e.querySelector('.v').textContent+'|'+e.querySelector('.coflow-amt').textContent);
  assert.equal(await t('CP','won'),'1件|500,000円');assert.equal(await t('AT','sent'),'2件|200,000円');assert.equal(await t('AT','lost'),'1件|80,000円');
  assert.match(await p.textContent('#home-coflow [data-coflow="AT"] .coflow-h'),/受注率 0%/);
  assert.equal(await p.locator('#home-coflow .coflow-frac').count(),0);
  assert.ok(await overflow(p)<=0,'no horizontal overflow');
  if(label==='400px')await p.locator('#home-coflow').screenshot({path:path.join(require('node:os').tmpdir(),'coflow-group-400.png')});
 });
 await check('前の日の書き出しなら、その日付を添える（'+label+'）',async()=>{
  await p.clock.setFixedTime(new Date('2026-12-09T01:00:00Z'));await p.evaluate(()=>CG.render());
  assert.match(await p.textContent('#home-coflow .coflow-src'),/12\/8の数字です/);
  assert.match(await p.textContent('#home-coflow .coflow-top'),/12月（8日まで）・前日 12\/7/);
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
