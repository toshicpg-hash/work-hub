/* v1.50.187 追加工事の案件を作る（仕事番号が別になる現場は、追加分を別の案件にして物件名に「/追加工事」）。
   Synthetic only (fictional names, U-94xx numbers, fictional amounts); no Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.AW={get db(){return DB},get ui(){return ui},go,save,render,CASE_DEFAULTS,dataRows,roCase,addWorkParse};';
let server,browser,origin;const results=[];
const check=async(n,fn)=>{await fn();results.push(n);console.log('PASS',n)};
const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
async function run(label,ctxOpts){
 const c=await browser.newContext({...ctxOpts,timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[],dialogs=[];p.on('pageerror',e=>errors.push(e.message));
 let accept=true;p.on('dialog',d=>{dialogs.push(d.message());accept?d.accept():d.dismiss()});
 await p.clock.install({time:new Date('2026-12-08T01:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.AW);
 await p.evaluate(()=>{const d=AW.db.settings.data;d.ob={legacy:true};AW.db.settings.rcpt.name='見本 太郎';AW.db.seq=20;
  const mk=(id,stage,o)=>Object.assign(AW.CASE_DEFAULTS(),{id,company:'CP',type:'eizen',stage,clientKind:'管理会社',client:'見本管理',property:'見本ハイツ',room:'101',addr:'見本市見本町1-2-3',tantou:'見本',receivedAt:'2026-11-20T00:00:00.000Z',note:'元のメモ',payments:[]},o||{});
  AW.db.cases.push(mk('U-9401','handed',{estAmount:300000,estSentDate:'2026-11-22',orderDate:'2026-11-25',jobNo:'90001',handedDate:'2026-11-26'}),mk('U-9402','quoted',{estAmount:50000,estSentDate:'2026-11-22'}),
   mk('U-9403','won',{estAmount:80000,orderDate:'2026-11-25',cancelledAt:'2026-11-27T00:00:00Z',cancelReason:'見本'}));
  AW.save();AW.go('detail',{caseId:'U-9402'})});
 const cs=id=>p.evaluate(id=>JSON.parse(JSON.stringify(AW.db.cases.find(c=>c.id===id)||null)),id);
 await check('受注前の案件・受注後取消の案件には出さない（'+label+'）',async()=>{
  assert.equal(await p.locator('details.addwork').count(),0);
  await p.evaluate(()=>AW.go('detail',{caseId:'U-9403'}));assert.equal(await p.locator('details.addwork').count(),0);
 });
 await check('受注した案件から作る：やめると何も変わらない。確定すると、引き継いだ新しい案件（物件名に「/追加工事」、金額・仕事番号・日付は空）と、お互いの受付番号が残る（'+label+'）',async()=>{
  await p.evaluate(()=>AW.go('detail',{caseId:'U-9401'}));
  await p.$eval('details.addwork',d=>d.open=true);await p.selectOption('#d_addworktype','reno');
  accept=false;const n0=(await p.evaluate(()=>AW.db.cases.length));await p.click('[data-act="addwork"]');
  assert.equal(await p.evaluate(()=>AW.db.cases.length),n0,'dismissed: nothing created');assert.match(dialogs.at(-1),/U-9401 ／ 見本ハイツ 101[\s\S]*新しい案件：「見本ハイツ\/追加工事 101」/);
  accept=true;await p.$eval('details.addwork',d=>d.open=true);await p.selectOption('#d_addworktype','reno');await p.click('[data-act="addwork"]');
  const kid=await cs('U-0021');assert.ok(kid,'new id from the sequence');
  assert.deepEqual([kid.company,kid.type,kid.stage,kid.client,kid.clientKind,kid.property,kid.room,kid.addr,kid.tantou,kid.parentId],['CP','reno','new','見本管理','管理会社','見本ハイツ/追加工事','101','見本市見本町1-2-3','見本','U-9401']);
  assert.deepEqual([kid.estAmount,kid.jobNo,kid.orderDate,kid.estSentDate,kid.note],[null,'','','','']);
  const par=await cs('U-9401');assert.deepEqual(par.addIds,['U-0021']);assert.equal(par.estAmount,300000,'parent amount unchanged');assert.equal(par.jobNo,'90001');
  assert.match(await p.textContent('.addwork-tie'),/この案件は U-9401 の追加工事です。/);
  assert.ok(await overflow(p)<=0,'no horizontal overflow on the new case');
  await p.click('.addwork-tie [data-open="U-9401"]');assert.match(await p.textContent('[data-addwork-kids]'),/追加工事の案件：U-0021/);
  assert.ok(await overflow(p)<=0,'no horizontal overflow on the parent');
  if(label==='400px')await p.screenshot({path:path.join(require('node:os').tmpdir(),'add-work-400.png'),fullPage:true});
 });
 await check('追加工事の案件からもう一度作っても「/追加工事」は重ねない（'+label+'）',async()=>{
  await p.evaluate(()=>{const k=AW.db.cases.find(c=>c.id==='U-0021');Object.assign(k,{stage:'won',orderDate:'2026-12-08'});AW.save();AW.go('detail',{caseId:'U-0021'})});
  await p.$eval('details.addwork',d=>d.open=true);await p.click('[data-act="addwork"]');
  const k2=await cs('U-0022');assert.equal(k2.property,'見本ハイツ/追加工事');assert.equal(k2.parentId,'U-0021');
 });
 await check('記録シートの「案件」タブに「つながり」を書き、読み戻しでお互いの受付番号が戻る。数字は別の案件（'+label+'）',async()=>{
  const r=await p.evaluate(()=>{const rows=AW.dataRows().cases,h=rows[0],i=h.indexOf('つながり'),get=id=>{const row=rows.find(x=>x[0]===id);return Object.fromEntries(h.map((k,j)=>[k,row[j]]))};
   const P=get('U-9401'),K=get('U-0021');return {last:h.at(-1),p:P['つながり'],k:K['つながり'],kEst:K['見積額'],back:AW.roCase(P,{s:{name:'見本',sheetId:'s1'}}),backK:AW.roCase(K,{s:{name:'見本',sheetId:'s1'}})}});
  assert.equal(r.last,'受注額（入力）','v1.50.202 で最後に受注額（入力）の列');assert.equal(r.p,'追加工事：U-0021');assert.equal(r.k,'元の案件：U-9401／追加工事：U-0022');assert.equal(r.kEst,'');
  assert.deepEqual(r.back.addIds,['U-0021']);assert.equal(r.backK.parentId,'U-9401');assert.deepEqual(r.backK.addIds,['U-0022']);
  assert.deepEqual(await p.evaluate(()=>AW.addWorkParse('')),{parentId:'',addIds:[]});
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
