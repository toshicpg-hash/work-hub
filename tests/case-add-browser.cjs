/* v1.50.233 運営企画室から案件を入れる（試し）。Synthetic fixtures only（架空の支払先・番号・金額）。Googleには問い合わせない（まねの表計算） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.CA={get db(){return DB},get ui(){return ui},render,save,go,caPanel,caCheck,caSend,caseAddSync,caNotice,CASE_DEFAULTS,setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize()}};';
const SHEET='synthetic-case-add-staff-01';
const store={[SHEET]:{'案件':[['受付番号']]}};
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
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CA);
 await p.evaluate(SHEET=>{CA.setup();const d=CA.db.settings.data;d.admin=true;d.staff=[{name:'見本 次郎',email:'test-b@example.com',sheetId:SHEET,company:'CPY',role:'GM',gmCo:'CPY'}];CA.save()},SHEET);
 const rows=()=>store[SHEET]['案件の追加'];
 await check('社長の端末：会社の動きに「運営企画室から案件を入れる（試し）」。入れ忘れは止める',async()=>{
  await p.evaluate(()=>{CA.go('company')});await p.waitForSelector('[data-fold="caadd"], details');
  assert.match(await p.textContent('main'),/運営企画室から案件を入れる（試し）/);
  const r=await p.evaluate(SHEET=>[CA.caCheck({to:'',co:'CPY',type:'teiki',prop:'x',date:'2026-12-01'}),CA.caCheck({to:SHEET,co:'CPY',type:'teiki',prop:'',date:'2026-12-01'}),CA.caCheck({to:SHEET,co:'CPY',type:'teiki',prop:'見本荘',date:'',}),CA.caCheck({to:SHEET,co:'CPY',type:'teiki',prop:'見本荘',date:'2027-01-01',amt:'abc'}),CA.caCheck({to:SHEET,co:'CPY',type:'teiki',prop:'見本荘',date:'2027-01-01',amt:'33,000'})],SHEET);
  assert.match(r[0],/入れる先/);assert.match(r[1],/物件/);assert.match(r[2],/受注日/);assert.match(r[3],/受注額/);assert.equal(r[4],'');
 });
 await check('画面で入れて確認→送る。送るまでは書かない。送ると入れる先の記録シートの「案件の追加」に1行。400pxではみ出さない',async()=>{
  await p.evaluate(()=>{document.querySelectorAll('details').forEach(d=>{if(d.querySelector('#ca_to'))d.open=true})});
  await p.selectOption('#ca_to',SHEET);await p.selectOption('#ca_co','CPY');await p.selectOption('#ca_type','teiki');
  await p.fill('#ca_client','見本管理');await p.fill('#ca_prop','見本荘');await p.fill('#ca_room','共用部');await p.fill('#ca_job','99001');await p.fill('#ca_date','2027-01-01');await p.fill('#ca_amt','33,000');
  await p.click('[data-act="cacheck"]');await p.waitForSelector('[data-act="casend"]');
  const t=await p.textContent('.panel.ca');assert.match(t,/この内容で送りますか/);assert.match(t,/見本 次郎/);assert.match(t,/33,000円/);assert.match(t,/99001/);
  assert.equal(rows(),undefined);
  if(process.env.CA_SHOT)await p.locator('.panel.ca').screenshot({path:process.env.CA_SHOT});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  await p.click('[data-act="casend"]');await p.waitForFunction(()=>!CA.ui.caBusy);
  assert.match(await p.textContent('.panel.ca'),/送りました/);
  assert.deepEqual(rows()[0],['追加ID','入れる先','会社','種類','依頼元','物件','部屋','仕事番号','受注日','受注額','依頼日','状態','反映日','結果']);
  assert.deepEqual(rows()[1].slice(1,10),['見本 次郎','CPY','定期清掃','見本管理','見本荘','共用部','99001','2027-01-01','33000']);assert.equal(rows()[1][11],'未反映');
 });
 await check('仕事番号なしの1件も送る',async()=>{
  await p.evaluate(SHEET=>CA.caSend({to:SHEET,co:'CPY',type:'teiki',client:'',prop:'見本ハイツ',room:'',job:'',date:'2027-01-01',amt:''}),SHEET);assert.equal(rows().length,3);
 });
 await check('本人の端末：同期で本人の受付番号の案件ができる（仕事番号ありは引渡済、なしは受注・引渡待ち）。案件の記録とお知らせに残る。結果に受付番号',async()=>{
  const r=await p.evaluate(async SHEET=>{const D=CA.db;D.settings.data.admin=false;D.settings.rcpt.name='見本 次郎';D.cases=[];D.seq=7;const res=await CA.caseAddSync(SHEET);return {res,cs:D.cases,news:D.settings.data.caseAddNews}},SHEET);
  assert.deepEqual(r.res,{applied:2,failed:0});
  const a=r.cs.find(c=>c.jobNo==='99001'),b=r.cs.find(c=>!c.jobNo);
  assert.equal(a.id,'U-0008');assert.equal(a.stage,'handed');assert.equal(a.type,'teiki');assert.equal(a.company,'CPY');assert.equal(a.orderDate,'2027-01-01');assert.equal(a.handedDate,'2027-01-01');assert.equal(a.orderAmount,33000);assert.equal(a.tantou,'見本 次郎');assert.equal(a.room,'共用部');assert.match(a.caseFix[0].text,/運営企画室が入れた案件/);
  assert.equal(b.stage,'won');assert.equal(b.orderAmount,null);
  assert.deepEqual(rows().slice(1).map(x=>[x[11],x[13]]),[['反映済','U-0008'],['反映済','U-0009']]);
  assert.equal(r.news.length,2);
 });
 await check('もう一度同期しても二重に作らない。同じ仕事番号の案件がもうあれば作らずに「反映できず」',async()=>{
  rows().push(['A-x1','見本 次郎','CPY','定期清掃','','見本荘','共用部','99001','2027-02-01','33000','2026-12-28','未反映','','']);
  const r=await p.evaluate(async SHEET=>{const res=await CA.caseAddSync(SHEET);return {res,n:CA.db.cases.length}},SHEET);
  assert.deepEqual(r.res,{applied:0,failed:1});assert.equal(r.n,2);assert.equal(rows()[3][11],'反映できず');assert.match(rows()[3][13],/同じ仕事番号の案件がもうあります（U-0008）/);
 });
 await check('本人のホームにお知らせが出て、「確認しました」で消える。エラーなし',async()=>{
  await p.evaluate(()=>{CA.go('home');CA.render()});await p.waitForSelector('.canews');
  assert.match(await p.textContent('.canews'),/運営企画室が、あなたの案件を入れました（2件）/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  await p.click('.canews [data-act="caseen"]');assert.equal(await p.$('.canews'),null);assert.deepEqual(errors,[]);
 });
 await c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
