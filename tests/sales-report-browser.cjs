/* v1.50.40 売上報告（試作・社長の端末だけ）：試作用のシート（架空の数字）を作って読み、月ごと・会社ごと・担当者別に出す。シートを書き換えて読み直すと変わる。社員の端末には出ない。
   Synthetic fixtures only (fictional names, example.com). In-memory Google; no live accounts or network writes. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),ADMIN=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8').match(/const ADMIN_ACCOUNT="([^"]+)"/)[1],STAFF='staff.sample@example.com',STAFF2='gm.sample@example.com',KEY='workhub_proto_v1';
const hook='window.BB={get db(){return DB},ledWrote,get ui(){return ui},dchkList,go,render,save,salesParse,homeSyncLabels,ordLoad,salesViewLoad,salesChkReflect,salesChkCan,salesSet,salesViewRows,gAuthorize,ordAfterSync,numSpecs,salesMonthEnsure,salesLoad,clientDefault,adminSync,sharedCheck,'+
 'mock(){gLoadCalendarsRun=async()=>{G.cals=[];return G.cals};gReadRange=async()=>({events:[],calendars:[],missing:0});gKeepSave=()=>{};corpRun=async()=>[]}};';
const GIS="window.google={accounts:{oauth2:{initTokenClient(cfg){return {requestAccessToken(){setTimeout(()=>cfg.callback({access_token:'tok:'+window.__acct,expires_in:3600,scope:cfg.scope}),5)}}}}}};";
const G={files:{},n:0,calls:[]};
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const tabName=r=>{const m=r.match(/^'((?:[^']|'')+)'/);return m?m[1].replace(/''/g,"'"):r.split('!')[0]};
async function google(r){
 const req=r.request(),u=new URL(req.url()),acct=(req.headers()['authorization']||'').replace('Bearer tok:',''),m=req.method(),p=decodeURIComponent(u.pathname);
 const J=(o,st=200)=>r.fulfill({status:st,contentType:'application/json',body:JSON.stringify(o)});G.calls.push([acct,m,p,decodeURIComponent(u.search)]);
 if(p==='/drive/v3/about')return J({user:{emailAddress:acct}});
 if(p==='/drive/v3/files'&&m==='GET'){const q=u.searchParams.get('q')||'',eqn=(q.match(/name='([^']*)'/)||[])[1],cn=(q.match(/name contains '([^']*)'/)||[])[1];
  return J({files:Object.values(G.files).filter(f=>f.owner===acct&&(!eqn||f.name===eqn)&&(!cn||f.name.includes(cn))).map(f=>({id:f.id,name:f.name,createdTime:f.created}))})}
 if(p==='/drive/v3/files'&&m==='POST'){const b=req.postDataJSON(),id='bbsheet'+String(++G.n).padStart(20,'0');G.files[id]={id,name:b.name,owner:acct,created:new Date(Date.UTC(2026,10,1)+G.n*1000).toISOString(),perms:[],tabs:[{title:'シート1',sheetId:0,rows:[]}]};return J({id,name:b.name})}
 let mm=p.match(/^\/drive\/v3\/files\/([^/]+)$/);
 if(mm&&m==='GET'){const f=G.files[mm[1]];if(!f||f.owner!==acct||G.driveHidden)return J({},404);return J({modifiedTime:f.modified||f.created,name:f.name})}
 {const pm=p.match(/^\/drive\/v3\/files\/([^/]+)\/permissions\/([^/]+)$/);if(pm&&m==='PATCH'){const f=G.files[pm[1]];if(!f||f.owner!==acct)return J({},403);const x=(f.perms||[]).find(q=>q.id===pm[2]);if(!x)return J({},404);x.role=req.postDataJSON().role;G.patches=(G.patches||[]).concat([[pm[1],x.emailAddress,x.role]]);return J({id:x.id,role:x.role})}}
 mm=p.match(/^\/drive\/v3\/files\/([^/]+)\/permissions$/);
 if(mm){const f=G.files[mm[1]];if(!f||f.owner!==acct)return J({},403);return J({permissions:[{id:'owner',emailAddress:f.owner,role:'owner',type:'user'}].concat(f.perms)})}
 mm=p.match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/);
 if(mm){const f=G.files[mm[1]],rest=mm[2];const can=f&&(f.owner===acct||(f.writers||[]).includes(acct)||(m==='GET'&&(f.readers||[]).includes(acct)));if(!can)return J({},403);
  if(m==='GET'&&!rest)return J({properties:{title:f.name},sheets:f.tabs.map(t=>({properties:{title:t.title,sheetId:t.sheetId,gridProperties:{rowCount:1000,columnCount:26}}}))});
  if(rest==='/values:batchGet'){const ts=u.searchParams.getAll('ranges').map(x=>f.tabs.find(t=>t.title===tabName(x)));if(ts.some(t=>!t))return J({},400);const fm=u.searchParams.get('valueRenderOption')==='FORMULA';
   return J({valueRanges:ts.map(t=>{const v=structuredClone(t.rows);if(fm&&t.formulas)for(const [k,x] of Object.entries(t.formulas)){const [r,c]=k.split(',').map(Number);v[r][c]=x}return {values:v}})})}
  if(rest==='/values:batchUpdate'&&m==='POST'){const b=req.postDataJSON();G.batch=(G.batch||[]).concat([b]);f.modified=G.mod;
   for(const d of b.data){const mm2=d.range.match(/^'(.+)'!([A-Z])(\d+)(?::[A-Z]\d+)?$/),t=f.tabs.find(x=>x.title===mm2[1].replace(/''/g,"'"));const r=Number(mm2[3])-1,c=mm2[2].charCodeAt(0)-65;while(t.rows.length<=r)t.rows.push([]);d.values[0].forEach((v,j)=>{t.rows[r][c+j]=v})}return J({})}
  {const ap=rest.match(/^\/values\/(.+):append$/);if(ap&&m==='POST'){const t=f.tabs.find(x=>x.title===tabName(ap[1]));if(!t)return J({},400);G.appends=(G.appends||[]).concat([[t.title,req.postDataJSON().values[0]]]);t.rows.push(...structuredClone(req.postDataJSON().values));f.modified=G.mod;return J({})}}
  if(rest===':batchUpdate'){const replies=[];for(const q of req.postDataJSON().requests){const sid0=Math.max(0,...f.tabs.map(x=>x.sheetId||0))+1;replies.push(q.addSheet?{addSheet:{properties:{sheetId:sid0,title:q.addSheet.properties.title}}}:{});if(q.addSheet)f.tabs.push({title:q.addSheet.properties.title,sheetId:sid0,rows:[]});if(q.updateSheetProperties){const t=f.tabs.find(x=>x.sheetId===q.updateSheetProperties.properties.sheetId);if(q.updateSheetProperties.properties.title)t.title=q.updateSheetProperties.properties.title;if(q.updateSheetProperties.properties.gridProperties)t.grid=q.updateSheetProperties.properties.gridProperties}if(q.repeatCell||q.updateDimensionProperties||q.setDataValidation){const r=(q.repeatCell||q.updateDimensionProperties||q.setDataValidation).range,t=f.tabs.find(x=>x.sheetId===r.sheetId);(t.fmt=t.fmt||[]).push(q)}}return J({replies})}
  const vm=rest.match(/^\/values\/(.+?)(:clear)?$/);
  if(vm){const t=f.tabs.find(x=>x.title===tabName(vm[1]));if(!t)return J({},400);if(vm[2]){t.rows=[];return J({})}const one=vm[1].match(/!([A-Z])(\d+)$/);if(m==='PUT'&&one&&req.postDataJSON().values.length===1&&req.postDataJSON().values[0].length===1&&typeof req.postDataJSON().values[0][0]==='boolean'){f.modified=G.mod;const r=Number(one[2])-1,c=one[1].charCodeAt(0)-65;while(t.rows.length<=r)t.rows.push([]);t.rows[r][c]=req.postDataJSON().values[0][0]===true?'TRUE':String(req.postDataJSON().values[0][0]);G.cellPuts=(G.cellPuts||[]).concat([vm[1]]);return J({})}
   if(m==='PUT'){f.modified=G.mod;t.rows=structuredClone(req.postDataJSON().values).map(r=>{while(r.length&&r[r.length-1]==='')r.pop();return r}).filter((r,i,a)=>r.length||a.slice(i).some(x=>x.length));while(t.rows.length&&!t.rows[t.rows.length-1].length)t.rows.pop();return J(G.noUpdated?{}:{updatedRows:req.postDataJSON().values.length})}}
 }
 return J({},404);
}
async function device(width,init,arg){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();
  if(u.startsWith(origin+'/')){const pn=new URL(u).pathname;if(pn==='/'||pn==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.startsWith('https://accounts.google.com/gsi/client'))return r.fulfill({contentType:'application/javascript',body:GIS});
  if(/https:\/\/(www|sheets)\.googleapis\.com\//.test(u))return google(r);
  return r.fulfill({status:200,body:''})});
 await c.addInitScript(a=>{window.__acct=a},ADMIN);
 if(init)await c.addInitScript(init,arg);
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date('2026-11-09T03:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.BB&&window.google&&google.accounts);await p.evaluate(()=>BB.mock());
 return {c,p,errors};
}
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row,details,.banner')].map(x=>x.scrollWidth-x.clientWidth))});
const sync=async p=>{await p.evaluate(()=>{BB.ui.gsync=null;BB.go('home')});await p.click('[data-act=gsync]');await p.waitForFunction(()=>BB.ui.gsync&&!BB.ui.gsync.busy&&BB.ui.gsync.rows.some(x=>x.name==='この端末の控え'));return p.evaluate(()=>BB.ui.gsync.rows)};
const tabOf=(f,t)=>(f.tabs.find(x=>x.title===t)||{rows:null}).rows;
const openAdmin=async p=>{await p.evaluate(()=>{BB.go('stats');document.querySelectorAll('details[data-fold]').forEach(d=>d.open=true)});await p.waitForSelector('#boss-backup')};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 /* v1.50.54 会社のカードは最初は畳んである。試験では開いて中を見る */
 const open=async p=>{await p.evaluate(()=>{BB.ui.salesCoOpen={CP:true,AT:true,CPY:true};BB.ui.salesDayOpen={};BB.ui.salesEdOpen=false;BB.go('stats');document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true)});await p.waitForSelector('#stats-sales')};
 for(const width of [400,360]){
  G.files={};G.n=0;G.mod='2026-11-09T01:30:00Z';
  /* 社員一覧（HUBの設定を書く先）とフォルダ */
  G.files.folder0000000000000000001={id:'folder0000000000000000001',name:'CPG HUB データ',owner:ADMIN,created:'2026-10-01T00:00:00Z',perms:[],tabs:[]};
  G.files.list00000000000000000001={id:'list00000000000000000001',name:'CPG HUB_社員一覧',owner:ADMIN,created:'2026-10-01T00:00:00Z',perms:[],tabs:[{title:'社員',sheetId:0,rows:[]}]};
  const A=await device(width);
  await A.p.evaluate(()=>{const d=BB.db.settings.data;d.admin=true;d.ob={legacy:true};d.folder='folder0000000000000000001';d.listId='list00000000000000000001';BB.save();BB.render()});
  await check('社長の端末：「数字」に売上報告（試作・社長だけ）が出て、試作用のシート（架空）を作ると、新しい月から出る '+width+'px',async()=>{
   await open(A.p);assert.match(await A.p.textContent('#stats-sales'),/試作・社長だけ/);
   /* v1.50.54 数字タブのいちばん上がグループ各社売上報告、自動ToDoの期限設定は下のほう。見出しに「押して開く」 */
   const order=await A.p.evaluate(()=>[...document.querySelectorAll('main details[data-fold], main section')].map(e=>e.dataset.fold||e.id||''));
   assert.equal(order.filter(Boolean)[0],'sales','sales is the first item '+order.join(','));assert.ok(order.indexOf('todoDays')>order.indexOf('stats-won'),'todo days below the stats');
   assert.equal(await A.p.$eval('details[data-fold="sales"]>summary',x=>getComputedStyle(x,'::after').content),'"閉じる ▲"');
   await A.p.evaluate(()=>document.querySelector('details[data-fold="sales"]').open=false);assert.equal(await A.p.$eval('details[data-fold="sales"]>summary',x=>getComputedStyle(x,'::after').content),'"タップして開く ▼"');await open(A.p);
   await A.p.click('[data-act=salesdemo]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   const t=await A.p.textContent('#stats-sales');assert.match(t,/試作用のシートを作りました/,t);
   /* 最初は会社のカードを畳み、見出しに売上と粗利。押すと開き、描き直しても開いたまま */
   await A.p.evaluate(()=>{BB.ui.salesCoOpen={};BB.render()});
   assert.deepEqual(await A.p.$$eval('#stats-sales details.sales-card',a=>a.map(d=>[d.dataset.salesCo,d.open])),[['CP',false],['AT',false],['CPY',false]]);
   assert.match(await A.p.textContent('#stats-sales details.sales-card[data-sales-co="CP"]>summary'),/CP本社.*売上 [\d,]+円・粗利 [\d,]+円（\d+%）/);
   await A.p.click('#stats-sales details.sales-card[data-sales-co="AT"]>summary h3');await A.p.waitForFunction(()=>BB.ui.salesCoOpen&&BB.ui.salesCoOpen.AT===true);await A.p.evaluate(()=>BB.render());
   assert.deepEqual(await A.p.$$eval('#stats-sales details.sales-card',a=>a.map(d=>d.open)),[false,true,false],'remembers the opened card');
   await open(A.p);
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）');assert.ok(f);assert.deepEqual(f.perms,[],'not shared');
   assert.deepEqual(f.tabs.map(x=>x.title),['2026-09','2026-10','2026-11'].flatMap(m=>['会社','担当','受注','確認'].map(p=>m+' '+p)));
   for(const t of f.tabs){assert.deepEqual(t.grid,{frozenRowCount:1,frozenColumnCount:1},t.title+' frozen');if(t.title.endsWith('確認'))assert.ok(t.fmt.some(q=>q.setDataValidation&&q.setDataValidation.rule.condition.type==='BOOLEAN'),t.title+' checkboxes');else assert.ok(t.fmt.some(q=>q.repeatCell&&q.repeatCell.cell.userEnteredFormat.numberFormat&&q.repeatCell.cell.userEnteredFormat.numberFormat.pattern==='#,##0'),t.title+' #,##0');assert.ok(t.fmt.some(q=>q.repeatCell&&q.repeatCell.cell.userEnteredFormat.textFormat),t.title+' header');assert.ok(t.fmt.some(q=>q.updateDimensionProperties),t.title+' widths');assert.equal(t.rows[0][0],'会社',t.title+' header on row 1')}
   assert.deepEqual(f.tabs.map(t=>t.rows[0].length),[15,8,4,5,15,8,4,5,15,8,4,5]);
   assert.ok(f.tabs.flatMap(t=>t.rows).every(r=>!r.some(v=>/株式会社|黒木/.test(String(v)))),'only fictional names');
   assert.deepEqual(tabOf(G.files.list00000000000000000001,'HUBの設定'),[['項目','値'],['売上報告ID',f.id]]);
   assert.match(t,/2026年9月/);assert.match(t,/2026年10月/);assert.match(t,/2026年11月/);assert.match(t,/毎日の確認（受注は \d+日まで）/,'the current month opens first');assert.doesNotMatch(t,/毎日の確認（今日/);
   await A.p.click('[data-sales-month="2026-10"]');const t1=await A.p.textContent('#stats-sales');
   assert.match(t1,/3社の合計/);assert.match(t1,/25,650,000円/,'10月 = half of 9月 total');
   assert.match(t1,/達成 35%/);assert.match(t,/本社/);
   await A.p.click('[data-sales-month="2026-09"]');assert.match(await A.p.textContent('#stats-sales'),/51,300,000円/);
   for(const sm of await A.p.$$('#stats-sales details:not([data-fold]):not([hidden]):not(.sales-card) > summary'))await sm.click();
   const t2=await A.p.textContent('#stats-sales');
   for(const k of ['前月の金額','最終粗利予想','目標粗利率','この月の確認（月に1回）','見本 一郎','第1事業部','第2事業部','完了物件','施工中','合計','1件単価','営業外売上','毎日の受注受注Total','更新日'])assert.ok(t2.includes(k),k);
   assert.equal(await A.p.$$eval('#stats-sales .sales-col[data-sales-day^="CP|"]',a=>a.length),30);
   /* v1.50.105 並びは 売上 → 確認日 → 担当者別 → 毎日の受注（社長の指示）。開け閉めの見出しは色の帯 */
   const cpText=await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).textContent();
   assert.ok(cpText.indexOf('売上（実績）')<cpText.indexOf('この月の確認（月に1回）')&&cpText.indexOf('この月の確認（月に1回）')<cpText.indexOf('担当者別')&&cpText.indexOf('担当者別')<cpText.indexOf('毎日の受注'),'v1.50.105 order: 売上 → 確認日 → 担当者別 → 毎日の受注');
   assert.ok(await A.p.$$eval('#stats-sales details.sales-open>summary',a=>a.length>0&&a.every(x=>getComputedStyle(x).backgroundColor!=='rgba(0, 0, 0, 0)')),'summaries are colored bands');
   /* v1.50.51 毎日の受注は表が先：曜日・件数・金額・その日までの累計。最後の累計 ＝ 合計 ＝ 受注Total */
   const dt=await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-days').evaluate(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.replace(/\n/g,' '))));
   assert.match(dt[0][0],/^1日 (火)$/,'2026-09-01 is a Tuesday');const cum=dt.slice(0,-1).at(-1)[3],tot=dt.at(-1);
   assert.equal(cum.split(' ')[0],tot[2],'last cumulative = total');assert.match(tot[0],/合計/);
   const sum=dt.slice(0,-1).reduce((a,r)=>a+Number(r[2].replace(/,/g,'')),0);assert.equal(Number(tot[2].replace(/,/g,'')),sum);
   assert.match(await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).textContent(),new RegExp('受注Total '+dt.slice(0,-1).reduce((a,r)=>a+Number(r[1].replace(/件/,'')),0)+'件・'+tot[2]+'円'));
   /* v1.50.47 人件費・Notes未入力は出さない。担当の名前は1行（縦に割れない） */
   assert.doesNotMatch(t2,/人件費|Notes未入力/);
   /* v1.50.49 名前は1人1回（2行目は状態だけ）。会社のカードは粗利が先で、粗利率を目立たせる */
   const cpNames=await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-st tbody td:first-child').allTextContents();
   assert.equal(cpNames.filter(x=>x.startsWith('見本 一郎')).length,1,'one name per person '+cpNames);assert.ok(cpNames.includes('施工中'),'second row shows only the state');
   /* v1.50.50 並びは 売上 → 粗利（粗利は枠で目立たせる） */
   const mains=await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-main > div').allTextContents();
   assert.match(mains[0],/^売上（実績）/);assert.match(mains[1],/^粗利（実績）.*粗利率 \d+%/);
   assert.match((await A.p.locator('#stats-sales .panel').filter({hasText:'3社の合計'}).locator('.sales-main > div').allTextContents())[0],/^売上/);
   /* 選べるものは色付きのボタン・選んでいるものは ✓ */
   assert.equal(await A.p.$eval('#stats-sales [data-sales-month][aria-pressed="true"]',b=>getComputedStyle(b,'::before').content),'"✓ "');
   assert.notEqual(await A.p.$eval('#stats-sales [data-sales-month][aria-pressed="false"]',b=>getComputedStyle(b).backgroundColor),'rgba(0, 0, 0, 0)');
   assert.match(await A.p.locator('#stats-sales .panel').filter({hasText:'3社の合計'}).locator('.sales-profbox').textContent(),/粗利.*粗利率 \d+%/);
   /* v1.50.50 粗利の枠は横いっぱい */
   assert.ok(await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-profbox').evaluate(b=>b.getBoundingClientRect().width>=b.parentElement.getBoundingClientRect().width-1),'profit box spans the card');
   /* v1.50.174 名前は折り返し禁止をやめた（文字を大きくした端末で金額が切れたため）。400pxのふつうの文字では1行のまま */
   const nameLines=await A.p.$$eval('#stats-sales .sales-st tbody tr:not(.sales-sum) td:first-child .sales-nm',a=>a.filter(s=>s.textContent.length<=6).map(s=>s.getClientRects().length));
   assert.ok(nameLines.length>0&&nameLines.every(n=>n<=1),'names on one line '+nameLines);
   assert.deepEqual(await A.p.$$eval('#stats-sales .sales-co h3',a=>a.map(x=>x.textContent)),['CP本社','ATアートテック','CPY横浜'],'company order CP, AT, CPY');
   await A.p.click('#stats-sales .sales-col[data-sales-day="CP|1"]');assert.equal(await A.p.$$eval('#stats-sales details:not([data-fold])[open]',a=>a.length)>0,true,'open sections stay open');
   /* v1.50.135 棒を押しても「毎日の受注」の欄（見出し・表）は消えず、グラフの下の1行だけが変わる */
   {const d=await A.p.$eval('#stats-sales details.sales-day[data-sales-day-co="CP"]',x=>({sum:x.querySelector(':scope>summary')?.textContent||'',tbl:!!x.querySelector('table.sales-days'),pick:x.querySelector('#sales-daypick-CP')?.textContent||''}));
    assert.match(d.sum,/^毎日の受注/,'summary kept');assert.ok(d.tbl,'table kept');assert.match(d.pick,/^1日：/,'only the line changes')}
   if(width===400)await A.p.locator('#stats-sales .panel').nth(1).screenshot({path:path.join(require('node:os').tmpdir(),'sales-cp-400.png')});assert.match(await A.p.textContent('#stats-sales'),/1日：(\d+件・[\d,]+円|入力なし)/);
   assert.ok(await overflow(A.p)<=0,'overflow '+await overflow(A.p));
   if(width===400)await A.p.screenshot({path:path.join(require('node:os').tmpdir(),'sales-400.png'),fullPage:true});
  });
  await check('シートの数字を書き換えて「読み直す」と変わる。読めない数字は「読めなかったところ」に出す '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),t9=f.tabs.find(x=>x.title==='2026-09 会社');
   const row=t9.rows.findIndex(r=>r[0]==='CP'&&Number(r[1])===30000000);assert.ok(row>0);t9.rows[row][3]='22,000,000';t9.rows[row+1][4]='あいうえ';
   /* シートの行の順を変えても、画面は CP・AT・CPY の順 */
   {const hd=t9.rows[0],body=t9.rows.slice(1).reverse();t9.rows=[hd,...body]}
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-09"]');
   const t=await A.p.textContent('#stats-sales');assert.match(t,/22,000,000円/);assert.match(t,/読めなかったところがあります：.*「2026-09 会社」\d+行目の「実績粗利」/);assert.deepEqual(await A.p.$$eval('#stats-sales .sales-co h3',a=>a.map(x=>x.textContent.slice(0,3).replace(/[^A-Z]/g,''))),['CP','AT','CPY']);
  });
  await check('前の形（1か月を1つのタブ「2026-08」）も今までどおり読める。表を分けた月でタブが欠けていると「…のタブがありません」と出す '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),tb=n=>f.tabs.find(x=>x.title===n);
   const old=[['売上報告（メモ）'],[],...tb('2026-09 会社').rows,[],...tb('2026-09 担当').rows,[],...tb('2026-09 受注').rows];
   f.tabs.push({title:'2026-08',sheetId:99,rows:old});const day=tb('2026-10 受注');f.tabs.splice(f.tabs.indexOf(day),1);
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.deepEqual(await A.p.evaluate(()=>BB.ui.sales.months.map(m=>[m.key,m.cos.length,m.staff.length,m.days.length>0])),[['2026-08',3,15,true],['2026-09',3,15,true],['2026-10',3,15,false],['2026-11',3,15,true]]);
   await A.p.click('[data-sales-month="2026-10"]');assert.match(await A.p.textContent('#stats-sales'),/「2026-10 受注」のタブがありません/);
   await A.p.click('[data-sales-month="2026-08"]');const t=await A.p.textContent('#stats-sales');assert.match(t,/22,000,000円/,'old single tab is read');assert.doesNotMatch(t,/タブがありません/);
   f.tabs.splice(f.tabs.findIndex(x=>x.title==='2026-08'),1);f.tabs.push(day);
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-10"]');
  });
  await check('毎日の確認（社長・本部長・GM）：今日の済み・未と今月の日数を出し、社長はHUBから今日の確認を付けられる（その1マスだけ書く）。完了の行は薄い色、粗利に粗利率 '+width+'px',async()=>{
   await open(A.p);await A.p.click('[data-sales-month="2026-11"]');
   /* v1.50.135 毎日の確認が上、この月の確認が下 */
   assert.deepEqual(await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).first().evaluate(p=>[...p.querySelectorAll('.sales-chk')].map(x=>x.classList.contains('sales-mon')?'mon':'day')),['day','mon'],'daily box first');
   const box=()=>A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-chk:not(.sales-mon)'),qk=()=>A.p.locator('#stats-sales details.sales-card[data-sales-co="CP"]>summary .sales-quick');
   /* v1.50.120 確認のボタンは会社名の行のすぐ下（たたんだままでも押せる。押しても欄は開け閉めしない） */
   /* v1.50.165 今月の毎日の確認は「まだ確認していない受注の日」の一覧（前日だけでなく、遅れて入った日・確定前の前月も）。更新日が古くても止めない */
   {const fx=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),rows=fx.tabs.find(x=>x.title==='2026-11 会社').rows.slice(1);
    /* v1.50.166 架空の表は11月の日なので、開始日を前にずらして試す（ふだんは 2026-11-30） */
    await A.p.evaluate(()=>{BB.db.settings.data.dchkStart='2026-09-01';BB.save()});
    for(const r of rows)r[14]='11/05';
    /* 今日（9日）の受注が入った（ふだんは次の日に入る） */
    const od=fx.tabs.find(x=>x.title==='2026-11 受注').rows;for(const co of ['CP','AT','CPY'])od.push([co,9,2,120000]);
    await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-11"]');}
   await A.p.evaluate(()=>{BB.ui.salesCoOpen={};BB.render()});
   const dl=await A.p.evaluate(()=>BB.dchkList(BB.ui.sales,'CP',null,{}).map(x=>x.key+'/'+x.day+'/'+x.k));
   assert.ok(dl.includes('2026-11/9/boss'),'today (9) is not checked by the boss yet: '+dl.join(','));assert.ok(dl.every(x=>/\/boss$/.test(x)),'the boss device lists only the boss column');
   assert.equal(await qk().locator('.sales-upd-why').count(),0,'no update-date stop for the current month');
   const qb=await qk().locator('[data-act=salesdchk]').count();assert.equal(qb,Math.min(3,dl.length),'up to 3 buttons on the company row');
   if(dl.length>3)assert.match(await qk().textContent(),new RegExp('ほか '+(dl.length-3)+' 件は「毎日の確認」の欄の中'));
   assert.equal(await qk().locator('[data-act=salescheck]').count(),0,'the old "today" button is gone');assert.equal(await qk().locator('[data-act=salesmon]').count(),0,'v1.50.213 no monthly button before the month is final');
   await A.p.evaluate(()=>{BB.ui.salesCoOpen={CP:true,AT:true,CPY:true};BB.render()});
   let t=await box().textContent();
   assert.match(t,/社長 未/);assert.match(t,/本部長 未/);assert.match(t,/GM 未/);assert.match(t,/今月（9日まで）：社長 8日・本部長 6日・GM 5日/);
   assert.match(t,/まだ確認していない受注/);assert.equal(await box().locator('.sales-dchk-list li').count(),dl.length);assert.match(t,/11\/9\s*CP\s*\d+件・[\d,]+円/);
   if(width===400){await box().scrollIntoViewIfNeeded();await A.p.evaluate(()=>window.scrollBy(0,-200));await box().screenshot({path:path.join(require('node:os').tmpdir(),'sales-chk-before-400.png')})}
   G.cellPuts=[];await box().locator('[data-act=salesdchk][data-key="2026-11"][data-dday="9"][data-k=boss]').click();await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(await A.p.$eval('#stats-sales details.sales-card[data-sales-co="CP"]',d=>d.open),true,'pressing does not close the card');
   assert.deepEqual(G.cellPuts,["'2026-11 確認'!C10"],'only the one cell (CP, day 9) is written');
   t=await box().textContent();assert.match(t,/社長 ✓ 済/);assert.match(t,/今月（9日まで）：社長 9日/);assert.equal(await box().locator('[data-act=salesdchk][data-key="2026-11"][data-dday="9"]').count(),0);
   assert.match(await A.p.textContent('#stats-sales'),/CP：11\/9の受注の社長の確認を付けました/);
   /* v1.50.177 チップは「受注が入っている最後の日まで」：今日（9日）の受注がまだなら、今日の行が未でも、8日までの受注に印が全部あれば「✓ 済」（前は今日の行を見て毎日「未」だった） */
   {assert.match(t,/毎日の確認（受注は 9日まで）/);
    const r=await A.p.evaluate(()=>{const M=BB.ui.sales.months.find(m=>m.key==='2026-11');const keep=M.days;M.days=M.days.filter(x=>!(x.co==='CP'&&x.day===9));
      const c9=M.chk.find(x=>x.co==='CP'&&x.day===9),was=c9.boss;c9.boss=false;
      const miss=M.days.filter(x=>x.co==='CP'&&(x.n!=null||x.amt!=null)&&x.day<=8).map(x=>x.day).filter(d=>{const c=M.chk.find(z=>z.co==='CP'&&z.day===d);return !(c&&c.boss)});
      for(const d of miss)M.chk.find(z=>z.co==='CP'&&z.day===d).boss=true;
      BB.render();const box=[...document.querySelectorAll('#stats-sales .panel')].find(p=>p.textContent.includes('CP本社')).querySelector('.sales-chk:not(.sales-mon)');
      const t1=box.textContent;
      /* 8日の印を外すと「未（1日分）」 */
      const c8=M.chk.find(z=>z.co==='CP'&&z.day===8),w8=c8.boss;c8.boss=false;BB.render();
      const t2=[...document.querySelectorAll('#stats-sales .panel')].find(p=>p.textContent.includes('CP本社')).querySelector('.sales-chk:not(.sales-mon)').textContent;
      c8.boss=w8;for(const d of miss)M.chk.find(z=>z.co==='CP'&&z.day===d).boss=false;c9.boss=was;M.days=keep;BB.render();return {t1,t2}});
    assert.match(r.t1,/毎日の確認（受注は 8日まで）/,r.t1);assert.match(r.t1,/社長 ✓ 済/,'today\'s row is unchecked, but every order day up to the 8th is checked');
    assert.match(r.t2,/社長 未（1日分）/,r.t2);}
   /* v1.50.113 はじめに開く月は今月（翌月のタブを先に作っても、空の翌月を開かない）。人が選んだ月はそのまま。社員に書き出すのは4か月 */
   {const r=await A.p.evaluate(()=>{const S=BB.ui.sales,mk=keys=>({...S,keys});const out=[];
      BB.ui.salesMonthPicked=false;BB.ui.salesMonth='';BB.salesSet(mk(['2026-09','2026-10','2026-11','2026-12']));out.push(BB.ui.salesMonth);
      BB.ui.salesMonth='2026-12';BB.salesSet(mk(['2026-09','2026-10','2026-11','2026-12']));out.push(BB.ui.salesMonth);
      BB.ui.salesMonthPicked=true;BB.ui.salesMonth='2026-09';BB.salesSet(mk(['2026-09','2026-10','2026-11','2026-12']));out.push(BB.ui.salesMonth);
      BB.ui.salesMonthPicked=false;BB.ui.salesMonth='';BB.salesSet(mk(['2026-08','2026-09','2026-10']));out.push(BB.ui.salesMonth);
      BB.ui.salesMonthPicked=false;BB.salesSet(S);
      const raw={all:['2026-08 受注','2026-09 受注','2026-10 受注','2026-11 受注','2026-12 受注'],v:{},modified:'',name:''};raw.all.forEach(t=>raw.v[t]=[['会社','日','受注件数','受注金額']]);
      out.push(BB.salesViewRows(raw,'2026-11-09T00:00:00.000Z').filter(x=>x[0]==='タブ').map(x=>x[1]).join(','));return out});
    assert.deepEqual(r,['2026-11','2026-11','2026-09','2026-10','2026-09 受注,2026-10 受注,2026-11 受注,2026-12 受注']);}
   /* v1.50.111 本部長・GMの確認：だれができるか（本部長＝全社の人は3社、GM＝その会社のGM。統括の印のGMはしない） */
   assert.deepEqual(await A.p.evaluate(()=>{const z={role:'全社',gmCo:'CP'},g={role:'GM',gmCo:'AT'},l={role:'GM',gmCo:'CPY',gmLead:true},e={role:'社員'};
     return [BB.salesChkCan(z,'AT','hq'),BB.salesChkCan(z,'CP','gm'),BB.salesChkCan(z,'AT','gm'),BB.salesChkCan(g,'AT','gm'),BB.salesChkCan(g,'CP','gm'),BB.salesChkCan(g,'AT','hq'),BB.salesChkCan(l,'CPY','gm'),BB.salesChkCan(e,'CP','gm')]}),[true,true,false,true,false,false,false,false]);
   /* シートを開ける端末（入力できる人のGM）：自分の会社の今日のGMのボタンだけ出て、押すとそのマスだけ書く */
   {const sid=await A.p.evaluate(()=>BB.db.settings.data.salesId),f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）');
    await A.p.evaluate(sid=>{const d=BB.db.settings.data;d.admin=false;d.salesEditId=sid;d.viewEmail='gm-cpy@example.com';BB.ui.viewList=[{name:'見本 四郎',email:'gm-cpy@example.com',role:'GM',gmCo:'CPY',sheetId:'recGM'}];BB.render()},sid);
    const btns=await A.p.$$eval('#stats-sales [data-act=salesdchk]',a=>[...new Set(a.map(b=>b.dataset.co+':'+b.dataset.k))]);assert.deepEqual(btns,['CPY:gm'],'only own company, GM');
    assert.match(await A.p.locator('#stats-sales .panel').filter({hasText:'CPY横浜'}).locator('.sales-chk:not(.sales-mon)').textContent(),/受注の件数・金額を見て、おかしな数字がないか確かめてから押してください。受注は次の日以降に入るので/);
    assert.equal(await A.p.$$eval('#stats-sales [data-act=salescheck]',a=>a.length),0,'no boss button');
    const t9=tabOf(f,'2026-11 確認'),ri=t9.findIndex(r=>r[0]==='CPY'&&String(r[1])==='9')+1;
    G.cellPuts=[];await A.p.evaluate(()=>document.querySelector('#stats-sales [data-act=salesdchk][data-key="2026-11"][data-dday="9"]').click());await A.p.waitForFunction(()=>!BB.ui.salesBusy);
    assert.deepEqual(G.cellPuts,["'2026-11 確認'!E"+ri],'GM cell of CPY day 9');assert.match(await A.p.textContent('#stats-sales'),/CPY：11\/9の受注のGMの確認を付けました/);
    assert.equal(await A.p.$$eval('#stats-sales [data-act=salesdchk][data-key="2026-11"][data-dday="9"]',a=>a.length),0,'gone after pressing');
    await A.p.evaluate(()=>{const d=BB.db.settings.data;d.admin=true;d.salesEditId='';d.viewEmail='';BB.ui.viewList=[];BB.render()});
    /* シートを開けない人の分：社長の同期で、記録シートの「売上の確認」からシートに入れる（してよい人・押した日がその日の分だけ） */
    const ra=t9.findIndex(r=>r[0]==='AT'&&String(r[1])==='9')+1;
    await A.p.evaluate(()=>{BB.db.settings.data.staff=[{name:'見本 六郎',email:'gm-at@example.com',role:'GM',gmCo:'AT',sheetId:'recAT'}];
      BB.ui.corp={at:Date.now(),data:[{ok:true,s:{sheetId:'recAT'},salesChk:[{'月':'2026-11','会社':'AT','日':'9','役割':'gm','押した日時':'2026-11-09T01:00:00.000Z'},{'月':'2026-11','会社':'CP','日':'9','役割':'gm','押した日時':'2026-11-09T01:00:00.000Z'},{'月':'2026-11','会社':'AT','日':'9','役割':'hq','押した日時':'2026-11-09T01:00:00.000Z'},{'月':'2026-11','会社':'AT','日':'8','役割':'gm','押した日時':'2026-11-09T01:00:00.000Z'}]}]}});
    /* v1.50.165 その日より後に押したもの（遅れて入った受注の確認）も入れる。その日より前に押したもの・できない人のものは入れない */
    const ra8=t9.findIndex(r=>r[0]==='AT'&&String(r[1])==='8')+1,at8=t9[ra8-1][4]===true;
    G.batch=[];const n=await A.p.evaluate(()=>BB.salesChkReflect());assert.equal(n,at8?1:2);
    assert.deepEqual(G.batch.flatMap(b=>b.data.map(d=>d.range)),["'2026-11 確認'!E"+ra].concat(at8?[]:["'2026-11 確認'!E"+ra8]),'only the allowed ones (day 9 on the day, day 8 one day late)');
    assert.equal(await A.p.evaluate(()=>BB.salesChkReflect()),0,'not written twice');
    await A.p.evaluate(()=>{BB.ui.corp=null;BB.db.settings.data.staff=[]});
    /* シートを開けない社員の端末（見るだけ）のGM：押すと自分の記録シートの「売上の確認」に1行書き、「社長の端末の同期で入ります」と出す */
    G.files.recAT000000000000000001={id:'recAT000000000000000001',name:'記録AT',owner:ADMIN,readers:[STAFF],created:'2026-10-01T00:00:00Z',perms:[],tabs:[{title:'案件',sheetId:0,rows:[]}]};
    const back=await A.p.evaluate(()=>{const d=BB.db.settings.data,o={sheetId:d.sheetId,salesId:d.salesId,id:BB.ui.sales.id};d.admin=false;d.salesEditId='';d.salesId='';d.sheetId='recAT000000000000000001';d.viewEmail='gm-at@example.com';
      BB.ui.viewList=[{name:'見本 六郎',email:'gm-at@example.com',role:'GM',gmCo:'CP',sheetId:'recAT000000000000000001'}];BB.ui.sales.id='view';BB.ui.sales.view=true;BB.render();return o});
    assert.deepEqual(await A.p.$$eval('#stats-sales [data-act=salesdchk]',a=>[...new Set(a.map(b=>b.dataset.co+':'+b.dataset.k))]),['CP:gm'],'own company (CP) GM');
    await A.p.evaluate(()=>document.querySelector('#stats-sales [data-act=salesdchk][data-key="2026-11"][data-dday="9"]').click());await A.p.waitForFunction(()=>!BB.ui.salesBusy);
    const rt=G.files.recAT000000000000000001.tabs.find(x=>x.title==='売上の確認');assert.ok(rt,'tab made in own record sheet');
    assert.deepEqual(rt.rows[0],['月','会社','日','役割','押した日時','名前']);assert.deepEqual(rt.rows[1].slice(0,4),['2026-11','CP','9','gm']);assert.equal(rt.rows[1][5],'見本 六郎');
    assert.match(await A.p.textContent('#stats-sales'),/CP：11\/9の受注のGMの確認を送りました（社長の端末の同期でシートに入ります）/);
    assert.match(await A.p.textContent('#stats-sales'),/確認を 1 件押しました（社長の端末の同期で、シートに入ります）/);assert.equal(await A.p.$$eval('#stats-sales [data-act=salesdchk][data-key="2026-11"][data-dday="9"]',a=>a.length),0);
    assert.ok(await overflow(A.p)<=0);
    await A.p.evaluate(o=>{const d=BB.db.settings.data;d.admin=true;d.sheetId=o.sheetId;d.salesId=o.salesId;d.viewEmail='';BB.ui.viewList=[];BB.ui.sales.id=o.id;BB.ui.sales.view=false;localStorage.removeItem('workhub_saleschk_pending_v1');BB.render()},back)}
   /* 足した9日の受注を戻す（このあとの「数字を入れる」の試験は9日がまだない前提） */
   {const fx=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),t=fx.tabs.find(x=>x.title==='2026-11 受注');t.rows=t.rows.filter(r=>!(String(r[1])==='9'&&r[3]===120000));await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-11"]');}
   assert.match(await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).textContent(),/確認日\s*社長 11\/09/);
   for(const sm of await A.p.$$('#stats-sales details:not([data-fold]):not([hidden]):not(.sales-card) > summary'))await sm.click();
   /* v1.50.53 完了の行の数字は少し太く、施工中の行はふつう */
   assert.deepEqual(await A.p.evaluate(()=>{const w=sel=>getComputedStyle(document.querySelector(sel)).fontWeight;return [w('#stats-sales .sales-st tbody tr.sales-done:not(.sales-sum) td.num'),w('#stats-sales .sales-st tbody tr:not(.sales-done):not(.sales-sum) td.num')]}),['600','400']);
   const done=await A.p.$$eval('#stats-sales tr.sales-done',a=>a.map(r=>r.textContent));assert.ok(done.length>=7&&done.every(x=>/完了/.test(x)),'完了 rows are tinted');
   assert.ok(await A.p.$$eval('#stats-sales tr.sales-done td',a=>a.every(td=>getComputedStyle(td).backgroundColor!=='rgba(0, 0, 0, 0)')));
   /* v1.50.158 施工中の行（と施工中の合計）の数字は青 */
   {const r=await A.p.evaluate(()=>{const blue=(()=>{const x=document.createElement('span');x.style.color='var(--blue)';document.body.append(x);const c=getComputedStyle(x).color;x.remove();return c})();
     const wip=[...document.querySelectorAll('#stats-sales .sales-st tr.sales-wip')];return {n:wip.length,allWip:wip.every(t=>/施工中/.test(t.textContent)),blue:wip.every(t=>[...t.querySelectorAll('td.num')].every(td=>getComputedStyle(td).color===blue)),
       doneNot:[...document.querySelectorAll('#stats-sales .sales-st tr.sales-done td.num')].every(td=>getComputedStyle(td).color!==blue)}});
    assert.ok(r.n>=2&&r.allWip&&r.blue&&r.doneNot,JSON.stringify(r));}
   assert.match(await A.p.textContent('#stats-sales .sales-st thead'),/金額（円）.*粗利（円）粗利率/);assert.match(await A.p.textContent('#stats-sales .sales-st tbody'),/[\d,]+粗利率 \d+%/);assert.match(await A.p.locator('#stats-sales .sales-st tr.sales-sum').last().textContent(),/合計.*[\d,]+粗利率 \d+%/);
   /* v1.50.48 状態は名前の下。表は右が切れない（横にはみ出さない） */
   assert.match(await A.p.locator('#stats-sales .sales-st tbody tr.sales-done td').first().textContent(),/^見本 .郎完了$/);
   assert.deepEqual(await A.p.$$eval('#stats-sales .sales-st',a=>a.map(t=>{const w=t.closest('.tbl-wrap');return w.scrollWidth-w.clientWidth<=1})),[true,true,true],'staff tables fit');
   assert.match(await A.p.textContent('details[data-fold="sales"] > summary'),/グループ各社売上進捗報告/);/* v1.50.63 名前と青 */
   assert.equal(await A.p.$eval('details[data-fold="sales"] > summary',e=>getComputedStyle(e).backgroundColor),'rgb(29, 95, 184)');
   assert.match(await A.p.textContent('details[data-fold="sales"] > summary .foldsub'),/（旧3社報告書）/);/* v1.50.56 前の呼び名を添える */
   /* 施工中の粗利が空なら「—」。合計に「その他」（営業外売上）は入れない */
   const sums=await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-st tr.sales-sum').allTextContents();
   assert.match(sums[1],/施工中.*—$/);
   const num=s=>Number(s.replace(/[^0-9]/g,''));
   const amts=await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).locator('.sales-st tr.sales-sum td:nth-child(3)').allTextContents(),amt=i=>num(amts[i]);assert.equal(amt(2),amt(0)+amt(1),'合計 = 完了物件 + 施工中 (その他 is not added)');
   assert.match(await A.p.textContent('#stats-sales'),/合計に「その他」の営業外売上は入れていません/);
   assert.ok(await overflow(A.p)<=0,'overflow');
   if(width===400)await A.p.locator('#stats-sales .panel').filter({hasText:'CP本社'}).screenshot({path:path.join(require('node:os').tmpdir(),'sales-check-400.png')});
  });
  await check('v1.50.119 終わった月の「この月の確認」（月に1回・押した日が会社の行の確認日に入る）と、月のタブを自動で作る '+width+'px',async()=>{
   await open(A.p);const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）');
   /* v1.50.163 10月はまだ確定前（12/15確定）なので、更新日が古いと月の確認も押せない。架空の表の 10/03 を 11/08 にしておく */
   for(const r of tabOf(f,'2026-10 会社'))if(['CP','AT','CPY'].includes(r[0]))r[14]='11/08';await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-11"]');
   /* v1.50.213 社長（12/17）：月1回の確認は、その月が確定してから。今月（11月）は確定前なので出さない。
      この試験では確定までの日数を5日にして、10月（11/5確定）を確定済みにする */
   await A.p.evaluate(()=>{BB.db.settings.data.salesFixDays=5;BB.ui.salesCoOpen={};BB.render()});
   assert.deepEqual(await A.p.$$eval('#stats-sales [data-act=salesmon]',a=>a.length),0,'not for the current month (before it is final)');
   assert.match(await A.p.textContent('#stats-sales'),/11月の数字は12\/5に確定します。月1回の確認は、確定のあとに押せます。/);
   await A.p.evaluate(()=>{BB.ui.salesCoOpen={CP:true,AT:true,CPY:true};BB.render()});
   await A.p.click('[data-sales-month="2026-10"]');await A.p.evaluate(()=>BB.ui.salesCoOpen={});await A.p.evaluate(()=>BB.render());
   assert.ok(await A.p.locator('#stats-sales details.sales-card[data-sales-co="AT"]>summary [data-act=salesmon]').isVisible(),'visible while closed');
   await A.p.evaluate(()=>document.querySelectorAll('#stats-sales details.sales-card').forEach(d=>d.open=true));
   assert.deepEqual(await A.p.$$eval('#stats-sales .sales-quick [data-act=salesmon]',a=>a.map(b=>b.dataset.co+':'+b.dataset.k)),['CP:boss','AT:boss','CPY:boss'],'the boss can confirm each company');
   /* v1.50.128 欄の中（この月の確認）にも同じボタン。言葉は「10月分を確認済みにする（社長）」 */
   assert.deepEqual(await A.p.$$eval('#stats-sales .sales-mon .in-box [data-act=salesmon]',a=>a.map(b=>b.dataset.co+':'+b.dataset.k)),['CP:boss','AT:boss','CPY:boss'],'also inside the box');
   assert.match(await A.p.textContent('#stats-sales'),/この月の確認（月に1回）/);assert.match(await A.p.textContent('#stats-sales'),/10月分を確認済みにする（社長）/);assert.doesNotMatch(await A.p.textContent('#stats-sales'),/の確認をした/);
   const co10=tabOf(f,'2026-10 会社'),hi=co10.findIndex(r=>r[0]==='会社'),ri=co10.findIndex(r=>r[0]==='CP')+1,kc=co10[hi].indexOf('社長確認日');
   G.batch=[];await A.p.click('#stats-sales [data-act=salesmon][data-co=CP][data-k=boss]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.deepEqual(G.batch.flatMap(b=>b.data.map(d=>d.range)),["'2026-10 会社'!"+String.fromCharCode(65+kc)+ri]);assert.equal(tabOf(f,'2026-10 会社')[ri-1][kc],'11/09','date as text MM/DD');
   assert.match(await A.p.textContent('#stats-sales'),/CP：10月分の社長の確認を付けました/);assert.match(await A.p.textContent('#stats-sales'),/社長 ✓ 11\/09/);
   /* v1.50.213 確定日（11/5）までに押した日付は「（確定前）」と出し、押し直しを頼む */
   {const ai=co10.findIndex(r=>r[0]==='AT'),hc=co10[hi].indexOf('本部長確認日');co10[ai][hc]='11/04';await A.p.evaluate(()=>BB.salesLoad());await A.p.click('[data-sales-month="2026-10"]');
    await A.p.evaluate(()=>document.querySelectorAll('#stats-sales details.sales-card').forEach(d=>d.open=true));
    const at=await A.p.textContent('#stats-sales details.sales-card[data-sales-co="AT"] .sales-mon');assert.match(at,/本部長 11\/04（確定前）/);assert.doesNotMatch(at,/本部長 ✓/);
    assert.match(at,/「（確定前）」の確認は、数字が確定する前に押したものです。確定した数字を見て、もう一度押してください。/);
    if(width===400&&process.env.SHOT){const el=A.p.locator('#stats-sales details.sales-card[data-sales-co="AT"] .sales-mon');await el.scrollIntoViewIfNeeded();await el.screenshot({path:process.env.SHOT})}
    const cpm=await A.p.textContent('#stats-sales details.sales-card[data-sales-co="CP"] .sales-mon');assert.match(cpm,/社長 ✓ 11\/09/,'11/09 is after the fix date: '+cpm);assert.doesNotMatch(cpm,/社長 11\/09（確定前）/);
    /* v1.50.221 社長（12/22「GMが直近押せないそうです」）：確定前（11/04）に月1回を押したGM（シートを開けない端末）は、確定後にもう一度押せる */
    {const gc=co10[hi].indexOf('GM確認日'),PK='workhub_saleschk_pending_v1';
     const asGM=pend=>A.p.evaluate(([pend,PK])=>{const d=BB.db.settings.data;d.admin=false;d.viewEmail='gm-at@example.com';d.salesEditId=d.salesId;BB.ui.viewList=[{name:'見本 六郎',email:'gm-at@example.com',role:'GM',gmCo:'AT',sheetId:'recAT'}];
       localStorage.setItem(PK,JSON.stringify({'2026-10|AT|月|gm':Date.parse(pend)}));BB.render()},[pend,PK]);
     const asBoss=()=>A.p.evaluate(PK=>{const d=BB.db.settings.data;d.admin=true;d.salesEditId='';d.viewEmail='';BB.ui.viewList=[];localStorage.removeItem(PK);BB.render()},PK);
     const reload=async()=>{await asBoss();await A.p.evaluate(()=>BB.salesLoad())};
     const gmBtn=async()=>{await A.p.evaluate(()=>{BB.ui.salesMonth='2026-10';BB.ui.salesMonthPicked=true;BB.render();document.querySelectorAll('#stats-sales details.sales-card').forEach(d=>d.open=true)});return A.p.$$eval('#stats-sales [data-act=salesmon][data-co=AT][data-k=gm]',a=>a.length)};
     const atMon=()=>A.p.textContent('#stats-sales details.sales-card[data-sales-co="AT"] .sales-mon');
     co10[ai][gc]='11/04';await reload();await asGM('2026-11-04T01:00:00.000Z');
     assert.ok(await gmBtn()>0,'pressed before the fix date: the GM can press again');
     assert.match(await atMon(),/11\/04（確定前）/);assert.doesNotMatch(await atMon(),/GMの確認：押しました/);
     /* 確定のあとに押して、まだシートに入っていない間は、今までどおり「押しました」でボタンを隠す（二重に押さない） */
     await asGM('2026-11-08T01:00:00.000Z');
     assert.equal(await gmBtn(),0,'pressed after the fix, not in the sheet yet: hidden');
     assert.match(await atMon(),/GMの確認：押しました（社長の端末の同期で、シートに入ります）/);
     /* シートにその日（11/08）が入ったら、印は見ない（見直したら、また押せる） */
     co10[ai][gc]='11/08';await reload();await asGM('2026-11-08T01:00:00.000Z');
     assert.ok(await gmBtn()>0,'in the sheet: can press again');assert.match(await atMon(),/✓ 11\/08/);
     assert.ok(await overflow(A.p)<=0,'overflow (GM)');
     co10[ai][gc]='';await reload();}
    co10[ai][hc]='';}
   assert.ok(await overflow(A.p)<=0,'overflow');
   /* シートを開けない人（GM）の分：記録シートの「売上の確認」（日＝月・役割＝gm_m）を、社長の同期で会社の行に入れる。終わった月を、その月のあとに押したものだけ */
   await A.p.evaluate(()=>{BB.db.settings.data.staff=[{name:'見本 六郎',email:'gm-at@example.com',role:'GM',gmCo:'AT',sheetId:'recAT'}];
     BB.ui.corp={at:Date.now(),data:[{ok:true,s:{sheetId:'recAT'},salesChk:[
       {'月':'2026-10','会社':'AT','日':'月','役割':'gm_m','押した日時':'2026-11-08T01:00:00.000Z'},
       {'月':'2026-10','会社':'CP','日':'月','役割':'gm_m','押した日時':'2026-11-08T01:00:00.000Z'},
       {'月':'2026-10','会社':'AT','日':'月','役割':'gm_m','押した日時':'2026-10-30T01:00:00.000Z'},
       {'月':'2026-10','会社':'AT','日':'月','役割':'hq_m','押した日時':'2026-11-08T01:00:00.000Z'}]}]}});
   const ra=co10.findIndex(r=>r[0]==='AT')+1,gc=co10[hi].indexOf('GM確認日');
   G.batch=[];assert.equal(await A.p.evaluate(()=>BB.salesChkReflect()),1);
   assert.deepEqual(G.batch.flatMap(b=>b.data.map(d=>d.range)),["'2026-10 会社'!"+String.fromCharCode(65+gc)+ra],'only the AT GM, the latest press');assert.equal(tabOf(f,'2026-10 会社')[ra-1][gc],'11/08');
   assert.equal(await A.p.evaluate(()=>BB.salesChkReflect()),0,'not written twice');
   await A.p.evaluate(()=>{BB.ui.corp=null;BB.db.settings.data.staff=[]});
   /* 月のタブを自動で作る：今月（11月）のタブがないシートでは、前の月（10月）の形を写して作る（数字は入れない） */
   G.files.salesauto0000000000001={id:'salesauto0000000000001',name:'CPG HUB_売上報告（試作・架空）2',owner:ADMIN,created:'2026-11-01T00:00:00Z',perms:[],tabs:f.tabs.filter(t=>t.title.startsWith('2026-10 ')).map((t,i)=>({...structuredClone(t),sheetId:i+1}))};
   const made=await A.p.evaluate(async()=>{const d=BB.db.settings.data,o=d.salesId;d.salesId='salesauto0000000000001';await BB.salesLoad();const m=await BB.salesMonthEnsure();d.salesId=o;await BB.salesLoad();return m});
   assert.deepEqual(made,['11月']);const g=G.files.salesauto0000000000001;
   assert.deepEqual(g.tabs.map(t=>t.title).filter(t=>t.startsWith('2026-11')),['2026-11 会社','2026-11 担当','2026-11 受注','2026-11 確認']);
   const nc=tabOf(g,'2026-11 会社');assert.deepEqual(nc[0],co10[hi]);const cp=nc.find(r=>r[0]==='CP');
   assert.equal(cp[co10[hi].indexOf('実績売上')],0);assert.equal(cp[co10[hi].indexOf('目標売上')]??'','');assert.equal(cp[co10[hi].indexOf('社長確認日')]??'','');
   const st=tabOf(g,'2026-11 担当'),st10=tabOf(f,'2026-10 担当');assert.equal(st.length,st10.filter((r,i)=>i===0||['CP','AT','CPY'].includes(String(r[0]))).length,'same staff rows');assert.ok(st.slice(1).every(r=>r[6]===0),'amounts are 0');
   assert.deepEqual(tabOf(g,'2026-11 受注'),[['会社','日','受注件数','受注金額']]);
   const ck=tabOf(g,'2026-11 確認');assert.equal(ck.length,1+3*30);assert.deepEqual(ck[1],['CP',1,false,false,false]);assert.deepEqual(ck[90],['CPY',30,false,false,false]);
   assert.ok((g.tabs.find(t=>t.title==='2026-11 確認').fmt||[]).some(q=>q.setDataValidation&&q.setDataValidation.rule.condition.type==='BOOLEAN'),'checkboxes');
   assert.deepEqual(await A.p.evaluate(async()=>{const d=BB.db.settings.data,o=d.salesId;d.salesId='salesauto0000000000001';await BB.salesLoad();const m=await BB.salesMonthEnsure();d.salesId=o;await BB.salesLoad();return m}),[],'not made twice');
   delete G.files.salesauto0000000000001;
   await A.p.evaluate(()=>{delete BB.db.settings.data.salesFixDays;BB.save()});
  });
  await check('v1.50.124 会社の行と担当者別の合計が違えば赤で知らせる（会社の行は直さない。確定済みの月は灰色） '+width+'px',async()=>{
   await open(A.p);const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）');
   const t=tabOf(f,'2026-10 会社'),hi=t.findIndex(r=>r[0]==='会社'),ri=t.findIndex(r=>r[0]==='CP'),ks=t[hi].indexOf('実績売上'),kp=t[hi].indexOf('実績粗利'),keep=[t[ri][ks],t[ri][kp]];
   /* 担当の合計に合わせてから、会社の行だけ1,000円ずらす */
   const sum=await A.p.evaluate(()=>{const M=BB.ui.sales.months.find(m=>m.key==='2026-10'),st=M.staff.filter(x=>x.co==='CP'&&x.state!=='その他');return [st.reduce((a,x)=>a+(x.amt||0),0),st.filter(x=>x.state==='完了').reduce((a,x)=>a+(x.prof||0),0)]});
   t[ri][ks]=String(sum[0]);t[ri][kp]=String(sum[1]);await A.p.evaluate(()=>BB.salesLoad());await A.p.click('[data-sales-month="2026-10"]');
   assert.equal(await A.p.$$eval('#stats-sales details.sales-card[data-sales-co="CP"] .sales-diff',a=>a.length),0,'no warning when they match');
   t[ri][ks]=String(sum[0]+1000);const snap=JSON.stringify(t);await A.p.evaluate(()=>BB.salesLoad());await A.p.click('[data-sales-month="2026-10"]');
   assert.match(await A.p.textContent('#stats-sales details.sales-card[data-sales-co="CP"] .sales-diff'),/会社の行と担当の合計が違います：売上 \+1,000円（担当の合計 [\d,]+円）。会社の行と担当のどちらが正しいか確かめてください/);
   await A.p.evaluate(()=>{BB.ui.salesCoOpen={};BB.render()});assert.ok(await A.p.locator('#stats-sales details.sales-card[data-sales-co="CP"]>summary .sales-diff-tag').isVisible(),'tag visible while closed');
   assert.equal((await A.p.$$('#stats-sales details.sales-card[data-sales-co="CP"] .sales-diff:not(.old)')).length,1,'red while preliminary');
   assert.equal(JSON.stringify(tabOf(f,'2026-10 会社')),snap,'the sheet is not rewritten by HUB');
   /* 確定済みの月（確定までの日数を短くする）は灰色 */
   await A.p.evaluate(()=>{BB.db.settings.data.salesFixDays=1;BB.ui.salesCoOpen={CP:true,AT:true,CPY:true};BB.render()});
   assert.equal((await A.p.$$('#stats-sales details.sales-card[data-sales-co="CP"] .sales-diff.old')).length,1,'grey for a finalized month');assert.match(await A.p.textContent('#stats-sales details.sales-card[data-sales-co="CP"] .sales-diff'),/（確定済みの月）/);
   assert.ok(await overflow(A.p)<=0,'overflow');
   await A.p.evaluate(()=>{BB.db.settings.data.salesFixDays=45;BB.render()});t[ri][ks]=keep[0];t[ri][kp]=keep[1];await A.p.evaluate(()=>BB.salesLoad());
  });
  await check('本物のシート（名前に「試作」がない）を読んでいるときは「試作用のシートを作り直す」を出さず、札は「社長だけ」 '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）');f.name='CPG HUB_売上報告';
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(await A.p.locator('#stats-sales [data-act=salesdemo]').count(),0);assert.match(await A.p.textContent('#stats-sales .chip'),/^社長だけ$/);
   f.name='CPG HUB_売上報告（試作・架空）';await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(await A.p.locator('#stats-sales [data-act=salesdemo]').count(),1);
  });
  await check('数字を入れる（HUBから）：毎日の受注はない日なら行を足し、ある日はそのマスだけ直す。会社の数字・担当者別も変えたマスだけ書き、会社の更新日を今日にする '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),tb=n=>f.tabs.find(x=>x.title===n);
   await open(A.p);await A.p.click('[data-sales-month="2026-11"]');await A.p.click('#stats-sales .sales-edit > summary');
   assert.match(await A.p.textContent('#stats-sales .sales-edit'),/この日はまだシートにありません/,'day 9 is not in the sheet yet');
   assert.equal(await A.p.inputValue('#se_day'),'9');
   await A.p.fill('#se_day_n','4');await A.p.fill('#se_day_amt','120,000');G.batch=[];G.appends=[];
   await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.deepEqual(G.appends,[['2026-11 受注',['CP',9,4,120000]]],await A.p.textContent('#stats-sales [role=status]:last-of-type')+JSON.stringify(await A.p.evaluate(()=>BB.ui.salesMsg)));
   /* v1.50.165 9日は社長の確認が付いていた（前の「今日の分」の印）ので、受注が入ったら印を外して「再確認」に理由を書く */
   const r9c=tb('2026-11 確認').rows.findIndex(r=>r[0]==='CP'&&String(r[1])==='9')+1;
   assert.deepEqual(G.batch.flatMap(b=>b.data.map(d=>[d.range,d.values[0]])),[["'2026-11 会社'!O2",['11/09']],["'2026-11 確認'!F1",['再確認']],["'2026-11 確認'!C"+r9c+":F"+r9c,[false,false,false,'受注が入る前の印だったので再確認（11/9）']]],'更新日 of CP, then the check of day 9 is cleared');
   assert.equal(G.batch[0].valueInputOption,'RAW');
   assert.match(await A.p.textContent('#stats-sales'),/シートに保存しました（2か所）/);assert.ok(await A.p.$eval('#stats-sales .sales-edit',d=>d.open),'stays open');
   /* ある日を直す：そのマスだけ */
   await A.p.selectOption('#se_day','3');assert.equal(await A.p.inputValue('#se_day_n'),tb('2026-11 受注').rows.find(r=>r[0]==='CP'&&r[1]===3)[2].toLocaleString('ja-JP'));
   await A.p.fill('#se_day_amt','777,000');G.batch=[];G.appends=[];await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   const r3=tb('2026-11 受注').rows.findIndex(r=>r[0]==='CP'&&r[1]===3)+1;
   const r3c=tb('2026-11 確認').rows.findIndex(r=>r[0]==='CP'&&String(r[1])==='3')+1;
   assert.deepEqual(G.batch.flatMap(b=>b.data.map(d=>[d.range,d.values[0][0]])),[["'2026-11 受注'!D"+r3,777000],["'2026-11 確認'!C"+r3c+":F"+r3c,false]],'更新日 is already today, so the amount, then the check of day 3 is cleared (the number changed)');assert.deepEqual(G.appends,[]);
   assert.equal(tb('2026-11 確認').rows[r3c-1][5],'数字が直ったので再確認（11/9）');
   /* 会社の数字（AT の実績売上） */
   await A.p.click('[data-sales-edco="AT"]');await A.p.click('[data-sales-edkind="co"]');await A.p.fill('#se_co_3','8,888,888');G.batch=[];
   await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   const atRow=tb('2026-11 会社').rows.findIndex(r=>r[0]==='AT')+1;
   assert.deepEqual(G.batch.flatMap(b=>b.data.map(d=>[d.range,d.values[0][0]])),[["'2026-11 会社'!D"+atRow,8888888],["'2026-11 会社'!O"+atRow,'11/09']]);
   await A.p.click('[data-sales-month="2026-11"]');assert.match(await A.p.locator('#stats-sales .panel').filter({hasText:'ATアートテック'}).textContent(),/8,888,888円/);
   /* 担当者別（CPY の最初の人の金額） */
   await A.p.click('[data-sales-edco="CPY"]');await A.p.click('[data-sales-edkind="st"]');assert.equal(await A.p.locator('#se_st_1_prof').count(),0,'施工中 has no 粗利 input');
   await A.p.fill('#se_st_0_amt','1,234,567');G.batch=[];await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(G.batch[0].data.length,2,'amount + 更新日');assert.match(G.batch[0].data[0].range,/^'2026-11 担当'!G\d+$/);assert.equal(G.batch[0].data[0].values[0][0],1234567);
   assert.ok(await overflow(A.p)<=0,'overflow');
   if(width===400){await A.p.locator('#stats-sales .sales-edit').scrollIntoViewIfNeeded();await A.p.evaluate(()=>scrollBy(0,-160));await A.p.locator('#stats-sales .sales-edit').screenshot({path:path.join(require('node:os').tmpdir(),'sales-edit-400.png')})}
  });
  await check('数字を入れる：シートでほかの人が先に変えていたら・式のマスは、書かずに止める。数字でないものは入れない '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),co=f.tabs.find(x=>x.title==='2026-11 会社');
   await A.p.click('[data-sales-edco="CP"]');await A.p.click('[data-sales-edkind="co"]');
   const cpRow=co.rows.findIndex(r=>r[0]==='CP');co.rows[cpRow][1]=12345;/* ほかの人がシートで目標売上を変えた */
   await A.p.fill('#se_co_1','99,999,999');G.batch=[];await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.deepEqual(G.batch,[],'nothing written');assert.match(await A.p.textContent('#stats-sales'),/書きませんでした。CPの目標売上がシートで変わっています（今は 12345）/);
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-11"]');
   co.formulas={[cpRow+','+2]:'=C9*2'};await A.p.fill('#se_co_2','1');G.batch=[];await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.deepEqual(G.batch,[]);assert.match(await A.p.textContent('#stats-sales'),/CPの目標粗利は式なので書きません/);delete co.formulas;
   await A.p.fill('#se_co_2','あいう');G.batch=[];await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.deepEqual(G.batch,[]);assert.match(await A.p.textContent('#stats-sales'),/CPの目標粗利は数字で入れてください/);
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);await A.p.click('[data-sales-month="2026-11"]');
   G.batch=[];await A.p.click('[data-act=salessave]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);assert.match(await A.p.textContent('#stats-sales'),/変わったところはありません/);assert.deepEqual(G.batch,[]);
   assert.deepEqual(A.errors,[]);
  });
  await check('ドライブから見えないシート（HUB以外で作ったシート）でも：名前は表計算の題名から取り、今日の更新は会社の「更新日」で見る。名前が分からなくても作り直すボタンは出さない '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),co=f.tabs.find(x=>x.title==='2026-11 会社');
   G.driveHidden=true;f.name='CPG HUB_売上報告';for(const r of co.rows.slice(1))r[14]='11/03';
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.match(await A.p.textContent('#stats-sales .banner'),/今日はまだ更新されていません。シートの最終更新 11\/3（会社の更新日）/);
   assert.equal(await A.p.locator('#stats-sales [data-act=salesdemo]').count(),0);assert.match(await A.p.textContent('#stats-sales .chip'),/^社長だけ$/);
   co.rows[1][14]='11/09';await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.match(await A.p.textContent('#stats-sales'),/シートの最終更新 11\/9（会社の更新日）（今日）/);assert.equal(await A.p.evaluate(()=>BB.ui.sales.today),true);
   /* v1.50.207 会社の更新日が古くても、元帳（クロが毎晩書く）を前日か今日に書いていれば「今日の更新」とみなす。最終更新には元帳を書いた日時を出す */
   co.rows[1][14]='11/03';const LT={title:'2026-11 元帳',sheetId:9911,rows:[['会社','担当','元帳の担当名','状態','件数','金額','粗利','元帳の更新日','書いた日時'],['CP','架空 一郎','架空一郎','完了','1','1,000','','2026-11-08','2026-11-08 20:45']]};f.tabs.push(LT);
   await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(await A.p.evaluate(()=>BB.ui.sales.today),true,'ledger written last night counts as today\'s update');
   assert.match(await A.p.textContent('#stats-sales'),/シートの最終更新 11\/8 20:45（元帳を書いた日時）（今日）/);
   LT.rows[1][8]='2026-11-07 20:45';await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(await A.p.evaluate(()=>BB.ui.sales.today),false,'ledger two days old does not count');
   assert.match(await A.p.textContent('#stats-sales .banner'),/今日はまだ更新されていません。シートの最終更新 11\/7 20:45（元帳を書いた日時）/);
   /* 書いた日時がUTC（末尾Z・+00:00）のときは日本時間に直す。日付が変わる時間帯も */
   LT.rows[1][8]="'2026-11-07T16:30:00Z";await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.equal(await A.p.evaluate(()=>BB.ui.sales.today),true,'07T16:30Z is 11/8 01:30 JST = yesterday');
   assert.match(await A.p.textContent('#stats-sales'),/シートの最終更新 11\/8 01:30（元帳を書いた日時）（今日）/);
   assert.deepEqual(await A.p.evaluate(()=>[BB.ledWrote('2026-12-13T11:45:01Z'),BB.ledWrote('2026-12-13T11:45:01+00:00'),BB.ledWrote('2026-12-13 20:45'),BB.ledWrote('2026/12/13 9:05'),BB.ledWrote('2026-12-13T20:45:00+09:00'),BB.ledWrote(''),BB.ledWrote('なし')]),
     ['2026-12-13 20:45','2026-12-13 20:45','2026-12-13 20:45','2026-12-13 09:05','2026-12-13 20:45','','']);
   f.tabs.splice(f.tabs.indexOf(LT),1);co.rows[1][14]='11/09';
   /* 名前も取れないとき（題名も読めない）でも、作り直すボタンは出さない */
   const save=f.name;f.name='';await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);assert.equal(await A.p.locator('#stats-sales [data-act=salesdemo]').count(),0);
   f.name='CPG HUB_売上報告（試作・架空）';G.driveHidden=false;await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
  });
  await check('毎日の更新：同期のたびに売上報告を読み直す。今日（日本時間）に更新がなければ「今日はまだ更新されていません」を目立たせる '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）');
   /* 入力の試験で今日にした会社の「更新日」を前の日に戻す（ドライブの更新日時で見る） */
   for(const r of f.tabs.find(x=>x.title==='2026-11 会社').rows.slice(1))r[14]='11/03';await A.p.click('[data-act=salesload]');await A.p.waitForFunction(()=>!BB.ui.salesBusy);
   assert.match(await A.p.textContent('#stats-sales'),/シートの最終更新 11\/9 10:30（今日）/);
   f.modified='2026-11-08T14:59:00Z';/* 11/8 23:59（日本時間）＝昨日 */
   let rows=await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));rows=await A.p.evaluate(()=>BB.ui.gsync.rows);
   const sr=rows.find(x=>x.name==='売上報告');assert.equal(sr.ok,'warn');assert.match(sr.msg,/今日はまだ更新されていません（最終更新 11\/8 23:59）/);
   assert.match(await A.p.textContent('.gsync'),/△ 売上報告：/);assert.doesNotMatch(await A.p.textContent('.gsync'),/× 売上報告/);/* v1.50.56 エラーではなく△（お知らせ） */
   { const own=rows.filter(x=>x.ok!==true&&x.ok!=='warn'&&x.name!=='日付の変わった案件'&&x.name!=='社員の記録');const lab=await A.p.evaluate(()=>BB.homeSyncLabels().join('／'));assert.equal((lab.match(/同期エラー (\d+)件/)||[0,'0'])[1],String(own.length),'今日まだ更新されていないのは同期エラーに数えない'); }
   await open(A.p);const b=await A.p.textContent('#stats-sales .banner');assert.match(b,/今日はまだ更新されていません。シートの最終更新 11\/8 23:59/);
   if(width===400)await A.p.locator('#stats-sales').screenshot({path:path.join(require('node:os').tmpdir(),'sales-stale-400.png')});
   const t9=f.tabs.find(x=>x.title==='2026-10 会社'),row=t9.rows.findIndex(r=>r[0]==='CP'&&r[3]!==undefined&&/^\d/.test(String(r[3])));t9.rows[row][3]='12,345,000';
   f.modified='2026-11-08T15:00:00Z';/* 11/9 0:00（日本時間）＝今日 */
   await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));
   const sr2=(await A.p.evaluate(()=>BB.ui.gsync.rows)).find(x=>x.name==='売上報告');assert.equal(sr2.ok,true);assert.match(sr2.msg,/今日の更新を読みました（11\/9 00:00）/);
   await open(A.p);await A.p.click('[data-sales-month="2026-10"]');const t=await A.p.textContent('#stats-sales');assert.match(t,/12,345,000円/,'read again by sync');assert.doesNotMatch(t,/今日はまだ更新されていません/);
   assert.ok(await overflow(A.p)<=0);assert.deepEqual(A.errors,[]);
  });
  /* v1.50.60 今月の受注（今日まで）：社長の同期で会社の数字のファイルに書き出し、ホームのタイルに出す。社員の端末はそれを読んで同じタイルを出す */
  await check('今月の受注のタイル：社長の同期で会社の数字に書き出し、社員の端末も読んで出す '+width+'px',async()=>{
   for(const [id,co] of [['numcp000000000000000001','CP'],['numat000000000000000001','AT']])G.files[id]={id,name:'CPG HUB_会社の数字_'+co,owner:ADMIN,created:'2026-10-01T00:00:00Z',perms:[],readers:[STAFF],tabs:[{title:'会社の数字',sheetId:0,rows:[]},{title:'情報',sheetId:1,rows:[['項目','値'],['会社',co]]}]};
   await A.p.evaluate(()=>{BB.db.settings.data.numbers={CP:'numcp000000000000000001',AT:'numat000000000000000001'};BB.save()});
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),days=tabOf(f,'2026-11 受注').slice(1).filter(r=>Number(r[1])<=9);
   const want=co=>{const ds=days.filter(r=>r[0]===co),n=v=>Number(String(v??'').replace(/,/g,''))||0;return [ds.reduce((s,r)=>s+n(r[2]),0),ds.reduce((s,r)=>s+n(r[3]),0)]};
   await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));await A.p.evaluate(()=>BB.go('home'));
   for(const id of ['numcp000000000000000001','numat000000000000000001']){const rows=tabOf(G.files[id],'今月の受注');assert.ok(rows&&rows.length===4,JSON.stringify(rows));assert.deepEqual(rows[1].slice(0,3),['CP',...want('CP').map(String)]);assert.equal(rows[1][6],'2026-11-09')}
   /* v1.50.87 中身が同じなら、次の同期では今月の受注を書き直さない（時刻の列も前のまま） */
   {const before=JSON.stringify(tabOf(G.files.numcp000000000000000001,'今月の受注'));await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));
    assert.equal(JSON.stringify(tabOf(G.files.numcp000000000000000001,'今月の受注')),before,'not rewritten when unchanged');await A.p.evaluate(()=>BB.go('home'))}
   /* v1.50.215 書き直すとき：タブの一覧は問い合わせない（前に分かっている）。書けた行数が返れば読み直さない。返らなければ今までどおり読み直す */
   for(const noUpd of [false,true]){const id='numcp000000000000000001';G.noUpdated=noUpd;
    await A.p.evaluate(()=>localStorage.removeItem('workhub_ord_done_v1'));G.files[id].tabs.find(x=>x.title==='今月の受注').rows=[['見本','古い']];
    const mark=G.calls.length;await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));await A.p.evaluate(()=>BB.go('home'));
    const mine=G.calls.slice(mark).filter(c=>String(c[2]).includes(id));
    assert.equal(mine.filter(c=>c[1]==='GET'&&/\/v4\/spreadsheets\/[^/]+$/.test(c[2])).length,0,'no tab list asked');
    assert.equal(mine.filter(c=>c[1]==='GET'&&/values:batchGet/.test(c[2])&&c[3].includes('今月の受注')).length,noUpd?2:1,'reads: before only, or before + check');
    assert.equal(tabOf(G.files[id],'今月の受注').length,4,'written')}
   G.noUpdated=false;
   const tile=await A.p.textContent('#home-orders');
   assert.match(tile,/^グループ各社売上進捗報告今月の受注（11\/9まで）/,'v1.50.110 title, then this month orders');assert.match(tile,/報告書へ ›$/,'small link at the bottom right');
   for(const co of ['CP','AT','CPY']){const [n,a]=want(co);assert.ok(tile.includes(co+n+'件'+a.toLocaleString('ja-JP')+'円'),co+' '+tile)}
   const [tn,ta]=['CP','AT','CPY'].map(want).reduce((s,x)=>[s[0]+x[0],s[1]+x[1]],[0,0]);assert.ok(tile.includes('合計'+tn+'件'+ta.toLocaleString('ja-JP')+'円'),tile);
   assert.doesNotMatch(tile,/今日 /);assert.doesNotMatch(tile,/粗利/);
   /* v1.50.130 確定前の月（今月を除く）の売上と達成率も出す。粗利は出さない */
   {const f10=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),t10=tabOf(f10,'2026-09 会社'),hi=t10.findIndex(r=>r[0]==='会社'),ks=t10[hi].indexOf('実績売上'),kg=t10[hi].indexOf('目標売上');
    /* v1.50.190 ホームは確定前の月のうち次に確定する月だけ（11/9なら9月。10月は報告書の先）。見出しに確定までの残りの日数 */
    assert.match(tile,/9月の売上（11\/14確定・あと5日）・％は達成率/);
    assert.doesNotMatch(tile,/10月の売上/,'only the month that is fixed next');
    assert.doesNotMatch(tile,/11月の売上/,'not this month');
    /* v1.50.188・189 万円・1社1行の表：完了＋施工中（会社の行の実績売上）とうち完了（担当の「完了」の合計）、それぞれ達成率。担当の「その他」は入れない。うち完了は太字 */
    {const st=tabOf(f10,'2026-09 担当'),sh=st.findIndex(r=>r[0]==='会社'),ss=st[sh].indexOf('状態'),sa=st[sh].indexOf('金額'),n=v=>Number(String(v||'').replace(/,/g,''))||0,man=v=>Math.round(v/1e4).toLocaleString('ja-JP')+'万';let A0=0,K=0,W=0,G=0;
     for(const co of ['CP','AT','CPY']){const rows=st.filter(r=>r[0]===co),k=rows.filter(r=>r[ss]==='完了').reduce((t,r)=>t+n(r[sa]),0),w=rows.filter(r=>r[ss]==='施工中').reduce((t,r)=>t+n(r[sa]),0),r=t10.find(x=>x[0]===co),a=n(r[ks]),g=n(r[kg]);A0+=a;K+=k;W+=w;G+=g;
      assert.ok(tile.includes(co+man(k)+Math.round(k/g*100)+'%'+man(a)+Math.round(a/g*100)+'%'),'9月 '+co+' '+tile);/* v1.50.191 左が完了・右が完了＋施工中（棒と同じ順） */
      /* v1.50.190 棒：濃い＝完了、薄い＝施工中、縦の線＝目標。右端は目標の120% */
      const bar=await A.p.$eval('#home-orders .pt-r:has(> b:text-is("'+co+'")) .pt-bar',e=>({k:parseFloat(e.querySelector('.pt-bk').style.width),w:parseFloat(e.querySelector('.pt-bw').style.width),goal:parseFloat(e.querySelector('.pt-goal').style.left)})).catch(()=>null);
      const sc=v=>Math.max(0,Math.min(v/g,1.2))/1.2*100;assert.ok(bar,'bar '+co);assert.ok(Math.abs(bar.k-sc(k))<0.11,'done part '+co);assert.ok(Math.abs(bar.w-(sc(k+w)-sc(k)))<0.11,'work part '+co);assert.ok(Math.abs(bar.goal-83.3)<0.11,'goal line')}
     assert.equal(await A.p.$$eval('#home-orders .pt-sum .pt-bar',a=>a.length),0,'no bar on the total row');
     assert.ok(tile.includes('合計'+man(K)+Math.round(K/G*100)+'%'+man(A0)+Math.round(A0/G*100)+'%'),'合計 '+tile);
     assert.match(tile,/％は達成率完了完了＋施工中完了施工中 目標CP/,'column heads (done first, like the bar) and the legend');
     /* v1.50.191 施工中は斜線（模様）で、完了の塗りと見分ける。見方の印も同じ */
     assert.match(await A.p.$eval('#home-orders .pt-bw',e=>getComputedStyle(e).backgroundImage),/repeating-linear-gradient/,'work part is striped');
     assert.equal(await A.p.$eval('#home-orders .pt-bk',e=>getComputedStyle(e).backgroundImage),'none','done part is solid');
     assert.ok(await A.p.$eval('#home-orders .pt-r:not(.pt-h):not(.pt-sum)',e=>{const k=e.querySelector('.pt-k').getBoundingClientRect(),a=e.querySelector('.pt-a').getBoundingClientRect();return k.right<a.left}),'done column is left of done+work');
     assert.ok(await A.p.$$eval('#home-orders .pt-bar',a=>a.every(e=>e.getBoundingClientRect().width>100)),'bars use the row width');
     assert.equal(await A.p.$eval('#home-orders .pt-k',e=>getComputedStyle(e).fontWeight),'800','done column is bold');
     assert.ok(await A.p.$$eval('#home-orders .pt-r',a=>a.every(e=>e.scrollWidth<=e.clientWidth+1)),'rows fit')}}
   /* v1.50.133 開いた直後（まだ同期していない・売上報告を読んでいない）も、端末の控えで確定前の月を出す */
   {const keep=await A.p.evaluate(()=>{const S=BB.ui.sales;BB.ui.sales=null;BB.render();const t=document.querySelector('#home-orders').textContent;BB.ui.sales=S;BB.render();return t});
    assert.equal(keep,tile,'same tile from the device copy before the report is read');
    assert.ok(await A.p.evaluate(()=>JSON.parse(localStorage.getItem('workhub_prelim_v1')).months.some(m=>m.key==='2026-10')),'copy kept')}
   /* v1.50.192 元帳のタブ（クロが毎晩書く）がある月は、完了・施工中とも元帳から。施工中は「今の全部」。元帳の日付を小さく出す。社員への書き出しにも入る */
   {const f9=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),t9=tabOf(f9,'2026-09 会社'),hi=t9.findIndex(r=>r[0]==='会社'),kg=t9[hi].indexOf('目標売上'),n=v=>Number(String(v||'').replace(/,/g,''))||0,man=v=>Math.round(v/1e4).toLocaleString('ja-JP')+'万';
    const L=[['会社','担当','元帳の担当名','状態','件数','金額','粗利','元帳の更新日','書いた日時'],
     ['CP','架空 一郎','架空一郎','完了','3','1,234,000','400000','2026-11-08','2026-11-08T12:00:00Z'],['CP','業管','業務 管理','完了','2','566,000','100000','2026-11-08',''],['CP','架空 一郎','架空一郎','施工中','5','8,000,000','','2026-11-08',''],
     ['AT','担当未設定','だれか','完了','1','300,000','','2026-11-07',''],['AT','架空 二郎','架空二郎','施工中','2','2,500,000','','2026-11-07',''],
     ['CPY','架空 三郎','架空三郎','完了','4','4,000,000','','2026-11-08',''],['CPY','架空 三郎','架空三郎','施工中','1','600,000','','2026-11-08',''],['XX','だれ','だれ','完了','1','999','','','']];
    f9.tabs.push({title:'2026-09 元帳',sheetId:9901,rows:L});f9.modified='2026-11-09T01:00:00Z';/* 同期はシートの更新日時が変わったときだけ読み直す */
    await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));await A.p.evaluate(()=>BB.go('home'));
    const lt=await A.p.textContent('#home-orders'),g=co=>n(t9.find(r=>r[0]===co)[kg]),pc=(a,b)=>Math.round(a/b*100)+'%';
    for(const [co,k,w] of [['CP',1800000,8000000],['AT',300000,2500000],['CPY',4000000,600000]])assert.ok(lt.includes(co+man(k)+pc(k,g(co))+man(k+w)+pc(k+w,g(co))),'ledger '+co+' '+lt);
    assert.match(lt,/完了完了＋今の施工中完了施工中（今の全部） 目標/,'labels say the work part is everything in progress now');
    assert.match(lt,/元帳 11\/8時点（ATは11\/7）・完了は施工完了から。施工中は月に分けない今の全部/,'ledger date, and the older date of a company whose ledger was not updated (v1.50.193)');
    assert.doesNotMatch(lt,/会社の行と担当の合計が違います/,'no manual-table check when the ledger is used');
    /* v1.50.200 更新日が表計算の「日付」の形（数）や「2026/11/7」の形で届いても、日付なしにしない */
    {const lx=f9.tabs.find(x=>x.title==='2026-09 元帳'),keep=lx.rows.map(r=>r.slice());lx.rows.slice(1).forEach(r=>{if(r[7]==='2026-11-08')r[7]=46334;else if(r[7]==='2026-11-07')r[7]='2026/11/7'});f9.modified='2026-11-09T01:02:00Z';
     await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));await A.p.evaluate(()=>BB.go('home'));
     assert.match(await A.p.textContent('#home-orders'),/元帳 11\/8時点（ATは11\/7）/,'serial / slash dates are read (v1.50.200)');
     lx.rows=keep;f9.modified='2026-11-09T01:03:00Z';await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'))}
    assert.ok(await overflow(A.p)<=0);assert.deepEqual(A.errors,[]);
    if(process.env.SHOT_DIR&&width===400){for(const w of [360,400]){await A.p.setViewportSize({width:w,height:1600});await A.p.locator('#home-orders').screenshot({path:process.env.SHOT_DIR+'/v192-'+w+'.png'});assert.ok(await overflow(A.p)<=0)}
     await A.p.emulateMedia({colorScheme:'dark'});await A.p.setViewportSize({width:360,height:1600});await A.p.locator('#home-orders').screenshot({path:process.env.SHOT_DIR+'/v192-dark-360.png'});await A.p.emulateMedia({colorScheme:'light'});await A.p.setViewportSize({width:400,height:900})}
    const ex=tabOf(G.files.numcp000000000000000001,'売上報告（見るだけ）')||[];assert.ok(ex.some(r=>r[0]==='タブ'&&r[1]==='2026-09 元帳'),'ledger tab goes to the staff export');
    /* 見出しの読めない元帳のタブは使わない（手入力の表のまま）で、読めなかったところに出す */
    const lx=f9.tabs.find(x=>x.title==='2026-09 元帳');lx.rows=[['なにか'],['CP','x']];f9.modified='2026-11-09T01:05:00Z';
    await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));await A.p.evaluate(()=>BB.go('home'));
    assert.equal(await A.p.textContent('#home-orders'),tile,'back to the manual table');
    assert.ok(await A.p.evaluate(()=>BB.ui.sales.months.find(m=>m.key==='2026-09').bad.some(b=>/2026-09 元帳/.test(b))),'unreadable ledger tab is reported');
    f9.tabs.splice(f9.tabs.indexOf(lx),1);f9.modified='2026-11-09T01:10:00Z';await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));await A.p.evaluate(()=>BB.go('home'))}
   /* v1.50.109 小さいタイル：1件単価・前日・ボタンは出さない */
   assert.doesNotMatch(tile,/1件単価|前日|タップして|毎日の受注を見る/);assert.ok(await A.p.$eval('#home-orders .ord-to',e=>{const r=e.getBoundingClientRect(),t=e.closest('#home-orders').getBoundingClientRect();return t.right-r.right<40&&t.bottom-r.bottom<40}),'bottom right');assert.equal(await A.p.$$eval('#home-orders button',a=>a.length),0,'no inner buttons');
   assert.equal(await A.p.$eval('#home-summary .tiles',t=>t.firstElementChild.id),'home-orders','first tile');
   assert.ok(await overflow(A.p)<=0);assert.deepEqual(A.errors,[]);
   if(width===400)await A.p.locator('#home-orders').screenshot({path:path.join(require('node:os').tmpdir(),'ord-tile-400.png')});
   /* v1.50.61 薄い青の背景。社長の端末は「タップして数字を入れる ›」があり、押すと売上報告の「数字を入れる」（今月）が開く */
   assert.equal(await A.p.$eval('#home-orders',e=>getComputedStyle(e).backgroundColor),await A.p.evaluate(()=>{const d=document.createElement('div');d.style.background='var(--blue-soft)';document.body.appendChild(d);const c=getComputedStyle(d).backgroundColor;d.remove();return c}));
   /* v1.50.109 押すと数字タブの「グループ各社売上進捗報告」（今月）へ */
   assert.equal(await A.p.$eval('#home-orders',e=>e.tagName),'BUTTON');
   await A.p.evaluate(()=>{BB.ui.salesMonth='2026-10';BB.ui.salesEdOpen=false;BB.render()});await A.p.evaluate(()=>{document.querySelector('details[data-fold="sales"]')&&(document.querySelector('details[data-fold="sales"]').open=false)});
   await A.p.click('#home-orders');assert.equal(await A.p.evaluate(()=>BB.ui.view),'stats');
   assert.ok(await A.p.$eval('details[data-fold="sales"]',d=>d.open));assert.equal(await A.p.evaluate(()=>BB.ui.salesMonth),'2026-11');
   const top=await A.p.$eval('#stats-sales',e=>e.getBoundingClientRect().top);assert.ok(top>=-2&&top<900,'scrolled to the report '+top);
   await A.p.evaluate(()=>{BB.ui.salesEdOpen=false;BB.go('home')});
   /* 社員の端末：自分の記録シートの「会社の数字の場所」から読む */
   G.files.rec00000000000000000001={id:'rec00000000000000000001',name:'記録',owner:ADMIN,readers:[STAFF],created:'2026-10-01T00:00:00Z',perms:[],tabs:[{title:'会社の数字の場所',sheetId:0,rows:[['会社','ファイルID'],['CP','numcp000000000000000001']]}]};
   const S=await device(width,s=>{window.__acct=s},STAFF);
   await S.p.evaluate(()=>{const d=BB.db.settings.data;d.ob={legacy:true};d.sheetId='rec00000000000000000001';BB.save();BB.go('home')});
   assert.equal(await S.p.$$eval('#home-orders',a=>a.length),0,'nothing before it arrives');
   await S.p.evaluate(()=>BB.gAuthorize(true));await S.p.evaluate(()=>BB.ordLoad());await S.p.evaluate(()=>BB.render());
   assert.equal(await S.p.textContent('#home-orders'),tile.replace(/報告書へ ›$/,'').replace(/\d+月の売上（.*$/,''),'same tile on the staff device (no link until the report arrives; the not-yet-final months come with the report)');
   assert.equal(await S.p.$$eval('#home-orders .ord-go',a=>a.length),0);assert.equal(await S.p.$eval('#home-orders',e=>e.tagName),'DIV');
   if(width===400)await S.p.locator('#home-orders').screenshot({path:path.join(require('node:os').tmpdir(),'ord-tile-staff-400.png')});
   /* v1.50.108 売上報告を全社員に（見るだけ）：社長の同期で会社の数字のファイルに「売上報告（見るだけ）」を書き出し、社員の端末はそれを読んで数字タブに出す。
      入力・シートを開く・確認のボタンは出さない。受注のタイルの会社の行を押すと、その会社の「毎日の受注」が開く */
   assert.ok(tabOf(G.files.numcp000000000000000001,'売上報告（見るだけ）'),'exported by the boss sync');
   await S.p.evaluate(()=>BB.salesViewLoad());await S.p.evaluate(()=>BB.go('home'));
   assert.equal(await S.p.$eval('#home-orders',e=>e.tagName),'BUTTON','v1.50.109 staff tile links to the report too');assert.equal(await S.p.textContent('#home-orders'),tile,'same small tile with the link');
   await S.p.click('#home-orders .ord-to');assert.equal(await S.p.evaluate(()=>BB.ui.view),'stats');await S.p.evaluate(()=>BB.go('home'));
   await S.p.click('#home-orders');assert.equal(await S.p.evaluate(()=>BB.ui.view),'stats');assert.ok(await S.p.$eval('details[data-fold="sales"]',d=>d.open));
   const vt=await S.p.textContent('#stats-sales');assert.match(vt,/見るだけ/);assert.match(vt,/3社の合計/);assert.match(vt,/担当者別/);assert.match(vt,/粗利/);
   assert.equal(await S.p.$$eval('#sales-edit,#sales-eds,#sales-fix,[data-act=salescheck],[data-act=salesload]',a=>a.length),0,'view only');
   assert.ok(['CP','AT','CPY'].every(co=>vt.includes(co)),'all three companies');
   if(width===400)await S.p.locator('#stats-sales').screenshot({path:path.join(require('node:os').tmpdir(),'sales-view-staff-400.png')});
   /* 開き直しても、この端末の控えからすぐ出る */
   await S.p.reload();await S.p.waitForFunction(()=>!!window.BB);await S.p.evaluate(()=>BB.go('stats'));assert.match(await S.p.textContent('#stats-sales'),/見るだけ/);
   assert.ok(await overflow(S.p)<=0);assert.deepEqual(S.errors,[]);await S.c.close();
  });
  /* v1.50.68 売上の確定：月末から N 日（45日）。確定前の月は「速報」。社長は日数を変えられる */
  await check('速報：確定前の月に「速報」、日数を変えると確定日が変わる '+width+'px',async()=>{
   await open(A.p);await A.p.click('[data-sales-month="2026-09"]');
   assert.match(await A.p.textContent('[data-sales-month="2026-09"]'),/速報/);
   assert.match(await A.p.textContent('#stats-sales .sales-prebar'),/9月の売上は 11\/14 に確定します（月末から45日）/);
   assert.ok(await A.p.evaluate(()=>!!document.querySelector('#sales-edit #sales-fix')),'v1.50.112 the fix-day panel is inside 数字を入れる');
   await A.p.evaluate(()=>{document.getElementById('sales-edit').open=true;document.getElementById('sales-fix').open=true});await A.p.fill('#se_fixdays','35');
   await A.p.click('[data-act=salesfix]');await A.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg);
   assert.equal(await A.p.evaluate(()=>BB.ui.salesMsg.ok),true,await A.p.evaluate(()=>BB.ui.salesMsg.text));
   assert.ok(tabOf(G.files.list00000000000000000001,'HUBの設定').some(r=>r[0]==='売上確定までの日数'&&r[1]==='35'));
   /* 9/30＋35日＝11/4 は過ぎているので確定 */
   assert.doesNotMatch(await A.p.textContent('[data-sales-month="2026-09"]'),/速報/);assert.match(await A.p.textContent('#stats-sales'),/9月の売上は確定しています（11\/4）/);
   assert.match(await A.p.textContent('[data-sales-month="2026-10"]'),/速報/);
   assert.ok(await overflow(A.p)<=0);
   await A.p.fill('#se_fixdays','45');await A.p.click('[data-act=salesfix]');await A.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg&&/45日/.test(BB.ui.salesMsg.text));
   assert.deepEqual(A.errors,[]);
  });
  /* v1.50.62 入力できる人（例：専務）：社長が選ぶと、その人の端末の数字タブに売上報告と「数字を入れる」が出て、シートに書ける。外すと消える */
  await check('入力できる人：社長が選ぶとその人の端末で売上報告に数字を入れられ、外すと出なくなる '+width+'px',async()=>{
   const f=Object.values(G.files).find(x=>x.name==='CPG HUB_売上報告（試作・架空）'),rec=G.files.rec00000000000000000001;
   await A.p.evaluate(STAFF=>{const d=BB.db.settings.data;d.staff=[{sheetId:'rec00000000000000000001',email:STAFF,name:'見本 専務',role:'全社',company:'CP'}];BB.save()},STAFF);
   await open(A.p);await A.p.evaluate(()=>{document.getElementById('sales-eds').open=true});
   assert.match(await A.p.textContent('#sales-eds>summary'),/社長だけ/);
   /* v1.50.105 「入力できる人」は会社のカードより下（いちばん下の近く） */
   assert.ok(await A.p.evaluate(()=>{const e=document.getElementById('sales-eds'),cards=[...document.querySelectorAll('#stats-sales .panel')];return cards.length>0&&cards.every(c=>c.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)}),'editors panel below the company cards');
   await A.p.check('[data-sales-ed="rec00000000000000000001"]');await A.p.click('[data-act=saleseds]');await A.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg);
   assert.equal(await A.p.evaluate(()=>BB.ui.salesMsg.ok),true,await A.p.evaluate(()=>BB.ui.salesMsg.text));
   assert.deepEqual(tabOf(rec,'会社の数字の場所').find(r=>r[0]==='売上報告'),['売上報告',f.id,'CP,AT,CPY','45'],'全社の人は3社');
   assert.deepEqual(tabOf(rec,'会社の数字の場所').find(r=>r[0]==='CP'),['CP','numcp000000000000000001'],'company row kept');
   assert.ok(tabOf(G.files.list00000000000000000001,'HUBの設定').some(r=>r[0]==='売上報告を入れる人'&&r[1]==='rec00000000000000000001'));
   assert.match(await A.p.textContent('#sales-eds>summary'),/見本 専務/);
   /* v1.50.66 共有を合わせるとき：3社を入れられる人は会社の数字をどの会社も「編集者」、ふつうの社員はその会社だけ「見るだけ」 */
   {const sp=await A.p.evaluate(STAFF=>BB.numSpecs(BB.db.settings.data.staff.concat([{sheetId:'recX',email:'x@example.com',name:'見本 社員',role:'社員',company:'AT'}]),{CP:'n1',AT:'n2',CPY:'n3'},[]).map(x=>[x.label,x.want]),STAFF);
    assert.deepEqual(sp,[['会社の数字（CP）',[{email:STAFF,role:'writer'}]],['会社の数字（CPY）',[{email:STAFF,role:'writer'}]],['会社の数字（AT）',[{email:STAFF,role:'writer'},{email:'x@example.com',role:'reader'}]]])}
   /* v1.50.67 この端末が会社の数字のファイルを覚えていなくても、保存で会社の行を消さない */
   await A.p.evaluate(()=>{const d=BB.db.settings.data;BB.__keep={numbers:d.numbers,folder:d.folder};d.numbers={};d.folder='';BB.save()});
   await A.p.evaluate(()=>{document.getElementById('sales-eds').open=true});await A.p.click('[data-act=saleseds]');await A.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg);
   assert.deepEqual(tabOf(rec,'会社の数字の場所').find(r=>r[0]==='CP'),['CP','numcp000000000000000001'],'company row kept');
   /* v1.50.67 社長の同期で：会社の数字のファイルを探して覚え、3社を入れられる人の「見るだけ」を「編集者」に上げる */
   await A.p.evaluate(()=>{BB.db.settings.data.folder=BB.__keep.folder;BB.save()});
   G.files.numcp000000000000000001.perms=[{id:'pp1',emailAddress:STAFF,role:'reader',type:'user'}];G.files.numat000000000000000001.perms=[{id:'pp2',emailAddress:STAFF,role:'writer',type:'user'}];G.patches=[];
   await sync(A.p);await A.p.waitForFunction(()=>BB.ui.gsync.rows.some(x=>x.name==='売上報告'));
   assert.deepEqual(G.patches,[['numcp000000000000000001',STAFF,'writer']],'only the reader is raised');
   /* v1.50.72 社長の同期で、社員の記録シートに「担当の候補」（社員全員のフルネーム）を書く */
   await A.p.waitForFunction(()=>String(BB.db.settings.data.namesWritten||'').includes('rec00000000000000000001'));
   assert.deepEqual(tabOf(rec,'担当の候補').map(r=>r.slice(0,4)),[['氏名','会社','シートID','役割'],['見本 専務','CP','rec00000000000000000001','全社']]);assert.equal(tabOf(rec,'担当の候補')[0][4],'照合キー');assert.match(tabOf(rec,'担当の候補')[1][4],/^k[0-9a-z]+$/,'match key, not the Gmail');assert.ok(!JSON.stringify(tabOf(rec,'担当の候補')).includes('@'),'no Gmail in the tab');
   assert.match((await A.p.evaluate(()=>BB.ui.gsync.rows)).find(x=>x.name==='売上報告').msg,/会社の数字の編集者にしました：1件/);
   /* v1.50.83 会社の住所があれば、社長の同期で社員の記録シートの「会社の住所」にも書く（予定を入れるの場所の候補） */
   await A.p.evaluate(()=>{BB.db.settings.data.officeAddrs=[{name:'本社',addr:'○○県○○市○○町1-2-3'}];BB.save()});
   await sync(A.p);await A.p.waitForFunction(()=>String(BB.db.settings.data.namesWritten||'').includes('○○町1-2-3'));
   assert.deepEqual(tabOf(rec,'会社の住所'),[['名前','住所'],['本社','○○県○○市○○町1-2-3']]);
   /* v1.50.125 依頼元の候補：社員一覧にタブがなければ、今までの候補（3社共通）で作る。今までのままなら社員の記録シートには書かない */
   {const L=G.files.list00000000000000000001;/* 本番の同期では、裏の社員の記録（社員一覧の読み込み）が終わってから担当の候補などを書く。ここでは社員一覧の読み込みを先にする */
    await A.p.evaluate(()=>BB.adminSync(()=>{}));assert.equal(await A.p.evaluate(()=>BB.ui.clientTabMissing),true);await sync(A.p);await A.p.waitForFunction(()=>BB.ui.clientTabMissing===false);
    const def=await A.p.evaluate(()=>BB.clientDefault().map(x=>[x.co,x.name]));assert.equal(def.length,8);
    assert.deepEqual(tabOf(L,'依頼元の候補'),[['会社','依頼元の名前'],...def],'seed tab in the staff list');
    assert.equal(tabOf(rec,'依頼元の候補'),null,'not written to staff sheets while default');
    /* 社長がシートで会社ごとに直す → 次の同期で読み、社員の記録シートに書く */
    L.tabs.find(x=>x.title==='依頼元の候補').rows=[['会社','依頼元の名前'],['CP','見本不動産A'],['AT','見本管理B'],['全社','その他'],['','見本共通C']];
    await A.p.evaluate(()=>BB.adminSync(()=>{}));await sync(A.p);await A.p.waitForFunction(()=>String(BB.db.settings.data.namesWritten||'').includes('見本不動産A'));
    assert.deepEqual(tabOf(rec,'依頼元の候補'),[['会社','依頼元の名前'],['CP','見本不動産A'],['AT','見本管理B'],['全社','その他'],['全社','見本共通C']]);
    /* 社員の端末：同期でいつも読む自分の記録シートと一緒に受け取る（ここでは社長の端末を一時的に社員の端末として確かめる） */
    {const got=await A.p.evaluate(async()=>{const d=BB.db.settings.data,keep=d.clientNames;d.admin=false;d.clientNames=null;try{await BB.sharedCheck('rec00000000000000000001');return d.clientNames}finally{d.admin=true;d.clientNames=keep;BB.save()}});
     assert.deepEqual(got,[{co:'CP',name:'見本不動産A'},{co:'AT',name:'見本管理B'},{co:'全社',name:'その他'},{co:'全社',name:'見本共通C'}],'staff device receives')}
    /* 受付画面：会社で候補が変わる・打つと絞られる・押すと入る */
    await A.p.evaluate(()=>BB.go('new'));await A.p.click('[data-nco="CP"]');
    const chips=()=>A.p.$$eval('#n_clientChips [data-ncl]',a=>a.map(x=>x.dataset.ncl));
    assert.deepEqual(await chips(),['見本不動産A','その他','見本共通C']);
    await A.p.click('[data-nco="AT"]');assert.deepEqual(await chips(),['見本管理B','その他','見本共通C']);
    await A.p.fill('#n_client','共通');assert.deepEqual(await chips(),['見本共通C']);
    await A.p.fill('#n_client','ないもの');assert.deepEqual(await chips(),[]);assert.match(await A.p.textContent('#n_clientChips'),/候補にありません/);
    await A.p.fill('#n_client','');await A.p.click('[data-ncl="見本管理B"]');assert.equal(await A.p.inputValue('#n_client'),'見本管理B');
    assert.equal(await A.p.getAttribute('[data-ncl="見本管理B"]','aria-pressed'),'true');
    assert.ok(await overflow(A.p)<=0,'overflow');await A.p.evaluate(()=>BB.go('home'));}
   /* v1.50.84 地図の候補キーも社員の記録シートの「HUBの設定」に書く */
   await A.p.evaluate(()=>{BB.db.settings.data.placesKey='FAKE-KEY';BB.save()});
   await sync(A.p);await A.p.waitForFunction(()=>String(BB.db.settings.data.namesWritten||'').includes('FAKE-KEY'));
   assert.deepEqual(tabOf(rec,'HUBの設定'),[['項目','値'],['地図の候補キー','FAKE-KEY']]);
   assert.deepEqual(await A.p.evaluate(()=>BB.db.settings.data.numbers),{CP:'numcp000000000000000001',AT:'numat000000000000000001'},'found and remembered');
   G.files.numcp000000000000000001.perms=[];G.files.numat000000000000000001.perms=[];await open(A.p);/* 同期でホームに戻るので、売上報告を開き直す */
   /* 共有（編集者）がまだのとき：その人の端末に理由が出る */
   const E2=await device(width,s=>{window.__acct=s},STAFF);
   await E2.p.evaluate(()=>{const d=BB.db.settings.data;d.ob={legacy:true};d.sheetId='rec00000000000000000001';BB.save()});
   await E2.p.evaluate(()=>BB.gAuthorize(true));await E2.p.evaluate(()=>BB.ordAfterSync());await E2.p.evaluate(()=>{BB.go('stats');document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true)});
   assert.match(await E2.p.textContent('#stats-sales'),/共有（編集者）を頼んでください/);
   /* 社長がGoogleで編集者に加えたあと（v1.50.114 同じ中身がもうあれば書かないので、ここでは会社の数字の今月の受注を古くしておく） */
   f.writers=[STAFF];for(const id of ['numcp000000000000000001','numat000000000000000001']){const t=G.files[id].tabs.find(x=>x.title==='今月の受注');if(t)t.rows=[]}
   await E2.p.evaluate(()=>BB.ordAfterSync());await E2.p.evaluate(()=>{BB.go('stats');document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true)});
   const t=await E2.p.textContent('#stats-sales');assert.match(t,/入力できる人/);assert.doesNotMatch(t,/共有（編集者）を頼んで/);
   /* v1.50.66 3社を入れられる人（全社）は今月の受注も書き出す。会社の数字が「見るだけ」なら書けない理由を出す */
   assert.match(t,/社員への今月の受注を書けなかった会社：CP：書く共有がありません（見るだけ）/);
   G.files.numcp000000000000000001.writers=[STAFF];G.calls=[];
   await E2.p.evaluate(()=>BB.ordAfterSync());await E2.p.evaluate(()=>{BB.go('stats');document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true)});
   assert.doesNotMatch(await E2.p.textContent('#stats-sales'),/書けなかった会社/);
   assert.ok(G.calls.some(c=>c[0]===STAFF&&c[1]!=='GET'&&c[2].includes('numcp000000000000000001')),'written by the editor');
   /* v1.50.90 中身が同じなら、3社を入れられる人も次は書き直さない */
   G.calls=[];await E2.p.evaluate(()=>BB.ordAfterSync());
   assert.ok(!G.calls.some(c=>c[0]===STAFF&&c[1]!=='GET'&&c[2].includes('numcp000000000000000001')),'not rewritten when unchanged');
   /* v1.50.114 同期を短くする（専務の端末の「今月の受注」20.7秒）：「会社の数字の場所」は1回だけ読む。自分で売上報告を読めたら、書き出された今月の受注は読み直さない */
   {const mine=G.calls.filter(c=>c[0]===STAFF),ptr=mine.filter(c=>c[1]==='GET'&&/values:batchGet/.test(c[2])&&c[3].includes('会社の数字の場所')).length,
      ordReads=mine.filter(c=>c[1]==='GET'&&/values:batchGet/.test(c[2])&&c[3].includes('今月の受注')).length;
    console.log('CALLS',mine.length,'ptr',ptr,'ordReads',ordReads);
    assert.equal(ptr,1,'pointer read once');assert.equal(ordReads,0,'no re-read of the exported orders when unchanged');}
   /* 社長の端末が先に同じ中身を書いていれば（この端末の控えがなくても）、書き直さない */
   await E2.p.evaluate(()=>localStorage.removeItem('workhub_ord_done_v1'));G.calls=[];await E2.p.evaluate(()=>BB.ordAfterSync());
   assert.ok(!G.calls.some(c=>c[0]===STAFF&&c[1]!=='GET'&&c[2].includes('numcp000000000000000001')),'not rewritten when the file already has the same content');
   assert.ok(await E2.p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('workhub_ord_done_v1')||'{}')).length>0),'remembered');
   {const rows=tabOf(G.files.numcp000000000000000001,'今月の受注');assert.equal(rows.length,4);assert.equal(rows[1][6],'2026-11-09')}
   delete G.files.numcp000000000000000001.writers;
   assert.equal(await E2.p.$$eval('[data-act=salescheck]',a=>a.length),0,'boss check is only for the boss');assert.equal(await E2.p.$$eval('#sales-eds,[data-act=salesdemo]',a=>a.length),0,'no admin controls');
   /* v1.50.72 社員の端末：担当の候補があれば、担当はフルネームから選ぶ（名字だけの「黒木」は出ない） */
   {await E2.p.evaluate(()=>{const d=BB.db.settings.data;d.nameCands={sheetId:d.sheetId,list:[{name:'黒木 見本一',company:'CP',sheetId:'recA'},{name:'黒木 見本二',company:'CPY',sheetId:'recB'},{name:'見本 専務',company:'CP',sheetId:'rec00000000000000000001'}]};BB.save();BB.go('new')});
    const o=await E2.p.$$eval('#n_tantou option',a=>a.map(x=>x.value));assert.ok(o.includes('黒木 見本一')&&o.includes('黒木 見本二')&&!o.includes('黒木')&&!o.includes('トシ'),o.join());/* 社員の端末に「社長」は出さない */
    assert.equal(await E2.p.$eval('#n_tantou',x=>x.value),'見本 専務','own name selected first');}
   await E2.p.evaluate(()=>BB.go('home'));await E2.p.click('#home-orders');assert.equal(await E2.p.evaluate(()=>BB.ui.view),'stats');
   await E2.p.evaluate(()=>{document.getElementById('sales-edit').open=true});
   await E2.p.click('[data-sales-edco="AT"]');await E2.p.click('[data-sales-edkind="day"]');await E2.p.selectOption('#se_day','12');
   await E2.p.fill('#se_day_n','3');await E2.p.fill('#se_day_amt','333,000');G.calls=[];
   await E2.p.click('[data-act=salessave]');await E2.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg);
   assert.equal(await E2.p.evaluate(()=>BB.ui.salesMsg.ok),true,await E2.p.evaluate(()=>BB.ui.salesMsg.text));
   const row=tabOf(f,'2026-11 受注').find(r=>r[0]==='AT'&&Number(r[1])===12);assert.ok(row,'row');assert.equal(Number(String(row[2]).replace(/,/g,'')),3);assert.equal(Number(String(row[3]).replace(/,/g,'')),333000);
   assert.ok(G.calls.some(c=>c[0]===STAFF&&c[1]!=='GET'&&c[2].includes(f.id)),'written by the editor');
   assert.ok(await overflow(E2.p)<=0);
   /* 社長が外すと、次の同期で出なくなる */
   await A.p.evaluate(()=>{document.getElementById('sales-eds').open=true});await A.p.uncheck('[data-sales-ed="rec00000000000000000001"]');await A.p.click('[data-act=saleseds]');await A.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg);
   assert.ok(!tabOf(rec,'会社の数字の場所').some(r=>r[0]==='売上報告'));
   await E2.p.evaluate(()=>BB.ordAfterSync());await E2.p.evaluate(()=>BB.go('stats'));assert.equal(await E2.p.$$eval('#sales-edit,[data-act=salesload]',a=>a.length),0,'v1.50.108 no input after removal (the view-only report may still show)');
   await E2.p.evaluate(()=>BB.go('home'));assert.equal(await E2.p.$$eval('#home-orders button',a=>a.length),0);
   assert.deepEqual(E2.errors,[]);await E2.c.close();
   /* v1.50.64 GMは自分の会社（GMの会社）だけ入れられる */
   G.files.rec00000000000000000002={id:'rec00000000000000000002',name:'記録2',owner:ADMIN,readers:[STAFF2],tabs:[{title:'会社の数字の場所',sheetId:0,rows:[['会社','ファイルID']]}]};f.writers=[STAFF2];
   await A.p.evaluate(STAFF2=>{const d=BB.db.settings.data;d.staff.push({sheetId:'rec00000000000000000002',email:STAFF2,name:'見本 GM',role:'GM',gmCo:'CPY',company:'CPY'});BB.save();BB.render()},STAFF2);
   await A.p.evaluate(()=>{document.getElementById('sales-eds').open=true});
   assert.match(await A.p.textContent('#sales-eds'),/GM・入れられる会社 CPY/);
   await A.p.check('[data-sales-ed="rec00000000000000000002"]');await A.p.click('[data-act=saleseds]');await A.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg&&/保存しました/.test(BB.ui.salesMsg.text));
   assert.deepEqual(tabOf(G.files.rec00000000000000000002,'会社の数字の場所').find(r=>r[0]==='売上報告'),['売上報告',f.id,'CPY','45']);
   const E3=await device(width,s=>{window.__acct=s},STAFF2);
   await E3.p.evaluate(()=>{const d=BB.db.settings.data;d.ob={legacy:true};d.sheetId='rec00000000000000000002';BB.save()});
   await E3.p.evaluate(()=>BB.gAuthorize(true));await E3.p.evaluate(()=>BB.ordAfterSync());
   await E3.p.evaluate(()=>{BB.ui.salesEdOpen=true;BB.go('stats');document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true)});
   assert.deepEqual(await E3.p.$$eval('[data-sales-edco]',a=>a.map(x=>x.dataset.salesEdco)),['CPY'],'only own company');
   /* 画面を通さずに別の会社を選んでも書かない */
   const before=JSON.stringify(tabOf(f,'2026-11 受注'));
   await E3.p.evaluate(()=>{BB.ui.salesEd={co:'AT',kind:'day',day:12};BB.render()});
   await E3.p.click('[data-act=salessave]');await E3.p.waitForFunction(()=>!BB.ui.salesBusy&&BB.ui.salesMsg);
   assert.equal(await E3.p.evaluate(()=>BB.ui.salesMsg.ok),false);assert.match(await E3.p.evaluate(()=>BB.ui.salesMsg.text),/ATの数字は入れられません/);
   assert.equal(JSON.stringify(tabOf(f,'2026-11 受注')),before,'nothing written');
   assert.ok(await overflow(E3.p)<=0);assert.deepEqual(E3.errors,[]);await E3.c.close();
   assert.deepEqual(A.errors,[]);delete f.writers;
   await A.p.evaluate(()=>{BB.db.settings.data.staff=[];BB.save()});
  });
  await A.c.close();
  /* 社員の端末には出ない */
  const E=await device(width);
  await check('社員の端末（社長でない）には売上報告が出ない '+width+'px',async()=>{
   await E.p.evaluate(()=>{BB.db.settings.data.ob={legacy:true};BB.save();BB.go('stats')});
   assert.equal(await E.p.$$eval('#stats-sales',a=>a.length),0);assert.deepEqual(E.errors,[]);
  });
  await E.c.close();
 }
 /* 読み取りの単体：見出しの行を探す・行の位置が前後してもよい・会社名の間違い */
 await check('見出しの行を探して読む（前に空行やメモがあってもよい）。3つの表（会社・担当者別・毎日の受注）を読み、知らない会社名・状態は読めなかったところに出す',async()=>{
  const P=await device(400);
  const r=await P.p.evaluate(()=>BB.salesParse([['メモ'],[],
   ['会社','目標売上','目標粗利','実績売上','実績粗利','前月売上','前月粗利','最終粗利予想','人件費','Notes未入力','社長確認日','本部長確認日','GM確認日','GMの名前','更新日'],
   ['CP','1,000','500','800','300','700','200','','100','2','10/2','10/1','10/1','見本 GM','10/3'],['XX','1','1','1','1','','','','','','','','','',''],[],
   ['会社','区分','担当','状態','物件数','基準値','金額','粗利'],['AT','営業①','見本 九郎','完了','2','','100','50'],['AT','営業①','見本 九郎','途中','1','','30','5'],[],
   ['会社','日','受注件数','受注金額'],['CP','1','3','55,000'],['CP','40','1','1']]));
  assert.deepEqual(r.cos.map(c=>[c.co,c['目標売上'],c['実績売上'],c['前月粗利'],c['最終粗利予想'],c['人件費'],c['Notes未入力'],c['社長確認日'],c['GMの名前'],c['更新日']]),[['CP',1000,800,200,null,100,2,'10/2','見本 GM','10/3']]);
  assert.deepEqual(r.staff.map(x=>[x.co,x.group,x.name,x.state,x.n,x.amt]),[['AT','営業①','見本 九郎','完了',2,100],['AT','営業①','見本 九郎','途中',1,30]]);
  assert.deepEqual(r.days,[{co:'CP',day:1,n:3,amt:55000,row:12}]);assert.deepEqual(r.cos.map(c=>c.row),[4]);
  const bad=r.bad.join('／');assert.match(bad,/会社「XX」/);assert.match(bad,/状態「途中」/);assert.match(bad,/「日」/);
  await P.c.close();
 });
 console.log('ALL PASS',results.length);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
