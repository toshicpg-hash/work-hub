/* Synthetic fixtures only (fictional IDs and numbers). Google requests are answered by an in-memory fake; no live accounts or network writes.
   v1.50.159 確定前の月の担当ごとの「最後に見直した日」。3日以内に見直していない担当がいる会社は、確定前の確認を押せない
   v1.50.163 会社の数字の更新日が3日より前（空）だと、確認（今月・確定前の毎日、確定していない月の月1回）は押せない。「見直した」だけでは外れない */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.PC={get db(){return DB},get ui(){return ui},G,go,render,save,salesLoad,salesChkReflect,salesViewRows,salesViewParse,salesViewUse,pchkMonth,rvPeople,salesPchkPress,salesReview,salesUpd,salesUpdDay,salesMonPress,salesChkPress,dchkList,salesDayChk,DSCOPE,GSCOPE};';
const SALES='salesfixture00000000000002';
const CO=['会社','目標売上','目標粗利','実績売上','実績粗利','前月売上','前月粗利','最終粗利予想','人件費','Notes未入力','社長確認日','本部長確認日','GM確認日','GMの名前','更新日'];
const coRows=()=>[CO,['CP',100,50,80,40,0,0,'','','','','','','見本GM','11/23'],['AT',100,50,30,10,0,0,'','','','','','','見本GM2','11/23'],['CPY',100,50,70,30,0,0,'','','','','','','見本GM3','11/23']];
const st=k=>[['会社','区分','担当','状態','物件数','基準値','金額','粗利']].concat(k==='2026-10'?[['CP','見本部','見本A','完了',1,'',1000,500],['CP','見本部','見本A','施工中',2,'',2000,''],['CP','見本部','見本B','完了',0,'',0,0],['CP','見本部','見本B','施工中',1,'',3000,''],['CP','','営業外売上（見本）','その他',1,'',100,100]]:[]);
let server,browser,origin;
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const tabName=r=>{const m=r.match(/^'((?:[^']|'')+)'/);return m?m[1].replace(/''/g,"'"):r.split('!')[0]};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const F={};for(const k of ['2026-09','2026-10','2026-11']){F[k+' 会社']=coRows();F[k+' 担当']=st(k);F[k+' 受注']=[['会社','日','受注件数','受注金額']];F[k+' 確認']=[['会社','日','社長','本部長','GM']]}
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.route('**/*',async r=>{
  const u=r.request().url(),m=r.request().method();
  if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});
  if(u.startsWith(origin+'/'))return r.continue();
  const J=(o,s=200)=>r.fulfill({status:s,contentType:'application/json',body:JSON.stringify(o)});
  const U=new URL(u),p=decodeURIComponent(U.pathname),mm=p.match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/);if(!mm)return J({});const rest=mm[2];
  if(m==='GET'&&!rest)return J({properties:{title:'見本'},sheets:Object.keys(F).map((t,i)=>({properties:{title:t,sheetId:i}}))});
  if(rest==='/values:batchGet')return J({valueRanges:U.searchParams.getAll('ranges').map(x=>({values:structuredClone(F[tabName(x)]||[])}))});
  if(rest===':batchUpdate'){for(const q of r.request().postDataJSON().requests)if(q.addSheet)F[q.addSheet.properties.title]=[];return J({replies:[{}]})}
  if(rest==='/values:batchUpdate'){for(const d of r.request().postDataJSON().data){const q=d.range.match(/^'(.+)'!([A-Z])(\d+)(?::([A-Z])\d+)?$/),t=F[q[1]],row=Number(q[3])-1,c0=q[2].charCodeAt(0)-65;while(t.length<=row)t.push([]);d.values[0].forEach((v,j)=>{t[row][c0+j]=v===true||v==='TRUE'?true:v===false||v==='FALSE'?false:v})}return J({})}
  const ap=rest.match(/^\/values\/(.+):append$/);if(ap){F[tabName(ap[1])].push(...r.request().postDataJSON().values);return J({})}
  const vp=rest.match(/^\/values\/(.+?)(:clear)?$/);if(vp){const t=tabName(vp[1]);if(vp[2]){F[t]=[];return J({})}if(m==='PUT'){const one=vp[1].match(/!([A-Z])(\d+)$/),v=r.request().postDataJSON().values;if(one&&v.length===1&&v[0].length===1){const row=Number(one[2])-1,col=one[1].charCodeAt(0)-65;while(F[t].length<=row)F[t].push([]);F[t][row][col]=v[0][0]===true||v[0][0]==='TRUE'?true:v[0][0];return J({})}F[t]=structuredClone(v);return J({})}}
  return J({});
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.install({time:new Date('2026-11-24T03:00:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.PC);
 await p.evaluate(SALES=>{const d=PC.db.settings.data;d.admin=true;d.salesId=SALES;PC.G.token='t';PC.G.exp=Date.now()+3600e3;PC.G.scope=PC.DSCOPE+' '+PC.GSCOPE;PC.save()},SALES);

 const open=async()=>{await p.evaluate(()=>{PC.ui.salesMonth='2026-10';PC.ui.salesMonthPicked=true;PC.ui.salesCoOpen={CP:true};PC.go('stats')});await p.evaluate(()=>{document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true);document.querySelectorAll('details.sales-card,details.sales-staff').forEach(d=>d.open=true)})};
 const card='details.sales-card[data-sales-co="CP"]';
 await check('v1.50.178 3日以内に見直した担当が1人もいないと、確定前の確認（社長）は押せず、理由を出す。担当者別に「最終見直し なし」（400px）',async()=>{
  await p.evaluate(async()=>{await PC.salesLoad()});await open();
  const b=p.locator(card+' .sales-pchk [data-act=salespchk][data-k=boss]');assert.equal(await b.count(),1);assert.equal(await b.isDisabled(),true,'nobody reviewed');
  assert.match(await p.textContent(card+' .sales-rv-why'),/まだ押せません：3日以内に見直した担当がいません（見本A：見直しなし・見本B：見直しなし）/);
  assert.match(await p.textContent(card+' .sales-rv-box'),/1人でも3日以内に見直していれば確認は押せます。1人も見直していないときは押せません。/);
  {const err=await p.evaluate(async()=>{try{await PC.salesPchkPress('2026-10','CP','boss');return ''}catch(e){return e.message}});assert.match(err,/3日以内に見直した担当がいないので、確認は押せません/);}
  const tbl=await p.textContent(card+' .sales-st');assert.match(tbl,/見本A最終見直し なし/);assert.doesNotMatch(tbl,/営業外売上（見本）最終見直し/,'その他 row has no review');
  assert.equal(await p.locator(card+' .sales-rv.stale').count(),2);
  assert.equal(F['確定前の確認'],undefined,'nothing written yet');
  /* 社長の気づき（GMが2つのボタンを取り違え）：見出し・説明・ボタンの言葉で分ける。何日押していないかを出す */
  const pb=await p.textContent(card+' .sales-pchk');assert.match(pb,/10月分・毎日の確認（確定前・今日 24日）/);assert.match(pb,/毎日押すボタンです。/);assert.match(pb,/社長：まだ押していない/);
  assert.match(await b.textContent(),/^【毎日】10月（確定前）の今日の分を確認済みにする（社長）$/);
  const mb=await p.textContent(card+' .sales-mon');assert.match(mb,/この月の確認（月に1回）10月分/);assert.match(mb,/月に1回だけ押すボタンです。.*「毎日の確認（確定前）」とは別/);/* v1.50.213 社長（12/17）：月1回の確認は確定のあとに押せる。確定前（11/24）はボタンを出さず、確定日を知らせる */
  assert.doesNotMatch(mb,/【月1回】/);assert.match(mb,/10月の数字は12\/15に確定します。月1回の確認は、確定のあとに押せます。/);
  {const err=await p.evaluate(async()=>{try{await PC.salesMonPress('2026-10','CP','boss');return ''}catch(e){return e.message}});assert.match(err,/10月分の月1回の確認は、12\/15の確定のあとに押せます/);}
  /* 11月（今月）・9月（確定済み）には出さない */
  assert.deepEqual(await p.evaluate(()=>{const S=PC.ui.sales;return S.months.filter(m=>m.key!=='2026-10').map(m=>PC.pchkMonth(m.key))}),[false,false]);
  const ov=await p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section')].map(x=>x.scrollWidth-x.clientWidth))});assert.ok(ov<=0,'overflow '+ov);
  await p.locator(card+' .sales-pchk').screenshot({path:path.join(require('node:os').tmpdir(),'sales-review-400.png')});
 });
 await check('「見直した（変わりなし）」で、その担当の完了・施工中の行に今日の日付を残す（タブを作る・数字は変えない）。1人見直すと押せる・全員そろうと一言が消える',async()=>{
  const before=JSON.stringify(F['2026-10 担当']);
  await p.click(card+' [data-act=salesrv][data-name="見本A"]');await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.equal(await p.evaluate(()=>PC.ui.salesMsg&&PC.ui.salesMsg.ok),true,await p.evaluate(()=>JSON.stringify(PC.ui.salesMsg)));
  assert.deepEqual(F['担当の見直し'].map(r=>r.slice(0,6)),[['月','会社','担当','状態','見直した日','見直した人'],['2026-10','CP','見本A','完了','2026-11-24','社長'],['2026-10','CP','見本A','施工中','2026-11-24','社長']]);
  assert.equal(JSON.stringify(F['2026-10 担当']),before,'numbers untouched');
  await open();assert.equal(await p.locator(card+' .sales-pchk [data-act=salespchk][data-k=boss]').isDisabled(),false,'one reviewed (見本A) is enough; 見本B not reviewed');
  assert.equal(await p.locator(card+' .sales-rv-why').count(),0,'no blocking message');
  const rn=await p.textContent(card+' .sales-rv-note');assert.match(rn,/3日より前から見直していない担当がいます（見本B：見直しなし）。完工がなく数字が動いていない担当なら、そのまま確認してかまいません。/);assert.doesNotMatch(rn,/見本A|まだ押せません/);
  assert.match(await p.textContent(card+' .sales-st'),/見本A最終見直し 11\/24（今日）/);
  await p.click(card+' [data-act=salesrv][data-name="見本B"]');await p.waitForFunction(()=>!PC.ui.salesBusy);await open();
  assert.equal(await p.locator(card+' .sales-rv-note').count(),0);
  await p.click(card+' .sales-pchk [data-act=salespchk][data-k=boss]');await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.equal(await p.evaluate(()=>PC.ui.salesMsg&&PC.ui.salesMsg.ok),true);assert.deepEqual(F['確定前の確認'][1],['2026-10','CP','2026-11-24',true,false,false]);
  await open();assert.match(await p.textContent(card+' .sales-pgap'),/社長：今日押した/);
  /* 本部長が2日前に押したきり */
  await p.evaluate(()=>{PC.ui.sales.pchk.push({key:'2026-10',co:'CP',date:'2026-11-22',boss:false,hq:true,gm:false,row:9});PC.render()});await open();
  assert.match(await p.textContent(card+' .sales-pgap'),/本部長：2日押していない（最後 11\/22）/);assert.equal(await p.locator(card+' .sales-pgap span.red').count(),2,'本部長 2 days and GM never are red');
 });
 await check('3日前までは目印なし、4日前になると赤（日付が進んだとき）。v1.50.178 から、全員赤なら押せず、1人でも3日以内なら押せる',async()=>{
  const st=async day=>{await p.evaluate(day=>{PC.ui.sales.rv=PC.ui.sales.rv.map(x=>({...x,date:day}))},day);return p.evaluate(()=>{const S=PC.ui.sales,M=S.months.find(m=>m.key==='2026-10');return PC.rvPeople(S,M,'CP').map(x=>[x.name,x.ago,x.stale])})};
  assert.deepEqual(await st('2026-11-21'),[['見本A',3,false],['見本B',3,false]]);
  assert.deepEqual(await st('2026-11-20'),[['見本A',4,true],['見本B',4,true]]);
  /* v1.50.178 全員4日前（1人も見直していない）なら押せない。1人だけ今日見直せば、ほかが4日前でも押せる */
  const press=()=>p.evaluate(async()=>{try{await PC.salesPchkPress('2026-10','CP','boss');return ''}catch(e){return e.message}});
  assert.match(await press(),/3日以内に見直した担当がいないので/);
  await p.evaluate(()=>{const S=PC.ui.sales;S.rv=S.rv.concat(S.rv.filter(r=>r.name==='見本A').map(r=>({...r,date:'2026-11-24'})))});
  assert.deepEqual(await p.evaluate(()=>{const S=PC.ui.sales,M=S.months.find(m=>m.key==='2026-10');return PC.rvPeople(S,M,'CP').map(x=>[x.name,x.stale])}),[['見本A',false],['見本B',true]]);
  assert.equal(await press(),'','one fresh review is enough');
  await p.evaluate(async()=>{await PC.salesLoad()});
 });
 await check('v1.50.163 会社の更新日が3日より前だと、見直しがそろっていても確定前・月1回の確認は押せず、理由を出す。確定した月の月1回は止めない（400px）',async()=>{
  /* 今は 11/24（社長は今日の確定前の確認を押し済み）。10月の会社の行の更新日を 11/20（4日前）にする */
  F['2026-10 会社'].forEach(r=>{if(r[0]==='CP')r[14]='11/20'});await p.evaluate(async()=>{await PC.salesLoad()});await open();
  assert.equal(await p.locator(card+' .sales-rv-note').count(),0,'reviews are all fresh');
  /* v1.50.213 確定前の月（10月）には月1回の確認のボタンを出さない（確定のあとに押す）。確定前の確認は更新日で止める */
  assert.equal(await p.locator(card+' [data-act=salesmon]').count(),0,'no monthly button for the unfixed month');
  {const err=await p.evaluate(async()=>{try{await PC.salesPchkPress('2026-10','CP','boss');return ''}catch(e){return e.message}});assert.match(err,/CPの会社の数字の更新日が11\/20（4日前）なので、確認は押せません/,'pchk')}
  {const err=await p.evaluate(async()=>{try{await PC.salesMonPress('2026-10','CP','boss');return ''}catch(e){return e.message}});assert.match(err,/確定のあとに押せます/,'mon')}
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(ov<=0,'overflow '+ov);
  await p.locator(card).screenshot({path:path.join(require('node:os').tmpdir(),'sales-upd-400.png')});
  /* 空・年またぎ・3日前は押せる */
  assert.deepEqual(await p.evaluate(()=>[PC.salesUpdDay('2026-10','11/21'),PC.salesUpdDay('2026-10','10/30'),PC.salesUpdDay('2026-10','2026/11/2'),PC.salesUpdDay('2026-10',''),PC.salesUpdDay('2026-10','見本')]),['2026-11-21','2026-10-30','2026-11-02','','']);
  F['2026-10 会社'].forEach(r=>{if(r[0]==='CP')r[14]='11/21'});await p.evaluate(async()=>{await PC.salesLoad()});await open();
  assert.equal(await p.locator(card+' .sales-upd-why').count(),0,'3 days ago is fine');
  /* 確定した月（9月）は、更新日が古くても月1回の確認を止めない */
  F['2026-09 会社'].forEach(r=>{if(r[0]==='CP')r[14]='10/01'});await p.evaluate(async()=>{await PC.salesLoad()});
  await p.evaluate(()=>{PC.ui.salesMonth='2026-09';PC.ui.salesMonthPicked=true;PC.render()});await p.evaluate(()=>document.querySelectorAll('details.sales-card').forEach(d=>d.open=true));
  assert.equal(await p.locator(card+' .sales-mon [data-act=salesmon][data-k=boss]').isDisabled(),false,'fixed month is not blocked');assert.equal(await p.locator(card+' .sales-upd-why').count(),0);
  F['2026-10 会社'].forEach(r=>{if(r[0]==='CP')r[14]='11/23'});F['2026-09 会社'].forEach(r=>{if(r[0]==='CP')r[14]='11/23'});await p.evaluate(async()=>{await PC.salesLoad()});
 });
 await check('GM・本部長の端末（売上報告を開けない）：記録シートの「売上の確認」に rv の行を書き、社長の同期で「担当の見直し」に入る。できない人のものは入れない',async()=>{
  await p.evaluate(()=>{const d=PC.db.settings.data;d.staff=[{name:'見本 本部',sheetId:'sheetHQ',role:'全社',company:'CP,CPY,AT',gmCo:'CP',removed:false},{name:'見本 社員',sheetId:'sheetST',role:'社員',company:'CP',gmCo:'',removed:false}];
   PC.ui.corp={data:[{ok:true,s:{sheetId:'sheetHQ'},salesChk:[{月:'2026-10',会社:'CP',日:'見本B',役割:'rv',押した日時:'2026-11-24T02:00:00Z',名前:'見本 本部'}]},{ok:true,s:{sheetId:'sheetST'},salesChk:[{月:'2026-10',会社:'CP',日:'見本A',役割:'rv',押した日時:'2026-11-24T02:00:00Z',名前:'見本 社員'}]}]}});
  const n0=F['担当の見直し'].length;await p.evaluate(()=>PC.salesChkReflect());
  const added=F['担当の見直し'].slice(n0).map(r=>r.slice(0,6));
  assert.deepEqual(added,[],'same day as already reviewed rows (by 社長) is not duplicated');
  await p.evaluate(()=>{PC.ui.corp.data[0].salesChk[0].押した日時='2026-11-24T23:00:00Z'});/* 11/25 JST */
  await p.clock.setFixedTime(new Date('2026-11-25T03:00:00Z'));await p.evaluate(async()=>{PC.G.exp=Date.now()+3600e3;await PC.salesLoad();await PC.salesChkReflect()});
  assert.deepEqual(F['担当の見直し'].slice(n0).map(r=>r.slice(0,6)),[['2026-10','CP','見本B','完了','2026-11-25','見本 本部'],['2026-10','CP','見本B','施工中','2026-11-25','見本 本部']],'only the 本部長 row; the 社員 row is ignored');
 });
 await check('見る人の端末：書き出しに「担当の見直し」が入り、見直しの日と押せない理由が同じように出る',async()=>{
  const raw=await p.evaluate(()=>PC.ui.salesRaw),rows=await p.evaluate(raw=>PC.salesViewRows(raw,'2026-11-25T03:00:00Z'),raw);
  assert.ok(rows.some(r=>r[0]==='担当の見直し'));const back=await p.evaluate(rows=>PC.salesViewParse(rows),rows);assert.equal(back.rv.length,F['担当の見直し'].length);
 });
 await check('担当の数字を直したときも、直した行に今日の見直しの日を残す',async()=>{
  await open();await p.evaluate(()=>{PC.ui.salesEdOpen=true;PC.render()});await p.evaluate(()=>{document.querySelectorAll('details').forEach(d=>{if(d.closest('#stats-sales'))d.open=true})});
  await p.click('[data-sales-edco="CP"]');await p.click('[data-sales-edkind="st"]');
  const n0=F['担当の見直し'].length;await p.fill('#se_st_1_amt','2,500');await p.click('[data-act=salessave]');await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.equal(await p.evaluate(()=>PC.ui.salesMsg&&PC.ui.salesMsg.ok),true,await p.evaluate(()=>JSON.stringify(PC.ui.salesMsg)));
  assert.equal(F['2026-10 担当'][2][6],2500,'number saved');
  assert.deepEqual(F['担当の見直し'].slice(n0).map(r=>r.slice(0,6)),[['2026-10','CP','見本A','施工中','2026-11-25','社長']],'only the edited row');
 });
 await check('v1.50.161 みんなの同期の状況：社長の書き出しに全員の最終同期が入り、社員の端末のホームにたたんで出る（今日まだの人は赤・400px）',async()=>{
  await p.evaluate(()=>{PC.ui.corp={at:Date.parse('2026-11-25T02:00:00Z'),data:[{ok:true,s:{name:'見本 一郎',company:'CP',lastSync:'2026-11-25 09:10'},receiptRead:{version:'v1.50.161・11/30更新'}},{ok:true,s:{name:'見本 二郎',company:'AT',lastSync:'2026-11-24 18:00'},receiptRead:{version:'v1.50.156・11/27更新'}},{ok:false,s:{name:'見本 三郎',company:'CPY,AT'}},{ok:true,s:{name:'見本 外れ',company:'CP',removed:true,lastSync:'2026-11-25 08:00'}}]}});
  const raw=await p.evaluate(()=>PC.ui.salesRaw),rows=await p.evaluate(raw=>PC.salesViewRows(raw,'2026-11-25T03:00:00Z'),raw);
  const r=rows.find(x=>x[0]==='同期の状況');assert.ok(r,'row exported');assert.deepEqual(JSON.parse(r[1]),[['見本 一郎','CP','2026-11-25 09:10','v1.50.161・11/30更新'],['見本 二郎','AT','2026-11-24 18:00','v1.50.156・11/27更新'],['見本 三郎','CPY,AT','','']]);
  const back=await p.evaluate(rows=>PC.salesViewParse(rows),rows);assert.equal(back.syncAll.rows.length,3);
  await p.evaluate(back=>{PC.db.settings.data.admin=false;PC.salesViewUse(back);PC.go('home')},back);
  const box=p.locator('#home-syncall details');assert.equal(await box.count(),1);assert.equal(await box.evaluate(d=>d.open),false,'folded');
  assert.match(await p.textContent('#home-syncall summary'),/みんなの同期の状況11\/25 11:00の時点・今日まだ 2人/);
  await p.click('#home-syncall summary');
  const t=await p.textContent('#home-syncall ul');assert.match(t,/見本 一郎（CP） 最終同期 2026-11-25 09:10\s+v1.50.161/);assert.match(t,/見本 二郎（AT） 最終同期 2026-11-24 18:00（今日まだ）/);assert.match(t,/見本 三郎（CPY・AT） 最終同期 —（今日まだ）/);
  assert.equal(await p.locator('#home-syncall li.late').count(),2);
  /* v1.50.162 言葉は「管理者が更新する」 */
  assert.match(await p.textContent('#home-syncall .note'),/管理者が最後に更新した時点の、全員の最終同期です。その後に同期した人は、次に管理者が更新するまで反映されません。/);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(ov<=0,'overflow '+ov);
  /* 社長の端末には出さない */
  await p.evaluate(()=>{PC.db.settings.data.admin=true;PC.render()});assert.equal(await p.locator('#home-syncall').count(),0);
 });
 await check('v1.50.165 月をまたいでも・遅れて入っても：今月のカードの毎日の確認に、まだ確認していない受注の日が出る。押すと前月のタブのその日に印。確定した月は出さない（400px）',async()=>{
  /* 12/2。11月は確定前（1/14確定）、9月は確定済み（11/14）。11/30の受注は12/2に遅れて入った */
  const conf=k=>{const [y,m]=k.split('-').map(Number),n=new Date(y,m,0).getDate();return [['会社','日','社長','本部長','GM']].concat(['CP','AT','CPY'].flatMap(co=>Array.from({length:n},(_,i)=>[co,i+1,false,false,false])))};
  for(const k of ['2026-09','2026-11','2026-12'])F[k+' 確認']=conf(k);
  F['2026-09 受注'].push(['CP',30,1,50000]);F['2026-11 受注'].push(['CP',29,2,30000],['CP',30,3,40000]);F['2026-12 会社']=coRows();F['2026-12 担当']=st('2026-12');F['2026-12 受注']=[['会社','日','受注件数','受注金額'],['CP',1,1,10000]];
  F['2026-11 確認'].find(r=>r[0]==='CP'&&r[1]===29)[2]=true;
  await p.clock.setFixedTime(new Date('2026-12-02T00:30:00Z'));
  await p.evaluate(async()=>{PC.db.settings.data.dchkStart='';PC.db.settings.data.admin=true;PC.G.exp=Date.now()+3600e3;await PC.salesLoad();PC.ui.salesMonth='2026-12';PC.ui.salesMonthPicked=true;PC.ui.salesCoOpen={CP:true};PC.go('stats')});
  await p.evaluate(()=>{document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true);document.querySelectorAll('details.sales-card').forEach(d=>d.open=true)});
  assert.deepEqual(await p.evaluate(()=>PC.dchkList(PC.ui.sales,'CP',null,{}).map(x=>x.date+'/'+x.k)),['2026-11-30/boss','2026-12-01/boss'],'9/30 (fixed month) and 11/29 (already checked) are not listed');
  const box=p.locator(card+' .sales-dchk');assert.match(await box.textContent(),/11\/30\s*CP\s*3件・40,000円/);assert.match(await box.textContent(),/12\/1\s*CP\s*1件・10,000円/);
  assert.equal(await p.locator(card+'>summary .sales-quick [data-act=salesdchk]').count(),2);
  await p.locator(card+' .sales-dchk [data-act=salesdchk][data-key="2026-11"][data-dday="30"]').click();await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.equal(await p.evaluate(()=>PC.ui.salesMsg&&PC.ui.salesMsg.text),'CP：11/30の受注の社長の確認を付けました');
  assert.equal(F['2026-11 確認'].find(r=>r[0]==='CP'&&r[1]===30)[2],true,'marked in the November tab');
  assert.deepEqual(await p.evaluate(()=>PC.dchkList(PC.ui.sales,'CP',null,{}).map(x=>x.date)),['2026-12-01']);
  const err=await p.evaluate(async()=>{try{await PC.salesDayChk('2026-09','CP',30,'boss');return ''}catch(e){return e.message}});assert.match(err,/9月はもう確定しているので、毎日の確認は付けられません/);
  /* 社長 12/1 6:55「まとめて確認OK」：2日分以上あると、件数と合計を確かめてまとめて付ける */
  F['2026-12 受注'].push(['CP',2,2,25000]);await p.evaluate(async()=>{await PC.salesLoad();PC.render()});await p.evaluate(()=>document.querySelectorAll('details.sales-card').forEach(d=>d.open=true));
  const all=p.locator(card+' [data-act=salesdchkall][data-k=boss]');assert.match(await all.textContent(),/表示中の2日分をまとめて確認済みにする（社長）/);
  let dlg='';p.once('dialog',d=>{dlg=d.message();d.accept()});await all.click();await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.match(dlg,/CPの社長の確認を、2日分（受注金額の合計 35,000円）まとめて付けます/);assert.equal(await p.evaluate(()=>PC.ui.salesMsg.text),'CP：2日分の社長の確認を付けました');
  assert.deepEqual([1,2].map(d=>F['2026-12 確認'].find(r=>r[0]==='CP'&&r[1]===d)[2]),[true,true]);assert.equal(await p.locator(card+' .sales-dchk-list li').count(),0);
  /* v1.50.166 社長 12/1 7:24「11/30からで」：開始日（既定 2026-11-30）より前の日は出さない・付けられない。直した日の印も外さない */
  F['2026-11 確認'].find(r=>r[0]==='CP'&&r[1]===29)[2]=false;await p.evaluate(async()=>{await PC.salesLoad()});
  assert.deepEqual(await p.evaluate(()=>PC.dchkList(PC.ui.sales,'CP',null,{}).map(x=>x.date)),[],'11/29 is before the start date');
  assert.match(await p.evaluate(async()=>{try{await PC.salesDayChk('2026-11','CP',29,'boss');return ''}catch(e){return e.message}}),/11\/29は毎日の確認の開始日（11\/30）より前なので、付けられません/);
  const ex=await p.evaluate(()=>PC.salesViewRows(PC.ui.salesRaw,'2026-12-02T00:30:00Z').find(r=>r[0]==='毎日の確認の開始日'));assert.equal(ex[1],'2026-11-30','exported for view devices');
  assert.equal(await p.evaluate(ex=>PC.salesViewParse(PC.salesViewRows(PC.ui.salesRaw,'2026-12-02T00:30:00Z')).dchkStart,ex),'2026-11-30');
  /* 開始日を前にずらすと出る（HUBの設定で変えたとき） */
  await p.evaluate(()=>{PC.db.settings.data.dchkStart='2026-11-01'});F['2026-11 確認'].find(r=>r[0]==='CP'&&r[1]===29)[2]=true;await p.evaluate(async()=>{await PC.salesLoad()});
  /* 社長 12/1 6:55「1は出す」：確認のあとで受注の数字が直ったら、その日の印を外して、理由つきでもう一度出す */
  await p.evaluate(()=>{PC.ui.salesMonth='2026-11';PC.ui.salesEdOpen=true;PC.ui.salesEd={co:'CP',kind:'day',day:'29'};PC.render()});await p.evaluate(()=>document.querySelectorAll('#stats-sales details').forEach(d=>d.open=true));
  await p.fill('#se_day_amt','33,000');await p.click('[data-act=salessave]');await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.equal(await p.evaluate(()=>PC.ui.salesMsg&&PC.ui.salesMsg.ok),true,await p.evaluate(()=>JSON.stringify(PC.ui.salesMsg)));
  const r29=F['2026-11 確認'].find(r=>r[0]==='CP'&&r[1]===29);assert.deepEqual(r29.slice(2,5),[false,false,false]);assert.match(String(r29[5]),/^数字が直ったので再確認（12\/2）$/);
  assert.equal(F['2026-11 確認'][0][5],'再確認','header for the new column');
  await p.evaluate(()=>{PC.ui.salesMonth='2026-12';PC.render()});await p.evaluate(()=>document.querySelectorAll('details.sales-card').forEach(d=>d.open=true));
  assert.match(await p.textContent(card+' .sales-dchk-list'),/11\/29\s*CP\s*2件・33,000円数字が直ったので再確認（12\/2）/);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(ov<=0,'overflow '+ov);
  await p.locator(card).screenshot({path:path.join(require('node:os').tmpdir(),'sales-dchk-400.png')});
 });
 assert.deepEqual(errors,[]);await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
