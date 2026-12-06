/* Synthetic fixtures only (fictional names and amounts). No Google requests; nothing is written to real data. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.DC={get db(){return DB},ui,go,render,save,CASE_DEFAULTS,caseDateOpen};';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function main(){
 server=http.createServer((req,res)=>{try{res.end(fs.readFileSync(path.join(root,req.url.split('?')[0])))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({headless:true});
 /* 社長 12/6「常に iPhone と Android と両方でできる形に」：Android（Pixel 7 のまね・タッチ）でも同じ操作を確かめる。iPhone の Safari（WebKit）はこの環境にないので未確認 */
 for(const width of [400,360,'Android']){
 const c=await browser.newContext(width==='Android'?{...playwright.devices['Pixel 7'],timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'}:{viewport:{width,height:844},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();if(u===origin+'/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin+'/'))return r.continue();return r.abort()});
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.clock.install({time:new Date('2026-12-06T03:00:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.DC);
 await p.evaluate(()=>{DC.db.cases=[Object.assign(DC.CASE_DEFAULTS(),{id:'EX-LOST',stage:'lost',type:'reno',company:'CPY',orderDate:'2026-11-27',lossDate:'2026-11-30',lossReason:'価格',estSentDate:'2026-11-20',estAmount:12345,property:'見本物件',room:'21',tantou:'見本担当',receivedAt:'2026-11-01T00:00:00Z'})];DC.save();DC.go('detail',{caseId:'EX-LOST'})});
 await check('受注日・失注日を直す：「受注日を消す」で受注日を空にして保存できる（失注に受注日が残った案件、'+(width==='Android'?'Android・タッチ':width+'px')+'）',async()=>{
  await p.evaluate(()=>DC.caseDateOpen('EX-LOST',false));
  const dlg=p.locator('#caseDateEditor');assert.equal(await dlg.isVisible(),true);
  assert.doesNotMatch(await dlg.innerText(),/空欄で消す/,'old wording is gone');
  assert.equal(await p.inputValue('#cd_order'),'2026-11-27');
  await dlg.locator('[data-date-clear="cd_order"]').click();assert.equal(await p.inputValue('#cd_order'),'','cleared');
  assert.equal(await p.inputValue('#cd_loss'),'2026-11-30','loss date untouched');
  await dlg.locator('[data-act=cddatesave]').click();
  const r=await p.evaluate(()=>{const x=DC.db.cases.find(c=>c.id==='EX-LOST');return [x.orderDate,x.lossDate,x.stage,(x.dateCorrections||[]).length]});
  assert.deepEqual(r,['','2026-11-30','lost',1]);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(ov<=0,'overflow '+ov);
 });
 await check('「失注日を消す」も空にできる（保存しなければ記録は変わらない）',async()=>{
  await p.evaluate(()=>DC.caseDateOpen('EX-LOST',false));const dlg=p.locator('#caseDateEditor');
  await dlg.locator('[data-date-clear="cd_loss"]').click();assert.equal(await p.inputValue('#cd_loss'),'');
  await dlg.locator('[data-act=cddateclose]').click();
  assert.equal(await p.evaluate(()=>DC.db.cases[0].lossDate),'2026-11-30','closing without saving keeps the record');
 });
 await check('ToDoの期限：「期限を消す（期限なし）」で期限なしのToDoを足せる',async()=>{
  await p.evaluate(()=>DC.go('todo'));const n0=await p.evaluate(()=>DC.db.todos.length);
  const form=p.locator('#todoForm');if(!(await form.isVisible()))await p.evaluate(()=>{const d=document.querySelector('#todoForm')?.closest('details');if(d)d.open=true});
  await p.fill('#td_title','見本のToDo');await p.locator('[data-date-clear="td_due"]').click();assert.equal(await p.inputValue('#td_due'),'');
  await p.locator('#todoForm [type=submit]').click();
  const t=await p.evaluate(()=>DC.db.todos.at(-1));assert.equal(t.title,'見本のToDo');assert.equal(t.due,'');assert.equal(await p.evaluate(()=>DC.db.todos.length),n0+1);
 });
 assert.deepEqual(errors,[]);await c.close();
 }
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
