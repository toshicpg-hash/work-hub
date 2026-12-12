/* v1.50.203 数字の担当別に「代わりに入れた」件数（ほかの人のHUBで入れた、その人が担当の案件）。
   Synthetic fixtures only (fictional names, example.com). No Google requests. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.CL={wkTime,get db(){return DB},get ui(){return ui},G,go,save,render,scopeIdentity,calPersonTags,personBadge,proxyOf,roCase,CASE_DEFAULTS,emptyDB};';
const OWN='synthetic-self-sheet-000000001',B='synthetic-b-sheet-0000000002',SELF='self@example.com';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const ev=(calendarId,id,title,calendar)=>({private:false,calendarId,id,calendar,title,allDay:true,start:'2026-11-03',end:'2026-11-04'});
async function device({viewList=true,rows=[],width=400}={}){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}return r.fulfill({status:200,body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CL);
 await p.evaluate(({OWN,B,SELF,viewList,rows,ev})=>{const d=CL.db.settings.data;d.ob={legacy:true};d.sheetId=OWN;d.viewListId=viewList?'synthetic-view-list-000000001':'';d.viewEmail=viewList?SELF:'';
  d.nameProfile={name:'見本 一郎',sheetId:OWN};CL.db.settings.rcpt.name='見本 一郎';
  CL.ui.viewList=viewList?[{name:'見本 一郎',email:SELF,sheetId:OWN,company:'CP,CPY,AT',role:'全社',gmCo:'',removed:false},{name:'見本 二郎',email:'b@example.com',sheetId:B,company:'CPY',role:'社員',gmCo:'',removed:false}]:null;
  CL.G.cals=[{id:SELF,name:'自分',primary:true,owner:true,write:true},{id:'jiro.cal@example.com',name:'jiro',primary:false,owner:false,write:false},{id:'shared-work@example.com',name:'見本の共有',primary:false,owner:false,write:true}];
  CL.save();
  if(rows.length)CPGCalendarScope.save(localStorage,CL.scopeIdentity(),rows);
  const mk=new Function('return '+ev)();
  localStorage.setItem('workhub_gcal_last_v1',JSON.stringify({policy:2,at:Date.now(),from:'2026-11-01',to:'2026-11-30',data:{events:[mk(SELF,'s1','見本の自分の予定','見本 一郎の主'),mk('jiro.cal@example.com','j1','見本の二郎の予定','jiro.cal@example.com')],sources:[{id:SELF},{id:'jiro.cal@example.com'}],missing:0}}));
  CL.go('cal',{calDay:'2026-11-03',calMonth:'2026-11',calView:'day'})},{OWN,B,SELF,viewList,rows,ev:ev.toString()});
 if(viewList&&await p.locator('main [data-scope-person]').count()){await p.selectOption('main [data-scope-company]','all').catch(()=>{});await p.selectOption('main [data-scope-person]','all')}
 return {c,p,errors};
}
const chips=p=>p.evaluate(()=>[...document.querySelectorAll('main .gccard .ev')].map(e=>({t:e.textContent,cls:e.className})));
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [400,360])await check('代わりに入れた件数'+width+'px',async()=>{
  const {c,p,errors}=await device({width});
  const r=await p.evaluate(({OWN,B})=>{const D0=CL.CASE_DEFAULTS(),mk=x=>({...D0,company:'CPY',type:'vacant',stage:'new',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'1',receivedAt:new Date().toISOString(),...x});
   const own1=mk({id:'U-1',tantou:'見本 二郎'}),own2=mk({id:'U-2',tantou:'見本 一郎'});
   const ro=CL.roCase({受付番号:'B-1',種類:'空室見積',段階キー:'new',担当:'見本 一郎',受付日時:new Date().toISOString(),会社:'CPY'},{s:{name:'見本 二郎',sheetId:B}});
   const ro2=CL.roCase({受付番号:'B-2',種類:'空室見積',段階キー:'new',担当:'見本 二郎',受付日時:new Date().toISOString(),会社:'CPY'},{s:{name:'見本 二郎',sheetId:B}});
   const boss=mk({id:'U-3',tantou:'トシ'}),num={...mk({id:'会社の数字・CPY・0',tantou:'見本 二郎'}),ro:true};
   return {o1:CL.proxyOf(own1),o2:CL.proxyOf(own2),ro:CL.proxyOf(ro),ro2:CL.proxyOf(ro2),boss:CL.proxyOf(boss),num:CL.proxyOf(num),owner:ro._ownerSheet,ts:ro._tantouSheet}},{OWN,B});
  assert.deepEqual(r,{o1:true,o2:false,ro:true,ro2:false,boss:false,num:false,owner:B,ts:OWN});
  /* 数字の担当別の表：自分のHUBで「見本 二郎」担当を2件・自分担当を1件入れた */
  await p.evaluate(()=>{const D0=CL.CASE_DEFAULTS(),mk=x=>({...D0,company:'CPY',type:'vacant',stage:'quoted',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'1',receivedAt:new Date().toISOString(),estAmount:1000,estSentDate:new Date().toISOString().slice(0,10),...x});
   CL.db.cases=[mk({id:'U-11',tantou:'見本 二郎'}),mk({id:'U-12',tantou:'見本 二郎'}),mk({id:'U-13',tantou:'見本 一郎'})];CL.save();CL.ui.statsPeriod='all';CL.go('stats')});
  const rows=await p.evaluate(()=>{const th=[...document.querySelectorAll('main table.items th')].map(x=>x.textContent);const i=th.indexOf('代わりに入れた');const tb=[...document.querySelectorAll('main table.items')].find(t=>[...t.querySelectorAll('th')].some(x=>x.textContent==='代わりに入れた'));
   return {i,rows:tb?[...tb.querySelectorAll('tbody tr')].map(tr=>[tr.cells[0].textContent,tr.cells[1].textContent]):null,note:!!document.querySelector('.proxy-note')}});
  assert.ok(rows.i>=0,'column');assert.ok(rows.note,'note');
  const m=Object.fromEntries(rows.rows);assert.equal(m['見本 二郎'],'2件',JSON.stringify(rows.rows));assert.equal(m['見本 一郎'],'—',JSON.stringify(rows.rows));
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
