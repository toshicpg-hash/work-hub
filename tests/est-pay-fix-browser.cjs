/* v1.50.167 見積額を直す・入金額を直す（どの段階でも、入力した本人の端末で）。Synthetic only (fictional names, U-9xxx numbers); no Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.BF={get db(){return DB},get ui(){return ui},go,save,render,dataRows,CASE_DEFAULTS,estFixable};';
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
 await p.clock.install({time:new Date('2026-12-01T11:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.BF);
 await p.evaluate(()=>{const d=BF.db.settings.data;d.ob={legacy:true};BF.db.settings.rcpt.name='見本 太郎';
  const mk=(id,stage,o)=>Object.assign(BF.CASE_DEFAULTS(),{id,type:'reno',stage,client:'見本管理',property:'見本ハイツ',room:'101',tantou:'見本',receivedAt:'2026-10-01T00:00:00.000Z',estAmount:1265000,estSentDate:'2026-10-03',payments:[],payLog:[]},o||{});
  BF.db.cases.push(
   mk('U-9101','paid',{orderDate:'2026-10-05',builtDate:'2026-10-20',billDate:'2026-10-31',billAmount:126500,billTo:'見本管理',payDue:'2026-11-30',payments:[{date:'2026-11-10',amount:1265000,by:'経理連絡'}],paidDate:'2026-11-10'}),
   mk('U-9102','quoted'),mk('U-9103','site',{estAmount:null,estSentDate:''}),mk('U-9104','quoted',{ro:true}));
  BF.save();BF.go('detail',{caseId:'U-9101'})});
 const cs=id=>p.evaluate(id=>JSON.parse(JSON.stringify(BF.db.cases.find(c=>c.id===id))),id);
 const estFix=async(amt,why)=>{await p.$eval('details.estfix',d=>d.open=true);await p.fill('#d_estfix',String(amt));await p.fill('#d_estfixwhy',why);await p.click('[data-act="estfix"]')};
 await check('入金済み（完了）の案件でも見積額を直せる。理由がないと直さない。前と後・日時・直した人・理由が残り、受付番号・段階・請求額はそのまま（400px）',async()=>{
  assert.equal(await p.locator('details.estfix').count(),1);
  await estFix(126500,'');assert.equal((await cs('U-9101')).estAmount,1265000,'no reason, no change');
  await estFix(126500,'桁を入れ間違えた');
  const x=await cs('U-9101');assert.equal(x.estAmount,126500);assert.equal(x.id,'U-9101');assert.equal(x.stage,'paid');assert.equal(x.billAmount,126500);
  assert.deepEqual(x.estLog.map(l=>[l.from,l.to,l.by,l.reason,l.at.slice(0,10)]),[[1265000,126500,'見本 太郎','桁を入れ間違えた','2026-12-01']]);
  await p.$eval('details.estfix',d=>d.open=true);
  assert.match(await p.textContent('details.estfix'),/1,265,000円→126,500円\s*見本 太郎（桁を入れ間違えた）/);
  assert.match(await p.textContent('main'),/見積126,500円/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow at 400px');
  await p.screenshot({path:path.join(require('node:os').tmpdir(),'est-fix-400.png'),fullPage:true});
 });
 await check('入金額を直す：記録した入金を選んで直す。合計が請求額に届かなければ「入金待ち」に戻る。前の金額・理由が「入金についてのやり取り」に残る',async()=>{
  await p.$eval('details.payfix',d=>d.open=true);await p.selectOption('#d_payfixi','0');await p.fill('#d_payfixamt','100000');await p.fill('#d_payfixwhy','桁を入れ間違えた');await p.click('[data-act="payfix"]');
  let x=await cs('U-9101');assert.equal(x.payments[0].amount,100000);assert.equal(x.stage,'billed');assert.equal(x.paidDate,'');
  assert.deepEqual(x.payLog.map(l=>[l.kind,l.from,l.to,l.date,l.reason]),[['payFix',1265000,100000,'2026-11-10','桁を入れ間違えた']]);
  assert.match(await p.textContent('main'),/入金額を変更 11\/10の入金 1,265,000円→100,000円（桁を入れ間違えた）/);
  await p.$eval('details.payfix',d=>d.open=true);await p.fill('#d_payfixamt','126500');await p.fill('#d_payfixwhy','正しい金額');await p.click('[data-act="payfix"]');
  x=await cs('U-9101');assert.equal(x.stage,'paid');assert.equal(x.paidDate,'2026-11-10');
 });
 await check('どの段階で出すか：見積提出済は出す。見積前（現地確認済）は見積の提出の欄で入れるので出さない。人の案件（見るだけ）は出さない',async()=>{
  assert.deepEqual(await p.evaluate(()=>['U-9102','U-9103','U-9104'].map(id=>BF.estFixable(BF.db.cases.find(c=>c.id===id)))),[true,false,false]);
  await p.evaluate(()=>BF.go('detail',{caseId:'U-9102'}));assert.equal(await p.locator('details.estfix').count(),1);
 });
 await check('記録シートの「案件」に直した見積額、「入金」に「見積額を変更」「入金額を変更」の行が出る',async()=>{
  const d=await p.evaluate(()=>BF.dataRows());const cols=d.cases[0],row=d.cases.find(r=>r[0]==='U-9101');assert.equal(row[cols.indexOf('見積額')],126500);
  const kinds=d.pay.filter(r=>r[0]==='U-9101').map(r=>r[5]);assert.ok(kinds.includes('見積額を変更')&&kinds.includes('入金額を変更'),kinds.join(','));
  const er=d.pay.find(r=>r[0]==='U-9101'&&r[5]==='見積額を変更');assert.equal(er[6],126500);assert.match(String(er[7]),/^1,265,000円→126,500円・見本 太郎（桁を入れ間違えた）・2026-12-01T/);
 });
 await check('v1.50.168 社長のホームに「金額の直し」：社員の記録シートの「入金」タブの直しの行（直近14日）を、日付・会社・担当・受付番号・物件・何を・前→後で出す。古いもの・ほかの種類は出さない（400px）',async()=>{
  await p.evaluate(()=>{BF.db.settings.data.admin=true;BF.ui.corp={at:Date.now(),data:[{ok:true,s:{name:'見本 太郎',company:'CP',sheetId:'s1'},cases:[{'受付番号':'U-9201','会社':'CP','担当':'見本 太郎'}],
    fix:[{'受付番号':'U-9201','物件':'見本ハイツ','部屋':'101','担当':'見本 太郎','日付':'2026-12-01','種類':'見積額を変更','金額':126500,'区分':'1,265,000円→126,500円・見本 太郎（桁を入れ間違えた）・2026-12-01T11:00:00.000Z'},
         {'受付番号':'U-9201','物件':'見本ハイツ','部屋':'101','担当':'見本 太郎','日付':'2026-11-10','種類':'入金額を変更','金額':1,'区分':'古い'}]},
    {ok:true,s:{name:'見本 次郎',company:'AT',sheetId:'s2'},cases:[],fix:[{'受付番号':'U-9301','物件':'見本荘','部屋':'2','担当':'見本 次郎','日付':'2026-11-30','種類':'入金額を変更','金額':100000,'区分':'11/10の入金 1,000,000円→100,000円（桁を入れ間違えた）'}]}]};BF.go('home')});
  const box=p.locator('#home-fixes');assert.equal(await box.count(),1);assert.match(await box.locator('summary').textContent(),/直しの記録（金額・受注前に戻す・仕事番号）直近14日・2件/);
  await box.locator('summary').click();const t=await box.textContent();
  assert.match(t,/12\/1\s*CP\s*見本 太郎U-9201\s*見本ハイツ 101見積額\s*1,265,000円→126,500円/);assert.match(t,/11\/30\s*AT\s*見本 次郎U-9301\s*見本荘 2入金額\s*11\/10の入金 1,000,000円→100,000円/);assert.doesNotMatch(t,/古い/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow at 400px');
  await p.evaluate(()=>{BF.db.settings.data.admin=false;BF.render()});assert.equal(await p.locator('#home-fixes').count(),0,'not for an ordinary staff device');
 });
 assert.deepEqual(errors,[]);await c.close();
 console.log('ALL PASS',results.length);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
