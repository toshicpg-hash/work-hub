/* Synthetic fixtures only. No live Google calls. navigator.share is replaced by a test double.
   v1.50.209 精算書の「Excelと添付を送る」：共有画面を出せなかったとき（iPhoneで準備に時間がかかったとき）は「共有する」をもう一度押す2段にする */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let pw;try{pw=require('playwright')}catch{pw=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),KEY='workhub_proto_v1';
const hook='window.TS={get db(){return DB},ui,go,render,emptyDB,RECEIPT_DEFAULTS,photoPut};';
let server,browser,origin,fixture;const results=[];
async function setup(db,mode,width=400){
 const ctx=await browser.newContext({viewport:{width,height:1000},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block',acceptDownloads:true});
 await ctx.addInitScript(({db,KEY,mode})=>{
  if(!localStorage.getItem('shareSeed')){if(db)localStorage.setItem(KEY,JSON.stringify(db));localStorage.setItem('shareSeed','1')}
  window.__share=[];
  /* mode: ok | notallowed-once | abort | cannot | android（Excelだけ渡せない）| android-once（Excelだけ渡せない＋1回目は断られる） */
  const andr=/^android/.test(mode);
  Object.defineProperty(navigator,'canShare',{configurable:true,value:d=>mode!=='cannot'&&!(andr&&d.files.some(f=>/\.xlsx$/.test(f.name)))});
  Object.defineProperty(navigator,'share',{configurable:true,value:(d)=>{window.__share.push(d.files.length);(window.__names=window.__names||[]).push(d.files.map(f=>f.name));
   if(mode==='android-once'&&window.__share.length===1)return Promise.reject(new DOMException('no activation','NotAllowedError'));
   if(mode==='abort')return Promise.reject(new DOMException('cancel','AbortError'));
   if(mode==='notallowed-once'&&window.__share.length===1)return Promise.reject(new DOMException('no activation','NotAllowedError'));
   return Promise.resolve()}});
 },{db,KEY,mode});
 const errors=[];
 await ctx.route('**/*',r=>{const u=r.request().url();if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/index.html','utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin+'/'))return r.continue();return r.fulfill({status:200,body:''})});
 const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-10-27T10:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.TS);
 await p.evaluate(()=>{TS.ui.rTab='claims';TS.go('rcpt')});await p.locator('[data-rshare]').first().waitFor();
 return {ctx,p,errors};
}
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row')].map(x=>x.scrollWidth-x.clientWidth))});
async function check(name,fn){await fn();results.push(name);console.log('PASS',name);}
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return res.writeHead(404).end();res.end(b)})}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await pw.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 {const ctx=await browser.newContext();const p=await ctx.newPage();await p.route('**/*',r=>{const u=r.request().url();if(u===origin+'/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/index.html','utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin))return r.continue();return r.fulfill({status:200,body:''})});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.TS);
  fixture=await p.evaluate(()=>{const db=TS.emptyDB(),D=TS.RECEIPT_DEFAULTS;db.receipts=Array.from({length:13},(_,i)=>({...D(),id:'R-'+String(i+1).padStart(4,'0'),date:'2026-10-2'+(i%9),payee:'見本パーク',item:'駐車場代',amount:200+i,company:'CPY',method:'立替',cat:'駐車場代',status:'提出済',claimNo:'CPY-20261027-01',submitDate:'2026-10-27',photos:[],edits:[]}));return db});await ctx.close()}
 for(const width of [400,360])await check('共有画面を出せなかったら「共有する」を出し、2回目で共有する '+width+'px',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),'notallowed-once',width);
  await p.locator('[data-rshare]').first().click();
  await p.locator('[data-act=rsharego]').waitFor();
  assert.match(await p.textContent('#main'),/送る準備ができました（ファイル1個）/);
  assert.equal(await p.locator('.dl a').count(),0,'not switched to the save list');
  assert.ok(await overflow(p)<=0,'overflow');
  await p.locator('[data-act=rsharego]').click();
  await p.waitForFunction(()=>!TS.ui.rReady);
  assert.deepEqual(await p.evaluate(()=>window.__share),[1,1]);
  assert.equal(await p.locator('[data-act=rsharego]').count(),0);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('すぐ共有できるときは今までどおり1回で済む',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),'ok');
  await p.locator('[data-rshare]').first().click();await p.waitForFunction(()=>window.__share.length===1&&!TS.ui.rPrep);
  assert.equal(await p.locator('[data-act=rsharego]').count(),0);assert.equal(await p.locator('.dl a').count(),0);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('自分でやめたとき（AbortError）は何も出さない',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),'abort');
  await p.locator('[data-rshare]').first().click();await p.waitForFunction(()=>window.__share.length===1&&!TS.ui.rPrep);
  assert.equal(await p.locator('[data-act=rsharego]').count(),0);assert.equal(await p.locator('.dl a').count(),0);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('共有できない端末は今までどおり保存の一覧',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),'cannot');
  await p.locator('[data-rshare]').first().click();await p.locator('.dl a').first().waitFor();
  assert.equal(await p.locator('[data-act=rsharego]').count(),0);assert.deepEqual(await p.evaluate(()=>window.__share),[]);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('用意している間の表示と「やめる」',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),'notallowed-once');
  await p.evaluate(()=>{TS.ui.rPrep={title:'立替精算書 CPY-20261027-01',n:13};TS.render()});
  assert.match(await p.textContent('#main'),/Excelと添付を用意しています…（13件）/);
  await p.evaluate(()=>{TS.ui.rPrep=null;TS.render()});
  await p.locator('[data-rshare]').first().click();await p.locator('[data-act=rsharego]').waitFor();
  await p.locator('[data-act=rshareno]').click();assert.equal(await p.locator('[data-act=rsharego]').count(),0);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 /* v1.50.214 社長（12/18「案Aでお願いします」）：Androidのように Excel だけ送る画面に渡せない端末では、Excelを保存してから、PDF・写真を付けて送る画面を開く */
 const withPhotos=async p=>{await p.evaluate(async()=>{const b=new Blob(['%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'],{type:'application/pdf'});await TS.photoPut('ph-test-1',b);await TS.photoPut('ph-test-2',b);
   const r=TS.db.receipts;r[0].photos=['ph-test-1'];r[1].photos=['ph-test-2'];TS.render()})};
 for(const mode of ['android','android-once'])await check('Excelだけ渡せない端末：Excelを保存してから、PDF・写真を付けて送る画面を開く（'+mode+'）',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),mode);await withPhotos(p);
  const dl=p.waitForEvent('download');await p.locator('[data-rshare]').first().click();
  const d=await dl;/* 試験用ブラウザーは日本語のファイル名を「download」と出すので、中身（Excel＝zipの先頭 PK）で確かめる */assert.equal(fs.readFileSync(await d.path()).subarray(0,2).toString(),'PK','the Excel is saved');
  if(mode==='android-once'){await p.locator('[data-act=rsharego]').waitFor();assert.match(await p.textContent('#main'),/送る準備ができました（ファイル2個）。.*Excelは「ダウンロード」に保存しました。送る画面でExcelも添付してください。/);
   assert.ok(await overflow(p)<=0,'overflow');if(process.env.SHOT)await p.locator('.panel').first().screenshot({path:process.env.SHOT});await p.locator('[data-act=rsharego]').click();await p.waitForFunction(()=>!TS.ui.rReady)}
  else await p.waitForFunction(()=>window.__share.length===1&&!TS.ui.rPrep);
  const names=await p.evaluate(()=>window.__names);assert.ok(names.every(n=>n.length===2&&n.every(x=>!/\.xlsx$/.test(x))),'only the PDFs are shared: '+JSON.stringify(names));
  assert.equal(await p.locator('.dl a').count(),0,'not the save list');
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('Excelだけ渡せない端末で、添付がない精算書は今までどおり保存の一覧',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),'android');
  await p.locator('[data-rshare]').first().click();await p.locator('.dl a').first().waitFor();assert.deepEqual(await p.evaluate(()=>window.__share),[]);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await browser.close();server.close();console.log('OK',results.length);
})().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
