/* v1.50.217 2台目の端末を「見るだけの端末」にする。Synthetic fixtures only（架空の名前・番号）。Googleには問い合わせない（まねの表計算） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.VO={get db(){return DB},get ui(){return ui},render,save,go,dataSync,CASE_DEFAULTS,RECEIPT_DEFAULTS,setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize();backupPhotos=async()=>({done:0,fail:0})}};';
const SHEET='synthetic-view-only-sheet-001';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const store={[SHEET]:{'案件':[],'入金':[],'立替':[],'情報':[['項目','値']],'ToDo':[]}};
async function device(){
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 const J=(r,o,st=200)=>r.fulfill({status:st,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
 const tabOf=x=>{let t=decodeURIComponent(x).replace(/!.*$/,'');if(t.startsWith("'"))t=t.slice(1,-1).replace(/''/g,"'");return t};
 const log=[];
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname!=='sheets.googleapis.com')return J(r,{});
  const m=decodeURIComponent(u.pathname).match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/),id=m[1],rest=m[2],method=r.request().method();
  const sh=store[id];if(!sh)return J(r,{error:{code:404}},404);log.push({id,rest,method});
  if(rest===''&&method==='GET')return J(r,{sheets:Object.keys(sh).map(title=>({properties:{title,sheetId:1,gridProperties:{rowCount:1000,columnCount:40}}}))});
  if(rest===':batchUpdate'){for(const q of r.request().postDataJSON().requests||[]){if(q.addSheet)sh[q.addSheet.properties.title]=[];if(q.updateCells)sh['案件']=q.updateCells.rows.map(x=>(x.values||[]).map(v=>v.userEnteredValue?String(Object.values(v.userEnteredValue)[0]):''))}return J(r,{})}
  if(rest==='/values:batchGet'){const rs=u.searchParams.getAll('ranges').map(tabOf);if(rs.some(t=>!(t in sh)))return J(r,{error:{code:400,message:'Unable to parse range'}},400);return J(r,{valueRanges:rs.map(t=>({values:sh[t]}))})}
  const v=rest.match(/^\/values\/([^:]+)(:clear|:append)?$/);if(v){const t=tabOf(v[1]);if(v[2]===':clear'){sh[t]=[];return J(r,{})}const vals=r.request().postDataJSON().values.map(x=>{const a=x.map(y=>y==null?'':String(y));while(a.length&&a[a.length-1]==='')a.pop();return a}).filter(x=>x.length);if(v[2]===':append')sh[t]=(sh[t]||[]).concat(vals);else sh[t]=vals;return J(r,{updatedRows:vals.length})}
  return J(r,{});
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.VO);
 await p.evaluate(SHEET=>{VO.setup();const x=VO.db.settings.data;x.ob={legacy:true};x.sheetId=SHEET;VO.db.settings.rcpt.name='見本 太郎';VO.save()},SHEET);
 return {c,p,errors,log};
}
const addCase=(p,id,prop)=>p.evaluate(([id,prop])=>{VO.db.cases.push(Object.assign(VO.CASE_DEFAULTS(),{id,company:'CP',type:'reno',stage:'new',client:'見本管理',clientKind:'管理会社',property:prop,room:'101',tantou:'見本 太郎',receivedAt:new Date().toISOString()}));VO.save()},[id,prop]);
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const phone=await device();
 await addCase(phone.p,'MHN-0001','見本荘A');
 await phone.p.evaluate(()=>{VO.db.receipts.push(Object.assign(VO.RECEIPT_DEFAULTS(),{id:'R-0001',date:'2026-12-01',payee:'見本パーキング',item:'駐車場代',cat:'駐車場代',amount:300,company:'CP',method:'立替',status:'未提出',photos:[]}));VO.save()});
 await phone.p.evaluate(async()=>{await VO.dataSync(()=>{})});
 assert.ok(store[SHEET]['案件'].length>=2,'the phone wrote its case: '+JSON.stringify(store[SHEET]['案件']).slice(0,200));
 const pc=await device();
 await check('2台目（記録が空）：同期は止まり、「見るだけの端末にする」をすすめる。押すと共有の記録を読み込む',async()=>{
  const st=await pc.p.evaluate(async()=>{const s=[];await VO.dataSync((n,ok,m)=>s.push([n,ok]));return s});
  assert.ok(st.some(x=>x[0]==='共有の記録シートの確認'&&x[1]===false),'stopped: '+JSON.stringify(st));
  await pc.p.evaluate(()=>{VO.ui.gsync={rows:[]};VO.go('home')});
  assert.match(await pc.p.textContent('main'),/ほかの端末（スマホなど）でも使っていますか？/);
  await pc.p.click('[data-act=sgview]');await pc.p.waitForFunction(()=>!VO.ui.sgBusy);assert.match(await pc.p.evaluate(()=>VO.ui.sgDone),/見るだけの端末」にしました/);assert.equal(await pc.p.evaluate(()=>VO.db.settings.data.viewOnlyDevice),true);await pc.p.evaluate(()=>VO.render());
  assert.equal(await pc.p.evaluate(()=>VO.db.cases.map(c=>c.id).join()),'MHN-0001');assert.equal(await pc.p.evaluate(()=>VO.db.receipts.map(r=>r.id).join()),'R-0001');
  assert.match(await pc.p.textContent('main'),/見るだけの端末（入力はスマホで）/);
  assert.equal(await pc.p.evaluate(()=>document.querySelector('header [data-act="new"]').hidden),true,'no 受付 button');
 });
 await check('見るだけの端末の同期：記録シートに書かず、スマホで入れた分を読み直す',async()=>{
  await addCase(phone.p,'MHN-0002','見本荘B');await phone.p.evaluate(async()=>{await VO.dataSync(()=>{})});
  const mark=pc.log.length;const st=await pc.p.evaluate(async()=>{const s=[];await VO.dataSync((n,ok,m)=>s.push([n,ok,m]));return s});
  const writes=pc.log.slice(mark).filter(x=>x.method!=='GET');assert.deepEqual(writes,[],'no writes from the view-only device');
  assert.ok(st.some(x=>x[0]==='見るだけの端末'&&x[1]===true&&/案件2件/.test(x[2])),JSON.stringify(st));
  assert.equal(await pc.p.evaluate(()=>VO.db.cases.map(c=>c.id).sort().join()),'MHN-0001,MHN-0002');
 });
 await check('見るだけの端末：受付・領収書の登録・案件の更新は止めて「入力はスマホで」',async()=>{
  await pc.p.evaluate(()=>VO.go('home'));
  await pc.p.evaluate(()=>{const b=document.createElement('button');b.dataset.act='new';b.id='t-new';document.querySelector('main').appendChild(b)});
  await pc.p.click('#t-new');assert.notEqual(await pc.p.evaluate(()=>VO.ui.view),'new','new case form not opened');
  assert.match(await pc.p.textContent('#toast'),/この端末は見るだけです/);
  await pc.p.evaluate(()=>VO.go('rcpt'));const rf=pc.p.locator('[data-nav=rform]').first();if(await rf.count()){await rf.click();assert.notEqual(await pc.p.evaluate(()=>VO.ui.view),'rform')}
  assert.equal(await pc.p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,'no overflow');
  if(process.env.SHOT){await pc.p.evaluate(()=>{VO.go('home');window.scrollTo(0,0)});await pc.p.screenshot({path:process.env.SHOT})}
 });
 await check('設定から見るだけをやめると、また書く（1台で使う人向け）。スマホ（ふつうの端末）は今までどおり書く',async()=>{
  await pc.p.evaluate(()=>{VO.db.settings.data.viewOnlyDevice=false;VO.save()});
  const mark=pc.log.length;await pc.p.evaluate(async()=>{await VO.dataSync(()=>{})});
  assert.ok(pc.log.slice(mark).some(x=>x.method!=='GET'),'writes again');
  assert.deepEqual(phone.errors,[]);assert.deepEqual(pc.errors,[]);
 });
 await phone.c.close();await pc.c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
