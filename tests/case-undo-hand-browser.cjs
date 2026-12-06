/* v1.50.183 受注前に戻す（受注していなかった）・仕事番号を直す（営繕以外、入れ間違い）。
   Synthetic fixtures only (fictional names, U-94xx numbers, 9xxxx job numbers). In-memory Google Sheets; no live Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.UH={get db(){return DB},get ui(){return ui},go,render,save,dataRows,dataSync,sharedRestore,fixRows,CASE_DEFAULTS,unhandable,jobFixable,'+
 'setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize();adminSync=async()=>({});corpWait=async()=>{}}};';
const K='synthetic-undo-sheet-000000001';
const store={[K]:{'案件':[['受付番号']],'情報':[['項目','値']]}};
let server,browser,origin;const results=[];
const check=async(n,fn)=>{await fn();results.push(n);console.log('PASS',n)};
async function device({width=400,android=false}={}){
 const opts=android?{...playwright.devices['Pixel 7']}:{viewport:{width,height:900}};
 const c=await browser.newContext({...opts,timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 const J=(r,o,st=200)=>r.fulfill({status:st,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
 const tabOf=x=>{let t=decodeURIComponent(x).replace(/!.*$/,'');if(t.startsWith("'"))t=t.slice(1,-1).replace(/''/g,"'");return t};
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname!=='sheets.googleapis.com')return J(r,{});
  const m=decodeURIComponent(u.pathname).match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/),id=m[1],rest=m[2],method=r.request().method();
  const sh=store[id];if(!sh)return J(r,{error:{code:404}},404);
  if(rest===''&&method==='GET')return J(r,{sheets:Object.keys(sh).map(title=>({properties:{title,sheetId:1,gridProperties:{rowCount:1000,columnCount:40}}}))});
  if(rest===':batchUpdate'){for(const q of r.request().postDataJSON().requests||[]){if(q.addSheet)sh[q.addSheet.properties.title]=[];if(q.updateCells)sh['案件']=q.updateCells.rows.map(x=>(x.values||[]).map(v=>v.userEnteredValue?Object.values(v.userEnteredValue)[0]:'')).filter(x=>x.some(y=>y!==''))}return J(r,{})}
  if(rest==='/values:batchGet')return J(r,{valueRanges:u.searchParams.getAll('ranges').map(x=>({values:sh[tabOf(x)]||[]}))});
  const v=rest.match(/^\/values\/([^:]+)(:clear)?$/);if(v){const t=tabOf(v[1]);if(v[2]){sh[t]=[];return J(r,{})}const body=r.request().postDataJSON();const vals=body.values.map(x=>x.map(y=>y));while(vals.length&&vals[vals.length-1].every(y=>y===''))vals.pop();sh[t]=vals.map(x=>{const a=x.slice();while(a.length&&a[a.length-1]==='')a.pop();return a});return J(r,{})}
  return J(r,{});
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.clock.install({time:new Date('2026-12-06T11:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.UH);
 return {c,p,errors};
}
const seedCases=p=>p.evaluate(()=>{const d=UH.db.settings.data;d.ob={legacy:true};UH.db.settings.rcpt.name='見本 太郎';
 const mk=(id,stage,o)=>Object.assign(UH.CASE_DEFAULTS(),{id,type:'reno',stage,client:'見本管理',property:'見本ハイツ',room:id.slice(-3),tantou:'見本 太郎',receivedAt:'2026-11-01T00:00:00.000Z',estAmount:110000,estSentDate:'2026-11-05',orderDate:'2026-11-19',payments:[],payLog:[]},o||{});
 UH.db.cases.push(
  mk('U-9401','handed',{jobNo:'90001',handedDate:'2026-11-20'}),
  mk('U-9402','built',{jobNo:'90002',handedDate:'2026-11-20',builtDate:'2026-11-25'}),
  mk('U-9403','handed',{jobNo:'90003',handedDate:'2026-11-20'}),
  mk('U-9404','working',{type:'eizen',jobNo:'',handedDate:''}),
  mk('U-9405','handed',{jobNo:'90009',handedDate:'2026-11-21'}),
  mk('U-9406','won',{estSentDate:'',siteDate:'2026-11-04'}),
  mk('U-9407','handed',{jobNo:'90007',handedDate:'2026-11-20',ro:true}));
 UH.save();});
const cs=(p,id)=>p.evaluate(id=>JSON.parse(JSON.stringify(UH.db.cases.find(c=>c.id===id))),id);
const open=(p,id)=>p.evaluate(id=>UH.go('detail',{caseId:id}),id);
const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']}).catch(()=>playwright.chromium.launch({headless:true}));
 const d=await device();const p=d.p;await seedCases(p);
 await check('どの案件に出すか：受注前に戻すは受注・引渡済・施工中（営繕）で施工完了・請求・入金がないものだけ。仕事番号を直すは営繕以外の引渡済〜入金済。人の案件（見るだけ）には出さない',async()=>{
  const r=await p.evaluate(()=>['U-9401','U-9402','U-9403','U-9404','U-9405','U-9406','U-9407'].map(id=>{const c=UH.db.cases.find(x=>x.id===id);return [id,UH.unhandable(c),UH.jobFixable(c)]}));
  assert.deepEqual(r,[['U-9401',true,true],['U-9402',false,true],['U-9403',true,true],['U-9404',true,false],['U-9405',true,true],['U-9406',true,false],['U-9407',false,false]]);
  await open(p,'U-9402');assert.equal(await p.locator('details.unhand').count(),0,'built: no unhand');assert.equal(await p.locator('details.jobfix').count(),1);
 });
 await check('受注前に戻す：理由がないと戻さない。理由を入れて確定すると、受注日・仕事番号・引渡日を外して見積提出済に戻り、前の値・日時・直した人・理由が直しの記録に残る（400px）',async()=>{
  await open(p,'U-9401');assert.equal(await p.locator('details.unhand').count(),1);
  assert.match(await p.textContent('details.unhand'),/見積提出済/);
  await p.$eval('details.unhand',x=>x.open=true);await p.click('[data-act="unhand"]');
  let x=await cs(p,'U-9401');assert.equal(x.stage,'handed','no reason, no change');assert.equal(x.jobNo,'90001');
  await p.$eval('details.unhand',x=>x.open=true);await p.fill('#d_unhandwhy','まだ見積の返事待ちだった');
  assert.ok(await overflow(p)<=0,'no horizontal overflow at 400px (panel open)');
  await p.screenshot({path:path.join(os.tmpdir(),'unhand-400.png'),fullPage:true});
  await p.click('[data-act="unhand"]');
  x=await cs(p,'U-9401');
  assert.equal(x.stage,'quoted');assert.equal(x.orderDate,'');assert.equal(x.jobNo,'');assert.equal(x.handedDate,'');assert.equal(x.estAmount,110000,'amount unchanged');
  assert.equal(x.caseFix.length,1);const f=x.caseFix[0];
  assert.deepEqual([f.kind,f.by,f.reason,f.day,f.before,f.after],['unhand','見本 太郎','まだ見積の返事待ちだった','2026-12-06',{stage:'handed',orderDate:'2026-11-19',jobNo:'90001',handedDate:'2026-11-20'},{stage:'quoted',orderDate:'',jobNo:'',handedDate:''}]);
  assert.match(f.text,/^引渡済・施工中→見積提出済・受注日 2026-11-19・仕事番号 90001・引渡日 2026-11-20・見本 太郎（まだ見積の返事待ちだった）$/);
  const t=await p.textContent('main');assert.match(t,/次にやること：結論を付ける/);assert.match(t,/直しの記録（受注前に戻す・仕事番号）1件/);
  await p.$eval('details.casefix-hist',x=>x.open=true);assert.match(await p.textContent('details.casefix-hist'),/12\/6 20:00\s*受注前に戻す\s*引渡済・施工中→見積提出済/);
  assert.equal(await p.locator('details.unhand').count(),0,'not shown again after reverting');
  assert.ok(await overflow(p)<=0,'no horizontal overflow at 400px');
 });
 await check('受注前に戻す：見積を出していない受注（緊急など）は現地確認済に戻る。営繕の施工中も戻せる',async()=>{
  await open(p,'U-9406');await p.$eval('details.unhand',x=>x.open=true);await p.fill('#d_unhandwhy','受注していなかった');await p.click('[data-act="unhand"]');
  assert.equal((await cs(p,'U-9406')).stage,'site');
  await open(p,'U-9404');await p.$eval('details.unhand',x=>x.open=true);await p.fill('#d_unhandwhy','受注していなかった');await p.click('[data-act="unhand"]');
  const x=await cs(p,'U-9404');assert.equal(x.stage,'quoted');assert.equal(x.orderDate,'');
 });
 await check('仕事番号を直す：理由・番号がないと直さない。同じ番号の案件があると知らせて止め、もう一度押すと記録する。前の番号・日時・直した人・理由が残り、段階・金額はそのまま（400px）',async()=>{
  await open(p,'U-9403');await p.$eval('details.jobfix',x=>x.open=true);
  await p.fill('#d_jobfix','90004');await p.click('[data-act="jobfix"]');assert.equal((await cs(p,'U-9403')).jobNo,'90003','no reason, no change');
  await p.$eval('details.jobfix',x=>x.open=true);await p.fill('#d_jobfix','90009');await p.fill('#d_jobfixwhy','番号を1つ入れ間違えた');await p.click('[data-act="jobfix"]');
  assert.equal((await cs(p,'U-9403')).jobNo,'90003','duplicate: stopped once');
  assert.match(await p.textContent('details.jobfix'),/同じ仕事番号の案件があります：U-9405/);
  assert.equal(await p.inputValue('#d_jobfixwhy'),'番号を1つ入れ間違えた','reason kept after the warning');
  assert.ok(await overflow(p)<=0,'no horizontal overflow at 400px (warning)');
  await p.fill('#d_jobfix','90004');await p.click('[data-act="jobfix"]');
  const x=await cs(p,'U-9403');assert.equal(x.jobNo,'90004');assert.equal(x.stage,'handed');assert.equal(x.orderDate,'2026-11-19');
  assert.deepEqual(x.caseFix.map(f=>[f.kind,f.before.jobNo,f.after.jobNo,f.by,f.reason]),[['jobfix','90003','90004','見本 太郎','番号を1つ入れ間違えた']]);
  assert.match(await p.textContent('main'),/仕事番号 <?b?>?\s*90004|仕事番号\s*90004/);
  await p.$eval('details.jobfix',x=>x.open=true);await p.fill('#d_jobfix','９０００４');await p.fill('#d_jobfixwhy','同じ');await p.click('[data-act="jobfix"]');
  assert.equal((await cs(p,'U-9403')).caseFix.length,1,'same number (full-width) is not a change');
 });
 await check('記録シートの「入金」タブに「受注前に戻す」「仕事番号を変更」の行が出る（金額は空、区分に前→後・直した人・理由）',async()=>{
  const r=await p.evaluate(()=>UH.dataRows());
  const rows=r.pay.filter(x=>['受注前に戻す','仕事番号を変更'].includes(x[5]));
  assert.deepEqual(rows.map(x=>[x[0],x[4],x[5],x[6]]).sort(),[['U-9401','2026-12-06','受注前に戻す',''],['U-9403','2026-12-06','仕事番号を変更',''],['U-9404','2026-12-06','受注前に戻す',''],['U-9406','2026-12-06','受注前に戻す','']]);
  assert.equal(rows.find(x=>x[0]==='U-9403')[7],'仕事番号 90003→90004・見本 太郎（番号を1つ入れ間違えた）');
  const cols=r.cases[0],c1=r.cases.find(x=>x[0]==='U-9401');assert.equal(c1[cols.indexOf('受注日')],'');assert.equal(c1[cols.indexOf('仕事番号')],'');
 });
 await check('社長・GMのホームの直しの記録に「受注前に戻す」「仕事番号」の直しが出る（400px）',async()=>{
  await p.evaluate(()=>{UH.db.settings.data.admin=true;UH.ui.corp={at:Date.now(),data:[{ok:true,s:{name:'見本 太郎',company:'CP',sheetId:'s1'},cases:[{'受付番号':'U-9501','会社':'CP','担当':'見本 太郎'}],
   fix:[{'受付番号':'U-9501','物件':'見本ハイツ','部屋':'101','担当':'見本 太郎','日付':'2026-12-06','種類':'受注前に戻す','金額':'','区分':'引渡済・施工中→見積提出済・受注日 2026-11-19・仕事番号 90001・引渡日 2026-11-20・見本 太郎（返事待ち）'},
        {'受付番号':'U-9501','物件':'見本ハイツ','部屋':'101','担当':'見本 太郎','日付':'2026-12-06','種類':'仕事番号を変更','金額':'','区分':'仕事番号 90003→90004・見本 太郎（入れ間違い）'}]}]};UH.go('home')});
  const box=p.locator('#home-fixes');assert.equal(await box.count(),1);assert.match(await box.locator('summary').textContent(),/直しの記録（金額・受注前に戻す・仕事番号）直近14日・2件/);
  await box.locator('summary').click();const t=await box.textContent();
  assert.match(t,/受注前に戻す\s*引渡済・施工中→見積提出済/);assert.match(t,/仕事番号\s*仕事番号 90003→90004/);
  assert.ok(await overflow(p)<=0,'no horizontal overflow at 400px');
  await p.evaluate(()=>{UH.db.settings.data.admin=false;UH.ui.corp=null;UH.render()});
 });
 await check('記録シートに書いて、空の端末で共有の記録から取り込むと、直しの記録も戻る（行が1つずつ一致）',async()=>{
  await p.evaluate(K=>{UH.setup();UH.db.settings.data.sheetId=K;UH.save()},K);
  await p.evaluate(async()=>{await UH.dataSync(()=>{})});
  assert.ok(store[K]['入金'].some(r=>r[5]==='仕事番号を変更'),'written to the 入金 tab');
  const e=await device();await e.p.evaluate(K=>{UH.setup();const x=UH.db.settings.data;x.ob={legacy:true};x.sheetId=K;UH.db.settings.rcpt.name='見本 太郎';UH.save()},K);
  await e.p.evaluate(async()=>{await UH.dataSync(()=>{})});assert.ok(await e.p.evaluate(()=>!!UH.ui.sheetGuard),'empty device is stopped before writing');
  await e.p.evaluate(async()=>{await UH.sharedRestore()});
  const x=await cs(e.p,'U-9403');assert.equal(x.jobNo,'90004');assert.deepEqual(x.caseFix.map(f=>[f.kind,f.day,f.text]),[['jobfix','2026-12-06','仕事番号 90003→90004・見本 太郎（番号を1つ入れ間違えた）']]);
  const y=await cs(e.p,'U-9401');assert.equal(y.stage,'quoted');assert.equal(y.caseFix[0].kind,'unhand');
  await open(e.p,'U-9401');assert.match(await e.p.textContent('main'),/直しの記録（受注前に戻す・仕事番号）1件/);
  assert.deepEqual(e.errors,[]);await e.c.close();
 });
 assert.deepEqual(d.errors,[]);await d.c.close();
 for(const [label,o] of [['360px',{width:360}],['Android（Pixel 7 のまね）',{android:true}]])
  await check(label+'：受注前に戻す・仕事番号を直すの欄を開いても横にはみ出さず、ボタンで操作できる',async()=>{
   const q=await device(o);await seedCases(q.p);
   await open(q.p,'U-9405');await q.p.$eval('details.unhand',x=>x.open=true);await q.p.$eval('details.jobfix',x=>x.open=true);
   assert.ok(await overflow(q.p)<=0,'no horizontal overflow');
   await q.p.screenshot({path:path.join(os.tmpdir(),'unhand-'+(o.android?'android':o.width)+'.png'),fullPage:true});
   await q.p.fill('#d_jobfix','90010');await q.p.fill('#d_jobfixwhy','入れ間違い');await q.p.locator('[data-act="jobfix"]').click();
   assert.equal((await cs(q.p,'U-9405')).jobNo,'90010');
   await q.p.$eval('details.unhand',x=>x.open=true);await q.p.fill('#d_unhandwhy','受注していなかった');await q.p.locator('[data-act="unhand"]').click();
   const x=await cs(q.p,'U-9405');assert.equal(x.stage,'quoted');assert.deepEqual(x.caseFix.map(f=>f.kind),['jobfix','unhand']);
   assert.equal(x.caseFix[1].before.jobNo,'90010','the corrected number is kept as the before-value');
   assert.ok(await overflow(q.p)<=0,'no horizontal overflow after saving');
   assert.deepEqual(q.errors,[]);await q.c.close();
  });
 console.log('ALL PASS',results.length);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
