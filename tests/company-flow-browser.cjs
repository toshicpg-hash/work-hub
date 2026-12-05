/* Synthetic fixtures only (fictional names and amounts). No Google requests; nothing is written to real data. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.CF={get db(){return DB},ui,go,render,save,CASE_DEFAULTS,CANCEL_PFX};';
const TODAY='2026-12-06';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('#home-coflow,#home-coflow .coflow,#home-coflow .coflow-t')].map(x=>x.scrollWidth-x.clientWidth))});
async function page(width){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();if(u===origin+'/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin+'/'))return r.continue();return r.abort()});
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date(TODAY+'T03:00:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CF);return {c,p,errors};
}
const tile=(p,co,k)=>p.$eval('#home-coflow [data-coflow="'+co+'"] [data-k="'+k+'"]',e=>({v:e.querySelector('.v').textContent,amt:e.querySelector('.coflow-amt').textContent,y:e.querySelector('.coflow-y').textContent}));
async function main(){
 server=http.createServer((req,res)=>{try{res.end(fs.readFileSync(path.join(root,req.url.split('?')[0])))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({headless:true});
 for(const width of [400,360]){
  const {c,p,errors}=await page(width);
  await p.evaluate(()=>{CF.db.settings.data.admin=true;CF.db.cases=[
   /* id, company, stage, estSentDate, orderDate, lossDate, amount, extra */
   ['EX-1','CP','won','2026-12-05','2026-12-05','',1234000],
   ['EX-2','CP','lost','2026-12-02','','2026-12-03',300000],
   ['EX-3','CP','lost','2026-12-01','2026-12-04','',50000,{cancelledAt:'2026-12-05T00:00:00Z'}],
   ['EX-4','AT','sent','2026-12-05','','',87654],
   ['EX-5','AT','won','2026-11-20','2026-11-28','',999000],
   ['EX-6','CPY','lost','','','2026-12-05',0,{lossReason:CF.CANCEL_PFX+'見本'}],
   ['EX-7','','sent','2026-12-01','','',11000]
  ].map(([id,company,stage,estSentDate,orderDate,lossDate,estAmount,x])=>Object.assign(CF.CASE_DEFAULTS(),{id,company,stage,estSentDate,orderDate,lossDate,estAmount,type:'reno',lossReason:'価格',property:'見本物件',tantou:'見本担当',receivedAt:'2026-11-01T00:00:00Z'},x||{}));CF.save();CF.go('home')});
  await check('ホームの各社のHUBの動き：今月と前日の見積提出・受注・失注（件数と見積額、'+width+'px）',async()=>{
   assert.equal(await p.locator('#home-coflow').count(),1,'section exists');
   const order=await p.$$eval('#home-coflow [data-coflow]',a=>a.map(e=>e.dataset.coflow));assert.deepEqual(order,['CP','AT','CPY','会社未設定']);
   assert.match(await p.textContent('#home-coflow .coflow-top'),/12月（6日まで）・前日 12\/5/);
   const order2=await p.evaluate(()=>{const a=[...document.querySelectorAll('#home-summary .tiles > *')];return [a.findIndex(e=>e.id==='home-coflow'),a.findIndex(e=>e.classList.contains('tile'))]});assert.ok(order2[0]>=0&&order2[0]<order2[1],'right below the sales tile, before the summary tiles '+order2);
   await p.evaluate(()=>CF.go('stats'));assert.equal(await p.locator('#home-coflow').count(),0,'not on the numbers screen (no duplicate)');await p.evaluate(()=>CF.go('home'));
   let t=await tile(p,'CP','sent');assert.equal(t.v,'3件');assert.match(t.amt,/1,584,000円/);assert.equal(t.y,'前日 1件1,234,000円');
   t=await tile(p,'CP','won');assert.equal(t.v,'2件','cancelled after order still counts as won');assert.match(t.amt,/1,284,000円/);assert.equal(t.y,'前日 1件1,234,000円');
   t=await tile(p,'CP','lost');assert.equal(t.v,'1件');assert.match(t.amt,/300,000円/);assert.equal(t.y,'前日 0件');
   assert.match(await p.textContent('#home-coflow [data-coflow="CP"] .coflow-h'),/受注率 67%/);
   t=await tile(p,'AT','sent');assert.equal(t.v,'1件');assert.equal(t.y,'前日 1件87,654円');
   t=await tile(p,'AT','won');assert.equal(t.v,'0件','last month order not counted');
   assert.match(await p.textContent('#home-coflow [data-coflow="AT"] .coflow-h'),/受注率 —/);
   t=await tile(p,'CPY','lost');assert.equal(t.v,'0件','pre-estimate cancel excluded');
   t=await tile(p,'会社未設定','sent');assert.equal(t.v,'1件');
   assert.ok(await overflow(p)<=0,'no horizontal overflow');
  });
  if(width===400)await check('会社未設定の行は数がなければ出さない',async()=>{
   await p.evaluate(()=>{CF.db.cases=CF.db.cases.filter(c=>c.company);CF.save();CF.render()});
   assert.deepEqual(await p.$$eval('#home-coflow [data-coflow]',a=>a.map(e=>e.dataset.coflow)),['CP','AT','CPY']);
   await p.locator('#home-coflow').scrollIntoViewIfNeeded();await p.locator('#home-coflow').screenshot({path:path.join(require('node:os').tmpdir(),'coflow-400.png')});
  });
  assert.deepEqual(errors,[]);await c.close();
 }
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
