/* v1.50.184 「○○を済みにする」の確認の画面と、「○○の済みを取り消す（受付に戻す）」。
   Synthetic fixtures only (fictional names, U-94xx numbers, 9xxxx job numbers). In-memory Google Sheets; no live Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.UH={get db(){return DB},get ui(){return ui},go,render,save,dataRows,dataSync,sharedRestore,fixRows,CASE_DEFAULTS,unsitable,'+
 'setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize();adminSync=async()=>({});corpWait=async()=>{}}};';
const K='synthetic-unsite-sheet-0000001';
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
 const p=await c.newPage();const errors=[],dlg=[];dlg.answer=true;p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dlg.push(d.message());dlg.answer?d.accept():d.dismiss()});
 await p.clock.install({time:new Date('2026-12-06T11:00:00Z')});
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.UH);
 return {c,p,errors,dlg};
}

const seedCases=p=>p.evaluate(()=>{const d=UH.db.settings.data;d.ob={legacy:true};UH.db.settings.rcpt.name='見本 太郎';
 const mk=(id,type,stage,o)=>Object.assign(UH.CASE_DEFAULTS(),{id,type,stage,client:'見本管理',property:'見本ハイツ',room:id.slice(-3),tantou:'見本 太郎',receivedAt:'2026-12-01T00:00:00.000Z',payments:[],payLog:[]},o||{});
 UH.db.cases.push(mk('U-9601','taikyo','new',{planDate:'2026-12-08'}),mk('U-9602','taikyo','site',{siteDate:'2026-12-06',memo:'見本のメモ'}),
  mk('U-9603','vacant','site',{siteDate:'2026-12-05'}),mk('U-9604','vacant','quoted',{siteDate:'2026-12-04',estSentDate:'2026-12-05',estAmount:50000}),
  mk('U-9605','taikyo','site',{siteDate:'2026-12-05',ro:true}));UH.save();});
const cs=(p,id)=>p.evaluate(id=>JSON.parse(JSON.stringify(UH.db.cases.find(c=>c.id===id))),id);
const open=(p,id)=>p.evaluate(id=>UH.go('detail',{caseId:id}),id);
const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']}).catch(()=>playwright.chromium.launch({headless:true}));
 const d=await device();const p=d.p;await seedCases(p);
 await check('「立会を済みにする」を押すと確認の画面が出る。「キャンセル」なら済みにならず、「OK」で済みになる（400px）',async()=>{
  await open(p,'U-9601');d.dlg.answer=false;await p.click('[data-act="site"]');
  assert.match(d.dlg.pop(),/^U-9601 ／ 見本ハイツ 601\n立会を済みにしますか？\n実施日 12\/6/);assert.equal((await cs(p,'U-9601')).stage,'new','cancel: unchanged');
  d.dlg.answer=true;await p.click('[data-act="site"]');const x=await cs(p,'U-9601');assert.equal(x.stage,'site');assert.equal(x.siteDate,'2026-12-06');
  assert.ok(await overflow(p)<=0);
 });
 await check('どの案件に出すか：「取り消す」は現地確認済で、見積・受注がまだの自分の案件だけ（見積提出済・人の案件には出ない）',async()=>{
  assert.deepEqual(await p.evaluate(()=>['U-9602','U-9603','U-9604','U-9605'].map(id=>UH.unsitable(UH.db.cases.find(c=>c.id===id)))),[true,true,false,false]);
  await open(p,'U-9604');assert.equal(await p.locator('details.unsite').count(),0);
 });
 await check('「立会の済みを取り消す」：確認の画面のあと受付に戻り、実施日を外す。メモは残る。取り消した日時・人が直しの記録に残る（400px）',async()=>{
  await open(p,'U-9602');assert.equal(await p.locator('details.unsite').count(),1);assert.match(await p.textContent('details.unsite summary'),/立会の済みを取り消す/);
  await p.$eval('details.unsite',x=>x.open=true);assert.ok(await overflow(p)<=0,'no overflow (open)');
  await p.screenshot({path:path.join(os.tmpdir(),'unsite-400.png'),fullPage:true});
  d.dlg.answer=false;await p.click('[data-act="unsite"]');assert.equal((await cs(p,'U-9602')).stage,'site','cancel: unchanged');
  d.dlg.answer=true;await p.$eval('details.unsite',x=>x.open=true);await p.click('[data-act="unsite"]');
  const x=await cs(p,'U-9602');assert.equal(x.stage,'new');assert.equal(x.siteDate,'');assert.equal(x.memo,'見本のメモ');
  assert.deepEqual(x.caseFix.map(f=>[f.kind,f.by,f.day,f.before,f.text]),[['unsite','見本 太郎','2026-12-06',{stage:'site',siteDate:'2026-12-06'},'立会の済みを取り消し（実施日 2026-12-06）→受付・見本 太郎']]);
  const t=await p.textContent('main');assert.match(t,/次にやること：立会/);assert.match(t,/直しの記録 1件/);
  assert.ok(await overflow(p)<=0);
 });
 await check('記録シートの「入金」タブに「済みを取り消し」の行が出て、空の端末で取り込み直すと直しの記録も戻る',async()=>{
  const r=await p.evaluate(()=>UH.dataRows());const row=r.pay.find(x=>x[0]==='U-9602'&&x[5]==='済みを取り消し');assert.ok(row);assert.equal(row[6],'');assert.equal(row[7],'立会の済みを取り消し（実施日 2026-12-06）→受付・見本 太郎');
  await p.evaluate(K=>{UH.setup();UH.db.settings.data.sheetId=K;UH.save()},K);await p.evaluate(async()=>{await UH.dataSync(()=>{})});
  const e=await device();await e.p.evaluate(K=>{UH.setup();const x=UH.db.settings.data;x.ob={legacy:true};x.sheetId=K;UH.db.settings.rcpt.name='見本 太郎';UH.save()},K);
  await e.p.evaluate(async()=>{await UH.dataSync(()=>{})});await e.p.evaluate(async()=>{await UH.sharedRestore()});
  const y=await cs(e.p,'U-9602');assert.equal(y.stage,'new');assert.deepEqual(y.caseFix.map(f=>[f.kind,f.text]),[['unsite','立会の済みを取り消し（実施日 2026-12-06）→受付・見本 太郎']]);
  assert.deepEqual(e.errors,[]);await e.c.close();
 });
 assert.deepEqual(d.errors,[]);await d.c.close();
 for(const [label,o] of [['360px',{width:360}],['Android（Pixel 7 のまね）',{android:true}]])
  await check(label+'：済みにする・取り消すがボタンと確認の画面だけでできる。横にはみ出さない',async()=>{
   const q=await device(o);await seedCases(q.p);
   await open(q.p,'U-9601');await q.p.locator('[data-act="site"]').click();assert.equal((await cs(q.p,'U-9601')).stage,'site');
   await q.p.$eval('details.unsite',x=>x.open=true);assert.ok(await overflow(q.p)<=0);
   await q.p.screenshot({path:path.join(os.tmpdir(),'unsite-'+(o.android?'android':o.width)+'.png'),fullPage:true});
   await q.p.locator('[data-act="unsite"]').click();assert.equal((await cs(q.p,'U-9601')).stage,'new');
   assert.ok(await overflow(q.p)<=0);assert.deepEqual(q.errors,[]);await q.c.close();
  });
 console.log('ALL PASS',results.length);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
