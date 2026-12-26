/* v1.50.219 2台で使う（スマホとPC）：同期で2台の記録を合わせる。Synthetic fixtures only（架空の名前・番号）。
   Googleには問い合わせない（まねの表計算とドライブ。2台は同じGoogleアカウント＝同じドライブ） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.TD={get db(){return DB},get ui(){return ui},render,save,go,dataSync,rMakeClaim,photoGet,photoPut,CASE_DEFAULTS,RECEIPT_DEFAULTS,setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize();backupPhotos=async()=>({done:0,fail:0});gSyncAll=async()=>{TD.steps=[];await dataSync((n,ok,m)=>TD.steps.push([n,ok,m]))}}};';
const SHEET='synthetic-two-device-sheet-001';
let server,browser,origin,fileSeq=0;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const store={[SHEET]:{'案件':[],'入金':[],'立替':[],'情報':[['項目','値']],'ToDo':[]}};
const files=[];/* まねのドライブ：{id,name,appProperties} */
async function device(ua){
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block',userAgent:ua});
 const J=(r,o,st=200)=>r.fulfill({status:st,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
 const tabOf=x=>{let t=decodeURIComponent(x).replace(/!.*$/,'');if(t.startsWith("'"))t=t.slice(1,-1).replace(/''/g,"'");return t};
 const log=[];
 await c.route('**/*',async r=>{const u=new URL(r.request().url()),method=r.request().method();
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname==='www.googleapis.com'&&u.pathname.startsWith('/drive/v3/files')){
   log.push({drive:true,path:u.pathname,method});
   if(u.pathname==='/drive/v3/files'&&method==='GET'){const q=u.searchParams.get('q')||'',m=q.match(/key='hubTwoDev' and value='([^']*)'/);return J(r,{files:files.filter(f=>m&&f.appProperties&&f.appProperties.hubTwoDev===m[1]).map(f=>({id:f.id,name:f.name,createdTime:'2026-12-21T00:00:00Z'}))})}
   if(u.pathname==='/drive/v3/files'&&method==='POST'){const b=r.request().postDataJSON(),id='synthetic-twodev-file-'+(++fileSeq);files.push({id,name:b.name,appProperties:b.appProperties});store[id]={'シート1':[]};return J(r,{id,name:b.name})}
   if(u.searchParams.get('alt')==='media')return r.fulfill({status:200,contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:'SYNTHETIC-JPEG-'+u.pathname.split('/').pop()});
   if(/\/permissions$/.test(u.pathname))return J(r,{permissions:[{id:'1',type:'user',role:'owner',emailAddress:'owner@example.invalid'}]});
   return J(r,{});
  }
  if(u.hostname!=='sheets.googleapis.com')return J(r,{});
  const m=decodeURIComponent(u.pathname).match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/),id=m[1],rest=m[2];
  const sh=store[id];if(!sh)return J(r,{error:{code:404}},404);log.push({id,rest,method});
  if(rest===''&&method==='GET')return J(r,{sheets:Object.keys(sh).map((title,i)=>({properties:{title,sheetId:i+1,gridProperties:{rowCount:1000,columnCount:40}}}))});
  if(rest===':batchUpdate'){for(const q of r.request().postDataJSON().requests||[]){
    if(q.updateSheetProperties){const t=Object.keys(sh)[q.updateSheetProperties.properties.sheetId-1],nt=q.updateSheetProperties.properties.title;const v=sh[t];delete sh[t];sh[nt]=v}
    if(q.addSheet)sh[q.addSheet.properties.title]=[];
    if(q.updateCells)sh['案件']=q.updateCells.rows.map(x=>(x.values||[]).map(v=>v.userEnteredValue?String(Object.values(v.userEnteredValue)[0]):''))}return J(r,{})}
  if(rest==='/values:batchGet'){const rs=u.searchParams.getAll('ranges').map(tabOf);if(rs.some(t=>!(t in sh)))return J(r,{error:{code:400,message:'Unable to parse range'}},400);return J(r,{valueRanges:rs.map(t=>({values:sh[t]}))})}
  const v=rest.match(/^\/values\/([^:]+)(:clear|:append)?$/);if(v){const t=tabOf(v[1]);if(v[2]===':clear'){sh[t]=[];return J(r,{})}const vals=r.request().postDataJSON().values.map(x=>{const a=x.map(y=>y==null?'':String(y));while(a.length&&a[a.length-1]==='')a.pop();return a}).filter(x=>x.length);if(v[2]===':append')sh[t]=(sh[t]||[]).concat(vals);else sh[t]=vals;return J(r,{updatedRows:vals.length})}
  return J(r,{});
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.TD);
 await p.evaluate(SHEET=>{TD.setup();const x=TD.db.settings.data;x.ob={legacy:true};x.sheetId=SHEET;TD.db.settings.rcpt.name='見本 太郎';TD.save()},SHEET);
 return {c,p,errors,log};
}
const addCase=(p,prop,extra)=>p.evaluate(([prop,extra])=>{TD.db.seq=(TD.db.seq||0)+1;const id='MHN-'+String(TD.db.seq).padStart(4,'0');TD.db.cases.push(Object.assign(TD.CASE_DEFAULTS(),{id,company:'CP',type:'reno',stage:'new',client:'見本管理',clientKind:'管理会社',property:prop,room:'101',tantou:'見本 太郎',receivedAt:new Date().toISOString()},extra||{}));TD.save();return id},[prop,extra]);
const sync=p=>p.evaluate(async()=>{const s=[];await TD.dataSync((n,ok,m)=>s.push([n,ok,m]));return s});
const caseOf=(p,id)=>p.evaluate(id=>TD.db.cases.find(c=>c.id===id)||null,id);
const ids=(p,k)=>p.evaluate(k=>TD.db[k].map(x=>x.id).sort().join(),k);
const sheetCaseIds=()=>store[SHEET]['案件'].slice(1).map(r=>r[0]).sort().join();
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const phone=await device('Mozilla/5.0 (Linux; Android 14; Synthetic) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36');
 const A=await addCase(phone.p,'見本荘A',{note:'スマホで書いたメモ（記録シートには送らない）'});
 await phone.p.evaluate(()=>{TD.db.receipts.push(Object.assign(TD.RECEIPT_DEFAULTS(),{id:'R-0001',date:'2026-12-01',payee:'見本パーキング',item:'駐車場代',cat:'駐車場代',amount:300,company:'CP',method:'立替',status:'未提出',photos:[],createdAt:new Date().toISOString()}));TD.db.receipts.push(Object.assign(TD.RECEIPT_DEFAULTS(),{id:'R-0002',date:'2026-12-02',payee:'見本文具',item:'文具',cat:'消耗品費',amount:500,company:'CP',method:'立替',status:'未提出',photos:['synthetic-photo-key-1'],drive:{'synthetic-photo-key-1':{id:'synthetic-drive-photo-1',link:'https://example.invalid/p1'}},createdAt:new Date().toISOString()}));TD.db.rseq=2;TD.db.todos.push({id:'T100',title:'見本の確認（架空）',due:'2026-12-25',tantou:'見本 太郎',done:false});TD.save()});
 await check('2台で使うにしていない端末は、今までどおり（ドライブに控えを作らない）',async()=>{
  await sync(phone.p);assert.equal(phone.log.filter(x=>x.drive).length,0);assert.equal(files.length,0);assert.equal(sheetCaseIds(),A);
 });
 await check('スマホで「2台で使うを始める」→同期で、自分のドライブに控え（メモも入る）を作る',async()=>{
  await phone.p.evaluate(()=>{TD.go('stats');document.querySelectorAll('details').forEach(d=>d.open=true)});await phone.p.click('[data-act=twodevon]');
  await phone.p.waitForFunction(()=>TD.db.settings.data.twoDev&&TD.db.settings.data.twoDev.on===true);assert.equal(await phone.p.evaluate(()=>TD.db.settings.data.twoDev.join),false);
  const st=await sync(phone.p);const s=st.find(x=>x[0].startsWith('2台の記録を合わせる'));assert.ok(s&&s[1],JSON.stringify(st));
  assert.equal(files.length,1);assert.match(files[0].name,/^HUB 記録の控え（2台用）_見本 太郎$/);assert.equal(files[0].appProperties.hubTwoDev,SHEET);
  const f=store[files[0].id];assert.ok(f['控え']&&f['情報'],'tabs');assert.match(f['控え'].map(r=>r[1]).join(''),/スマホで書いたメモ/);
  assert.equal(Object.fromEntries(f['情報'].slice(1))['端末'],'スマホ');
 });
 const pc=await device('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36');
 await check('PC（記録が空）：同期は止まり「2台で使う：もう1台の記録を全部読み込む」→メモまで全部入る',async()=>{
  const st=await sync(pc.p);assert.ok(st.some(x=>x[0]==='共有の記録シートの確認'&&x[1]===false),'guard stops: '+JSON.stringify(st));
  await pc.p.evaluate(()=>{TD.ui.gsync={rows:[]};TD.go('home')});
  assert.match(await pc.p.textContent('main'),/もう1台（スマホなど）で「2台で使う」を始めていますか？/);
  await pc.p.click('[data-act=sgtwodev]');await pc.p.waitForFunction(()=>TD.steps&&TD.steps.length>3,null,{timeout:20000});
  assert.equal(await ids(pc.p,'cases'),A);assert.equal(await ids(pc.p,'receipts'),'R-0001,R-0002');
  assert.equal((await caseOf(pc.p,A)).note,'スマホで書いたメモ（記録シートには送らない）');
  assert.ok(await pc.p.evaluate(()=>TD.db.todos.some(t=>t.id==='T100')));
  assert.ok(TDsteps(await pc.p.evaluate(()=>TD.steps)).some(x=>x[0].startsWith('2台の記録を合わせる')&&x[1]&&/もう1台から 案件\+1・立替\+2・ToDo\+1/.test(x[2])));
  assert.equal(sheetCaseIds(),A,'sheet still has the phone case');
  assert.equal(await pc.p.evaluate(async()=>{const b=await TD.photoGet('synthetic-photo-key-1');return b?await b.text():null}),'SYNTHETIC-JPEG-synthetic-drive-photo-1','photo from the other device');
 });
 function TDsteps(x){return x||[]}
 await check('番号の予約：2台で同時に足した案件・立替・精算書の番号が重ならない（付け替えも起きない）。記録シートにも両方',async()=>{
  const C=await addCase(phone.p,'見本荘C'),B=await addCase(pc.p,'見本荘B');assert.notEqual(B,C,'different numbers from reserved blocks: '+B+' '+C);
  const resv=JSON.parse(Object.fromEntries(store[files[0].id]['情報'].slice(1))['番号の予約']);assert.equal(Object.keys(resv.dev).length,2);
  const blocks=Object.values(resv.dev).map(d=>d.case);assert.ok(blocks[0][1]<blocks[1][0]||blocks[1][1]<blocks[0][0],'blocks do not overlap '+JSON.stringify(blocks));
  const no1=await phone.p.evaluate(()=>{TD.db.receipts.push(Object.assign(TD.RECEIPT_DEFAULTS(),{id:'R-0090',date:'2026-12-03',payee:'見本の店',item:'見本',cat:'消耗品費',amount:100,company:'AT',method:'立替',status:'未提出',photos:[],createdAt:new Date().toISOString()}));return TD.rMakeClaim('AT',['R-0090'])});
  const no2=await pc.p.evaluate(()=>{TD.db.receipts.push(Object.assign(TD.RECEIPT_DEFAULTS(),{id:'R-0091',date:'2026-12-03',payee:'見本の店',item:'見本',cat:'消耗品費',amount:200,company:'AT',method:'立替',status:'未提出',photos:[],createdAt:new Date().toISOString()}));return TD.rMakeClaim('AT',['R-0091'])});
  assert.match(no1,/-01$/);assert.match(no2,/-51$/);assert.notEqual(no1,no2);
  await sync(phone.p);const st=await sync(pc.p);
  assert.ok(!st.some(x=>/付け替え/.test(x[2]||'')),JSON.stringify(st));
  const all=(await ids(pc.p,'cases')).split(',');assert.equal(all.length,3,all.join());assert.ok(all.includes(B)&&all.includes(C));
  await sync(phone.p);assert.equal(await ids(phone.p,'cases'),all.sort().join());assert.equal(sheetCaseIds(),all.sort().join());
  const C2=await addCase(phone.p,'見本荘D');assert.equal(Number(C2.slice(4)),Number(C.slice(4))+1,'phone keeps using its own block');
  await phone.p.evaluate(id=>{TD.db.cases=TD.db.cases.filter(c=>c.id!==id);TD.save()},C2);
 });
 await check('同じ案件の別の項目を2台で直すと両方残る。ToDoの完了はもう1台にも',async()=>{
  await phone.p.evaluate(id=>{const c=TD.db.cases.find(x=>x.id===id);c.note='スマホで直したメモ';TD.save()},A);
  await pc.p.evaluate(id=>{const c=TD.db.cases.find(x=>x.id===id);c.room='202';const t=TD.db.todos.find(x=>x.id==='T100');t.done=true;TD.save()},A);
  await sync(phone.p);await sync(pc.p);await sync(phone.p);
  for(const d of [phone,pc]){const c=await caseOf(d.p,A);assert.equal(c.note,'スマホで直したメモ');assert.equal(c.room,'202');assert.equal(await d.p.evaluate(()=>TD.db.todos.find(x=>x.id==='T100').done),true)}
 });
 await check('同じ項目を2台で違う内容に直したら、同期した端末の内容を残して知らせる',async()=>{
  await phone.p.evaluate(id=>{TD.db.cases.find(x=>x.id===id).room='301';TD.save()},A);await sync(phone.p);
  await pc.p.evaluate(id=>{TD.db.cases.find(x=>x.id===id).room='302';TD.save()},A);const st=await sync(pc.p);
  assert.equal((await caseOf(pc.p,A)).room,'302');assert.ok(st.some(x=>new RegExp('この端末の内容を残しました：'+A+'の部屋').test(x[2]||'')),JSON.stringify(st));
 });
 await check('v1.50.229 スマホで「法人カードを使う」・精算日・提出先・カードを入れると、PCの同期で同じになり「法人カード」タブが出る',async()=>{
  await phone.p.evaluate(()=>{const S=TD.db.settings.rcpt;S.useCard=true;S.payDays.CP=3;S.to.CPY='見本 経理（架空）';S.cards=[{id:'Ksp1',company:'CP',name:'見本カード（架空）',closeDay:0}];TD.save()});
  await sync(phone.p);await sync(pc.p);
  const v=await pc.p.evaluate(()=>{const S=TD.db.settings.rcpt;return [S.useCard,S.payDays.CP,S.to.CPY,S.cards.map(k=>k.name)]});
  assert.deepEqual(v,[true,3,'見本 経理（架空）',['見本カード（架空）']]);
  await pc.p.evaluate(()=>{TD.go('rcpt');TD.render()});assert.ok(await pc.p.locator('[data-rtab="card"]').count()>0,'card tab shows on the PC');
 });
 await check('スマホで消した立替は、PCの同期で消える',async()=>{
  await phone.p.evaluate(()=>{TD.db.receipts=TD.db.receipts.filter(r=>r.id!=='R-0001');TD.save()});await sync(phone.p);await sync(pc.p);
  assert.equal(await ids(pc.p,'receipts'),'R-0002,R-0090,R-0091');
 });
 await check('自分の前の書き込みがもう1台に上書きされていたら（保存の履歴にない）、どちらかにしかない記録を消さない',async()=>{
  const info=store[files[0].id]['情報'];const row=info.find(r=>r[0]==='保存の履歴');row[1]='lost-save-id';const sid=info.find(r=>r[0]==='保存ID');sid[1]='lost-save-id';
  await pc.p.evaluate(()=>{TD.db.cases.pop();TD.save()});const before=(await ids(phone.p,'cases')).split(',').length;
  await sync(pc.p);assert.equal((await ids(pc.p,'cases')).split(',').length,before,'not deleted in union mode');
 });
 await check('もう1台が同時に書いたときは、少し待って1回だけやり直す。続けて重なったら、書かずに止める（どちらも消さない）',async()=>{
  const f=store[files[0].id];
  await pc.p.exposeFunction('__bumpNode',()=>{f['情報'].find(r=>r[0]==='保存ID')[1]='other-device-save-'+Date.now()});
  await pc.p.evaluate(()=>{const g=window.fetch;window.__n=0;window.fetch=async(...a)=>{const r=await g(...a);if(window.__bumpTimes>window.__n&&/batchGet/.test(String(a[0]))&&/%E6%8E%A7%E3%81%88/.test(String(a[0]))){window.__n++;await window.__bumpNode()}return r};});
  await pc.p.evaluate(()=>{window.__n=0;window.__bumpTimes=1});let st=await sync(pc.p);let s=st.find(x=>x[0].startsWith('2台の記録を合わせる'));
  assert.ok(s&&s[1],'retry succeeded: '+JSON.stringify(st));
  const mark=pc.log.length;await pc.p.evaluate(()=>{window.__n=0;window.__bumpTimes=9});st=await sync(pc.p);s=st.find(x=>x[0].startsWith('2台の記録を合わせる'));
  assert.ok(s&&!s[1]&&/もう1台が同じときに同期していました/.test(s[2]),JSON.stringify(st));
  assert.ok(!pc.log.slice(mark).some(x=>x.id===SHEET&&x.method!=='GET'),'no sheet writes after the stop');
  await pc.p.evaluate(()=>{window.__bumpTimes=0});
 });
 await check('3台目（古い記録が残っている）で、まだ「2台で使う」にしないまま同期しても、記録シートを書き直さない',async()=>{
  const old=await device('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36');
  await old.p.evaluate(()=>{for(let i=0;i<5;i++){TD.db.seq++;TD.db.cases.push(Object.assign(TD.CASE_DEFAULTS(),{id:'MHN-09'+i+'0',company:'CP',type:'reno',stage:'new',client:'見本管理',clientKind:'管理会社',property:'古い見本荘'+i,room:'1',tantou:'見本 太郎',receivedAt:new Date().toISOString()}))}TD.save()});
  const before=JSON.stringify(store[SHEET]),mark=old.log.length;const st=await sync(old.p);
  assert.ok(st.some(x=>x[0]==='共有の記録シートの確認'&&x[1]===false&&/ほかの端末で「2台で使う」にしています/.test(x[2])),JSON.stringify(st));
  assert.equal(JSON.stringify(store[SHEET]),before,'sheet unchanged');assert.ok(!old.log.slice(mark).some(x=>x.id===SHEET&&x.method!=='GET'));
  await old.p.evaluate(()=>{TD.ui.gsync={rows:[]};TD.go('home')});assert.match(await old.p.textContent('main'),/2台で使う：もう1台の記録を全部読み込む/);
  assert.equal(await old.p.locator('[data-act=sgrestore]').count(),0);
  await old.p.click('[data-act=sgtwodev]');await old.p.waitForFunction(()=>TD.steps&&TD.steps.some(x=>x[0].startsWith('2台の記録を合わせる')),null,{timeout:20000});
  assert.ok(!(await ids(old.p,'cases')).includes('MHN-0900'),'stale records replaced by the backup');assert.ok(!store[files[0].id]['控え'].map(r=>r[1]).join('').includes('古い見本荘'),'stale records not added to the backup');
  assert.equal(await old.p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('workhub_proto_v1_before_twodev:')).length),1,'old records kept on the device');
  assert.equal(await old.p.evaluate(()=>TD.db.settings.data.twoDev.join),false);assert.deepEqual(old.errors,[]);await old.c.close();
 });
 await check('開き直したら「入力の前に同期を」と出る。同期すると消える。画面を離れると自動で合わせる',async()=>{
  const p2=await phone.c.newPage();const errs=[];p2.on('pageerror',e=>errs.push(e.message));await p2.goto(origin+'/');await p2.waitForFunction(()=>!!window.TD);await p2.evaluate(()=>{TD.setup();TD.go('home')});
  assert.match(await p2.textContent('main'),/2台で使う：もう1台で入力したかもしれません/);
  const order=await p2.evaluate(()=>{const s=document.getElementById('home-sync'),b=document.querySelector('.tdsync');return !!s&&!!b&&(s.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING)>0});assert.ok(order,'notice is below the sync button');
  await p2.evaluate(async()=>{await TD.dataSync(()=>{});TD.render()});assert.doesNotMatch(await p2.textContent('main'),/もう1台で入力したかもしれません/);
  await p2.evaluate(()=>{const c=TD.db.cases[0];c.note='離れる前に書いたメモ';TD.save()});
  await p2.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))});
  await p2.waitForFunction(()=>true);await new Promise(r=>setTimeout(r,3000));
  assert.match(store[files[0].id]['控え'].map(r=>r[1]).join(''),/離れる前に書いたメモ/,'auto sync wrote the backup');
  assert.deepEqual(errs,[]);await p2.close();
 });
 await check('設定の画面：400pxではみ出さない・エラーなし。やめると前の同期に戻る',async()=>{
  await pc.p.evaluate(()=>{TD.go('stats');document.querySelectorAll('details').forEach(d=>d.open=true);window.scrollTo(0,0)});assert.match(await pc.p.textContent('main'),/2台で使う（スマホとPC）：オン〈試用中〉/);assert.match(await pc.p.textContent('main'),/この端末：PC/);
  assert.equal(await pc.p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,'no overflow');
  if(process.env.SHOT){await pc.p.evaluate(()=>document.querySelector('.twodev')?.scrollIntoView({block:'center'}));await pc.p.screenshot({path:process.env.SHOT})}
  pc.p.once('dialog',d=>d.accept());await pc.p.click('[data-act=twodevoff]');assert.equal(await pc.p.evaluate(()=>TD.db.settings.data.twoDev.on),false);
  const mark=pc.log.length;await sync(pc.p);assert.equal(pc.log.slice(mark).filter(x=>x.drive).length,0);
  assert.deepEqual(phone.errors,[]);assert.deepEqual(pc.errors,[]);
 });
 await phone.c.close();await pc.c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
