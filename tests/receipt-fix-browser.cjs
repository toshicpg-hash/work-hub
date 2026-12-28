/* v1.50.231 運営企画室から立替を直す。Synthetic fixtures only（架空の支払先・番号・金額）。Googleには問い合わせない（まねの表計算） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.RF={get db(){return DB},get ui(){return ui},render,save,go,rfPanel,rfCheck,rfSend,receiptFixSync,rfNotice,rfShared,sharedReceiptCard,RECEIPT_DEFAULTS,setSG(gs){scopeSharedReceiptGroups=()=>gs},setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize()}};';
const SHEET='synthetic-receipt-fix-staff-01';
const store={[SHEET]:{'立替':[['受付ID']]}};
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 const J=(r,o,st=200)=>r.fulfill({status:st,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
 const tabOf=x=>{let t=decodeURIComponent(x).replace(/!.*$/,'');if(t.startsWith("'"))t=t.slice(1,-1).replace(/''/g,"'");return t};
 const colN=s=>s.charCodeAt(0)-65;
 await c.route('**/*',async r=>{const u=new URL(r.request().url()),method=r.request().method();
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname!=='sheets.googleapis.com')return J(r,{});
  const m=decodeURIComponent(u.pathname).match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/),id=m[1],rest=m[2],sh=store[id];if(!sh)return J(r,{error:{code:404}},404);
  if(rest===''&&method==='GET')return J(r,{sheets:Object.keys(sh).map((title,i)=>({properties:{title,sheetId:i+1}}))});
  if(rest===':batchUpdate'){for(const q of r.request().postDataJSON().requests||[])if(q.addSheet)sh[q.addSheet.properties.title]=[];return J(r,{})}
  if(rest==='/values:batchGet'){const rs=u.searchParams.getAll('ranges').map(tabOf);return J(r,{valueRanges:rs.map(t=>({values:sh[t]||[]}))})}
  if(rest==='/values:batchUpdate'){for(const d of r.request().postDataJSON().data||[]){const t=tabOf(d.range);sh[t]=d.values.map(x=>x.map(String))}return J(r,{})}
  if(rest==='/values:batchClear')return J(r,{});
  const v=rest.match(/^\/values\/(.+?)(:append|:clear)?$/);if(v){const raw=decodeURIComponent(v[1]),t=tabOf(raw);if(v[2]===':clear')return J(r,{});const vals=r.request().postDataJSON().values.map(x=>x.map(y=>y==null?'':String(y)));
   sh[t]=sh[t]||[];if(v[2])sh[t].push(vals[0]);else{const cell=(raw.split('!')[1]||'A1').split(':')[0],col=colN(cell),row=Number(cell.slice(1))-1;vals.forEach((vr,i)=>{while(sh[t].length<=row+i)sh[t].push([]);vr.forEach((x,j)=>{sh[t][row+i][col+j]=x})})}return J(r,{})}
  return J(r,{});
 });

 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.RF);
 await p.evaluate(()=>RF.setup());
 /* 社長の端末に見える社員の立替（架空） */
 const sh=(id,o)=>Object.assign({key:SHEET+'|'+id+'|0',sourceId:SHEET,id,owner:'見本 次郎',date:'2026-12-03',payee:'見本商店',item:'見本の品',category:'材料費',amount:1000,company:'AT',method:'立替',status:'精算済',claimNo:'AT-20261221-01',links:[]},o||{});
 const S1=sh('R-0901'),S2=sh('R-0902',{status:'提出済',claimNo:'AT-20261227-01',amount:3528,category:'材料費'}),S3=sh('R-0903',{status:'精算済',amount:500});
 const rows=()=>store[SHEET]['立替の直し'];
 await check('社長の端末：精算済みは費目だけ直せる（金額は止める）。入れ間違い・同じ値も止める',async()=>{
  const r=await p.evaluate(([a,b])=>[RF.rfCheck(a,{what:'cat',cat:'駐車場代'}),RF.rfCheck(a,{what:'amount',amount:'900'}),RF.rfCheck(a,{what:'cat',cat:'材料費'}),RF.rfCheck(b,{what:'amount',amount:'3,523'}),RF.rfCheck(b,{what:'amount',amount:'0'}),RF.rfCheck(b,{what:'cat',cat:'パーキング代'})],[S1,S2]);
  assert.equal(r[0],'');assert.match(r[1],/精算済みの金額は直せません/);assert.match(r[2],/同じ費目/);assert.equal(r[3],'');assert.match(r[4],/1円以上/);assert.match(r[5],/費目を選んで/);
 });
 await check('社長の端末の画面：社員の立替に「運営企画室から直す」→確認で直す前と後を並べる→送ると記録シートの「立替の直し」に1行（送るまでは書かない）。400pxではみ出さない',async()=>{
  await p.evaluate(gs=>{RF.db.settings.data.admin=true;RF.setSG(gs);RF.ui.rScope='shared';RF.go('rcpt',{rScope:'shared'});},[{source:{s:{sheetId:SHEET,name:'見本 次郎'}},state:'ready',rows:[S1,S2,S3],summary:{}}]);
  const panel=await p.evaluate(r=>{const d=document.createElement('div');d.id='rfx';d.innerHTML=RF.rfPanel(r);document.querySelector('main').prepend(d);return d.innerHTML},S1);
  assert.match(panel,/運営企画室から直す/);
  assert.match(await p.evaluate(r=>RF.sharedReceiptCard(r),S1),/data-rfopen=/,'button sits in the shared card');
  assert.doesNotMatch(await p.evaluate(r=>{RF.db.settings.data.admin=false;const h=RF.sharedReceiptCard(r);RF.db.settings.data.admin=true;return h},S1),/data-rfopen=/,'not for viewers');
  await p.click('#rfx [data-rfopen]');assert.equal(await p.evaluate(()=>RF.ui.rfOpen),S1.key);
  await p.evaluate((r=>{let d=document.getElementById('rfx');if(!d){d=document.createElement('div');d.id='rfx';document.querySelector('main').prepend(d)}d.innerHTML=RF.rfPanel(r)}),S1);
  assert.equal(await p.locator('#rfx [data-rfwhat="amount"]').isDisabled(),true,'amount disabled for settled');
  await p.selectOption('#rf_cat','駐車場代');await p.click('#rfx [data-act="rfcheck"]');
  await p.evaluate((r=>{let d=document.getElementById('rfx');if(!d){d=document.createElement('div');d.id='rfx';document.querySelector('main').prepend(d)}d.innerHTML=RF.rfPanel(r)}),S1);
  const t=await p.textContent('#rfx');assert.match(t,/この内容で送りますか/);assert.match(t,/材料費/);assert.match(t,/駐車場代/);assert.match(t,/精算済みです。費目だけを直します/);assert.match(t,/本人に「精算書」から送り直してもらいます/);
  assert.equal(rows(),undefined,'not written before 送る');
  if(process.env.RF_SHOT)await p.locator('#rfx').screenshot({path:process.env.RF_SHOT});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  await p.click('#rfx [data-act="rfsend"]');await p.waitForFunction(()=>!RF.ui.rfBusy);
  assert.deepEqual(rows()[0],['直しID','受付ID','直す項目','前の値','新しい値','送ったときの状態','送ったときの精算書番号','依頼日','状態','反映日','結果']);
  assert.deepEqual(rows()[1].slice(1,9),['R-0901','費目','材料費','駐車場代','精算済','AT-20261221-01',rows()[1][7],'未反映']);
  await p.evaluate(()=>document.getElementById('rfx')?.remove());
 });
 await check('社長の端末：提出済みの金額の直しと、精算済みの費目の直しを送る',async()=>{
  await p.evaluate(async([b,c])=>{await RF.rfSend(b,{what:'amount',amount:'3523'});await RF.rfSend(c,{what:'cat',cat:'交通費'})},[S2,S3]);
  assert.equal(rows().length,4);assert.deepEqual(rows()[2].slice(1,7),['R-0902','金額','3528','3523','提出済','AT-20261227-01']);
 });
 await check('本人の端末：費目は精算済みでも直り（金額・精算書番号・状態はそのまま）、金額は提出済みの1件を差戻しにしてから直す。履歴とお知らせに残る',async()=>{
  const r=await p.evaluate(async SHEET=>{const D=RF.db,R=o=>Object.assign(RF.RECEIPT_DEFAULTS(),o);D.settings.data.admin=false;
   D.receipts=[R({id:'R-0901',method:'立替',cat:'材料費',amount:1000,status:'精算済',claimNo:'AT-20261221-01',company:'AT',date:'2026-12-03',payee:'見本商店'}),
    R({id:'R-0902',method:'立替',cat:'材料費',amount:3528,status:'提出済',claimNo:'AT-20261227-01',company:'AT',date:'2026-12-23',payee:'見本商店'}),
    R({id:'R-0903',method:'立替',cat:'駐車場代',amount:500,status:'精算済',claimNo:'AT-20261221-01',company:'AT',date:'2026-12-04',payee:'見本パーク'})];
   const res=await RF.receiptFixSync(SHEET);return {res,rs:D.receipts,news:D.settings.data.receiptFixNews}},SHEET);
  assert.deepEqual(r.res,{applied:2,skipped:0,failed:1});
  const [a,b,c]=r.rs;
  assert.equal(a.cat,'駐車場代');assert.equal(a.amount,1000);assert.equal(a.status,'精算済');assert.equal(a.claimNo,'AT-20261221-01');assert.match(a.edits[0].label,/運営企画室が直しました/);
  assert.equal(b.status,'差戻し');assert.equal(b.returnedFrom,'AT-20261227-01');assert.equal(b.claimNo,'');assert.equal(b.amount,3523);assert.equal(b.edits.length,2);
  assert.equal(c.cat,'駐車場代','changed meanwhile: not overwritten');
  assert.deepEqual(rows().slice(1).map(x=>x[8]),['反映済','反映済','反映できず']);assert.match(rows()[3][10],/費目が送ったときと違います/);
  assert.equal(r.news.length,2);assert.ok(r.news.some(n=>n.redo));
 });
 await check('もう一度同期しても二重に直さない。精算済みの金額の直しは「反映できず」',async()=>{
  rows().push(['F-x1','R-0901','金額','1000','900','精算済','AT-20261221-01','2026-12-28','未反映','','']);
  const r=await p.evaluate(async SHEET=>{const res=await RF.receiptFixSync(SHEET);return {res,e:RF.db.receipts[0].edits.length,amt:RF.db.receipts[0].amount}},SHEET);
  assert.deepEqual(r.res,{applied:0,skipped:0,failed:1});assert.equal(r.e,1);assert.equal(r.amt,1000);assert.match(rows()[4][10],/精算済みのため/);
 });
 await check('本人のホームにお知らせ（差戻しの案内つき）が出て、「確認しました」で消える。エラーなし',async()=>{
  await p.evaluate(()=>{RF.go('home');RF.render()});await p.waitForSelector('.rfnews');
  const t=await p.textContent('.rfnews');assert.match(t,/運営企画室が、立替を直しました（2件）/);assert.match(t,/精算書を作り直して、経理に送ってください/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  if(process.env.RF_SHOT2)await p.locator('.rfnews').screenshot({path:process.env.RF_SHOT2});
  await p.click('.rfnews [data-act="rfseen"]');assert.equal(await p.$('.rfnews'),null);assert.deepEqual(errors,[]);
 });
 await check('精算済みの立替の費目だけを直したときも、お知らせに「精算書 AT-… の費目を直しました。…送り直してください」が出る',async()=>{
  store[SHEET]['立替の直し'].push(['F-y1','R-0903','費目','駐車場代','交通費','精算済','AT-20261221-01','2026-12-28','未反映','','']);
  await p.evaluate(async SHEET=>{await RF.receiptFixSync(SHEET);RF.go('home');RF.render()},SHEET);await p.waitForSelector('.rfnews');
  const t=await p.textContent('.rfnews');assert.match(t,/精算書 AT-20261221-01 の費目を直しました。「領収書」→「精算書」から「Excelと添付を送る」をもう一度押して、経理に送り直してください。/);
  assert.doesNotMatch(t,/差戻し/);assert.equal(await p.evaluate(()=>RF.db.receipts[2].cat),'交通費');assert.deepEqual(errors,[]);
 });
 await c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
