/* v1.50.234 ドライブのファイル・フォルダの名前を「PG HUB…」に（12/31 社長の決定）。前の名前「CPG HUB…」のファイルも見つけ、同じものを作らないこと。
   Synthetic fixtures only (fictional names, example.com). In-memory Google; no live accounts or network writes. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),ADMIN=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8').match(/const ADMIN_ACCOUNT="([^"]+)"/)[1],KEY='workhub_proto_v1';
const hook='window.BB={get db(){return DB},get ui(){return ui},go,render,save,CASE_DEFAULTS,bbWrite,bbPack,bbUnpack,bbList,bbCreate,gAuthorize,photoFolderEnsure,driveFindName,hubNames,PHOTO_ROOT,HUB_NAME,HUB_NAME_OLD,'+
 'mock(){gLoadCalendarsRun=async()=>{G.cals=[];return G.cals};gReadRange=async()=>({events:[],calendars:[],missing:0});gKeepSave=()=>{};corpRun=async()=>[]}};';
const GIS="window.google={accounts:{oauth2:{initTokenClient(cfg){return {requestAccessToken(){setTimeout(()=>cfg.callback({access_token:'tok:'+window.__acct,expires_in:3600,scope:cfg.scope}),5)}}}}}};";
const G={files:{},n:0,calls:[]};
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const tabName=r=>{const m=r.match(/^'((?:[^']|'')+)'/);return m?m[1].replace(/''/g,"'"):r.split('!')[0]};
async function google(r){
 const req=r.request(),u=new URL(req.url()),acct=(req.headers()['authorization']||'').replace('Bearer tok:',''),m=req.method(),p=decodeURIComponent(u.pathname);
 const J=(o,st=200)=>r.fulfill({status:st,contentType:'application/json',body:JSON.stringify(o)});G.calls.push([acct,m,p]);
 if(G.rate&&G.rate.n>0&&p.includes(G.rate.id)){G.rate.n--;return J({error:{code:429}},429)}
 if(p==='/drive/v3/about')return J({user:{emailAddress:acct}});
 if(p==='/drive/v3/files'&&m==='GET'){const q=u.searchParams.get('q')||'',eqn=(q.match(/name='([^']*)'/)||[])[1],cn=(q.match(/name contains '([^']*)'/)||[])[1];
  return J({files:Object.values(G.files).filter(f=>f.owner===acct&&(!eqn||f.name===eqn)&&(!cn||f.name.includes(cn))).map(f=>({id:f.id,name:f.name,createdTime:f.created}))})}
 if(p==='/drive/v3/files'&&m==='POST'){const b=req.postDataJSON(),id='bbsheet'+String(++G.n).padStart(20,'0');G.files[id]={id,name:b.name,owner:acct,created:new Date(Date.UTC(2026,10,1)+G.n*1000).toISOString(),perms:[],tabs:[{title:'シート1',sheetId:0,rows:[]}]};return J({id,name:b.name})}
 let mm=p.match(/^\/drive\/v3\/files\/([^/]+)\/permissions$/);
 if(mm){const f=G.files[mm[1]];if(!f||f.owner!==acct)return J({},403);return J({permissions:[{id:'owner',emailAddress:f.owner,role:'owner',type:'user'}].concat(f.perms)})}
 mm=p.match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/);
 if(mm){const f=G.files[mm[1]],rest=mm[2];if(!f||f.owner!==acct)return J({},403);
  if(m==='GET'&&!rest)return J({sheets:f.tabs.map(t=>({properties:{title:t.title,sheetId:t.sheetId,gridProperties:{rowCount:1000,columnCount:26}}}))});
  if(rest==='/values:batchGet'){const ts=u.searchParams.getAll('ranges').map(x=>f.tabs.find(t=>t.title===tabName(x)));if(ts.some(t=>!t))return J({},400);return J({valueRanges:ts.map(t=>({values:structuredClone(t.rows)}))})}
  if(rest===':batchUpdate'){for(const q of req.postDataJSON().requests){if(q.addSheet)f.tabs.push({title:q.addSheet.properties.title,sheetId:f.tabs.length+1,rows:[]});if(q.updateSheetProperties){const t=f.tabs.find(x=>x.sheetId===q.updateSheetProperties.properties.sheetId);t.title=q.updateSheetProperties.properties.title}}return J({})}
  const vm=rest.match(/^\/values\/(.+?)(:clear)?$/);
  if(vm){const t=f.tabs.find(x=>x.title===tabName(vm[1]));if(!t)return J({},400);if(vm[2]){t.rows=[];return J({})}if(m==='PUT'){t.rows=structuredClone(req.postDataJSON().values).map(r=>{while(r.length&&r[r.length-1]==='')r.pop();return r}).filter((r,i,a)=>r.length||a.slice(i).some(x=>x.length));while(t.rows.length&&!t.rows[t.rows.length-1].length)t.rows.pop();return J({})}}
 }
 return J({},404);
}
async function device(width,init){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();
  if(u.startsWith(origin+'/')){const pn=new URL(u).pathname;if(pn==='/'||pn==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.startsWith('https://accounts.google.com/gsi/client'))return r.fulfill({contentType:'application/javascript',body:GIS});
  if(/https:\/\/(www|sheets)\.googleapis\.com\//.test(u))return google(r);
  return r.fulfill({status:200,body:''})});
 await c.addInitScript(a=>{window.__acct=a},ADMIN);
 if(init)await c.addInitScript(init);
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date('2026-11-09T03:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.BB&&window.google&&google.accounts);await p.evaluate(()=>BB.mock());
 return {c,p,errors};
}
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row,details,.banner')].map(x=>x.scrollWidth-x.clientWidth))});
const sync=async p=>{await p.evaluate(()=>{BB.ui.gsync=null;BB.go('home')});await p.click('[data-act=gsync]');await p.waitForFunction(()=>BB.ui.gsync&&!BB.ui.gsync.busy&&BB.ui.gsync.rows.some(x=>x.name==='この端末の控え'));return p.evaluate(()=>BB.ui.gsync.rows)};
const openAdmin=async p=>{await p.evaluate(()=>{BB.go('stats');document.querySelectorAll('details[data-fold]').forEach(d=>d.open=true)});await p.waitForSelector('#boss-backup')};

const seed=(id,name,mime,tabs)=>{G.files[id]={id,name,owner:ADMIN,mime,created:'2026-10-0'+(Object.keys(G.files).length+1)+'T00:00:00Z',perms:[],tabs:tabs||[]}};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 G.files={};G.n=0;
 seed('oldbackup000000000000001','CPG HUB_社長の控え_旧端末','sheet',[{title:'控え',sheetId:0,rows:[]},{title:'情報',sheetId:1,rows:[['項目','値'],['端末','旧端末'],['保存日時','2026-12-01T00:00:00Z'],['案件','3'],['立替','2'],['ToDo','1']]}]);
 seed('oldphotoroot000000000001','CPG HUB 領収書（会社）','folder');
 seed('oldfolder000000000000001','CPG HUB データ','folder');
 const A=await device(400);
 await A.p.evaluate(()=>{const d=BB.db.settings.data;d.admin=true;d.ob={legacy:true};BB.save();BB.render()});await A.p.evaluate(()=>BB.gAuthorize(true));
 await check('名前の決まり：新しく作るのは「PG HUB…」、前の名前「CPG HUB…」でも探す。共有カレンダーの名前「CPG HUB」は変えない',async()=>{
  const r=await A.p.evaluate(()=>({n:BB.HUB_NAME,o:BB.HUB_NAME_OLD,names:BB.hubNames(' データ'),root:BB.PHOTO_ROOT}));
  assert.deepEqual(r,{n:'PG HUB',o:'CPG HUB',names:['PG HUB データ','CPG HUB データ'],root:'PG HUB 領収書（会社）'});
  assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/const GSHARED="CPG HUB";/);
 });
 await check('前の名前のファイルしかないとき：前の名前のファイルを見つける（同じものを作らない）',async()=>{
  const id=await A.p.evaluate(()=>BB.driveFindName(BB.hubNames(' データ')," and mimeType='application/vnd.google-apps.folder'").then(f=>f[0]&&f[0].id));
  assert.equal(id,'oldfolder000000000000001');
  const before=Object.keys(G.files).length,root2=await A.p.evaluate(()=>BB.photoFolderEnsure(BB.PHOTO_ROOT,'',[BB.HUB_NAME_OLD+' 領収書（会社）']));
  assert.equal(root2,'oldphotoroot000000000001');assert.equal(Object.keys(G.files).length,before,'no new folder');
 });
 await check('名前を変えたあと（両方あるとき）：新しい名前「PG HUB…」を先に使う',async()=>{
  seed('newfolder000000000000001','PG HUB データ','folder');
  const id=await A.p.evaluate(()=>BB.driveFindName(BB.hubNames(' データ')," and mimeType='application/vnd.google-apps.folder'").then(f=>f[0]&&f[0].id));
  assert.equal(id,'newfolder000000000000001');
 });
 await check('社長の控え：前の名前の控えも「控えから戻す」の一覧に出る。同じ端末名では作らない。新しく作る控えは「PG HUB_社長の控え_…」',async()=>{
  const list=await A.p.evaluate(()=>BB.bbList());
  assert.deepEqual(list.map(x=>[x.id,x.name]),[['oldbackup000000000000001','旧端末']]);
  const err=await A.p.evaluate(()=>BB.bbCreate('旧端末').then(()=>'',e=>e.message));assert.match(err,/「CPG HUB_社長の控え_旧端末」はもうあります/);
  await A.p.evaluate(()=>BB.bbCreate('新端末'));
  assert.ok(Object.values(G.files).some(f=>f.name==='PG HUB_社長の控え_新端末'),'new backup uses PG');
  assert.ok(!Object.values(G.files).some(f=>f.name==='CPG HUB_社長の控え_新端末'));
  const list2=await A.p.evaluate(()=>BB.bbList());assert.deepEqual(list2.map(x=>x.name).sort(),['新端末','旧端末'].sort());
 });
 await check('管理の画面：400pxで横にはみ出さない・文言は「PG HUB データ」・スクリプトのエラーなし',async()=>{
  await openAdmin(A.p);assert.ok(await overflow(A.p)<=0,'overflow '+await overflow(A.p));
  assert.ok(!/CPG HUB データ/.test(await A.p.textContent('main')));
  assert.deepEqual(A.errors,[]);
 });
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(e=>{console.error(e);process.exit(1)});
