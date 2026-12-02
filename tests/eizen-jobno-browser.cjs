/* v1.50.172 営繕にも仕事番号を入れられる。Synthetic only (fictional names, E-9xxx / J-TEST numbers); no Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.JP={get db(){return DB},get ui(){return ui},go,save,render,CASE_DEFAULTS};';
let server,browser,origin;const results=[];
const check=async(n,fn)=>{await fn();results.push(n);console.log('PASS',n)};
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.install({time:new Date('2026-11-16T03:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.JP);
 await p.evaluate(()=>{const d=JP.db.settings.data;d.ob={legacy:true};
  const mk=(id,type,stage,o)=>Object.assign(JP.CASE_DEFAULTS(),{id,type,stage,company:'AT',client:'見本管理',property:'見本コーポ',room:id.slice(-3),tantou:'見本',receivedAt:'2026-11-01T00:00:00.000Z',orderDate:'2026-11-05',payments:[],payLog:[]},o);
  JP.db.cases.push(
   mk('E-9201','eizen','working',{}),
   mk('E-9202','eizen','built',{builtDate:'2026-11-10'}),
   mk('E-9203','reno','handed',{jobNo:'J-TEST-50',handedDate:'2026-11-06'}),
   mk('E-9204','eizen','won',{}));
  JP.save()});
 await check('営繕の施工中：仕事番号の欄が出る。空のままでも施工完了を押せる（止めない）',async()=>{
  await p.evaluate(()=>JP.go('detail',{caseId:'E-9201'}));
  const t=await p.textContent('main');
  assert.match(t,/仕事番号（現場管理表）/);assert.match(t,/入れなくても、施工完了・請求・入金は記録できます/);
  assert.ok(await p.locator('[data-act="built"]').count(),'built button still there');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow at 400px');
 });
 await check('同じ番号があれば一度知らせ、もう一度押すと記録する。施工中に入れた日を引渡日として残し、数字の進み具合に出る',async()=>{
  await p.fill('#d_job','Ｊ－TEST－50');await p.click('[data-act="eizenjob"]');
  assert.equal(await p.evaluate(()=>JP.db.cases.find(c=>c.id==='E-9201').jobNo),'','not recorded on the first press');
  assert.match(await p.textContent('main'),/同じ仕事番号の案件があります：E-9203（見本コーポ 203）/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.fill('#d_job','J-TEST-51');await p.click('[data-act="eizenjob"]');
  assert.deepEqual(await p.evaluate(()=>{const c=JP.db.cases.find(c=>c.id==='E-9201');return [c.stage,c.jobNo,c.handedDate]}),['working','J-TEST-51','2026-11-16'],'a new number is recorded at once; stage unchanged');
  assert.match(await p.textContent('main'),/今の仕事番号 J-TEST-51/);
  await p.evaluate(()=>{JP.go('stats');document.querySelector('details[data-fold="st_jobno"]').open=true});
  const row=await p.evaluate(()=>{const b=document.querySelector('#stats-jobno [data-open="E-9201"]');return b&&b.textContent.replace(/\s+/g,' ').trim()});
  assert.ok(row&&/仕事番号を入れてから 0日/.test(row)&&/J-TEST-51/.test(row),row);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 });
 await check('営繕の完工のあとに入れても記録でき、引渡日は付けない。直すこともできる',async()=>{
  await p.evaluate(()=>JP.go('detail',{caseId:'E-9202'}));
  await p.fill('#d_job','J-TEST-52');await p.click('[data-act="eizenjob"]');
  assert.deepEqual(await p.evaluate(()=>{const c=JP.db.cases.find(c=>c.id==='E-9202');return [c.stage,c.jobNo,c.handedDate]}),['built','J-TEST-52','']);
  await p.fill('#d_job','J-TEST-53');await p.click('[data-act="eizenjob"]');
  assert.equal(await p.evaluate(()=>JP.db.cases.find(c=>c.id==='E-9202').jobNo),'J-TEST-53');
  await p.evaluate(()=>{JP.go('stats');document.querySelector('details[data-fold="st_jobno"]').open=true});
  assert.ok(await p.evaluate(()=>!!document.querySelector('#stats-jobno [data-open="E-9202"]')),'built eizen with a number is listed');
 });
 await check('受注前（受注済み・施工前）の営繕と、営繕でない案件には、この欄は出ない',async()=>{
  await p.evaluate(()=>JP.go('detail',{caseId:'E-9204'}));assert.equal(await p.locator('[data-act="eizenjob"]').count(),0);
  await p.evaluate(()=>JP.go('detail',{caseId:'E-9203'}));assert.equal(await p.locator('[data-act="eizenjob"]').count(),0);
 });
 assert.deepEqual(errors,[]);await c.close();
 console.log('ALL PASS',results.length);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
