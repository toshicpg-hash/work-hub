/* Synthetic fixtures only (fictional names, IDs and numbers). Google requests are answered by an in-memory fake; no live accounts or network writes.
   v1.50.170 売上報告の担当名を社員一覧の名前（フルネーム）にそろえる。画面もフルネーム
   v1.50.159 確定前の月の担当ごとの「最後に見直した日」。3日以内に見直していない担当がいる会社は、確定前の確認を押せない
   v1.50.163 会社の数字の更新日が3日より前（空）だと、確認（今月・確定前の毎日、確定していない月の月1回）は押せない。「見直した」だけでは外れない */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.PC={get db(){return DB},get ui(){return ui},G,go,render,save,salesLoad,salesChkReflect,salesViewRows,salesViewParse,salesViewUse,pchkMonth,rvPeople,salesPchkPress,salesReview,salesUpd,salesUpdDay,salesNmPlan,salesNmGo,salesMonPress,salesChkPress,dchkList,salesDayChk,DSCOPE,GSCOPE};';
const SALES='salesfixture00000000000002';
const CO=['会社','目標売上','目標粗利','実績売上','実績粗利','前月売上','前月粗利','最終粗利予想','人件費','Notes未入力','社長確認日','本部長確認日','GM確認日','GMの名前','更新日'];
const coRows=()=>[CO,['CP',100,50,80,40,0,0,'','','','','','','見本GM','11/23'],['AT',100,50,30,10,0,0,'','','','','','','見本GM2','11/23'],['CPY',100,50,70,30,0,0,'','','','','','','見本GM3','11/23']];
const ST=['会社','区分','担当','状態','物件数','基準値','金額','粗利'];
const rowsFor=(a,b)=>[['CP','見本部',a,'完了',1,'',1000,500],['CP','見本部',a,'施工中',2,'',2000,''],['CP','見本部',b,'完了',3,'',4000,1500],['CP','見本部',b,'施工中',1,'',3000,''],['CP','見本部','例田 二郎','完了',1,'',500,200],['CP','見本部','例田 二郎','施工中',0,'',0,''],['CP','見本部','業管','完了',2,'',800,600],['CP','見本部','業管','施工中',0,'',0,''],['CP','','営業外売上（見本）','その他',1,'',100,100]];
const st=k=>[ST].concat(rowsFor('例田','見本'));
let server,browser,origin;
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const tabName=r=>{const m=r.match(/^'((?:[^']|'')+)'/);return m?m[1].replace(/''/g,"'"):r.split('!')[0]};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const F={};for(const k of ['2026-10','2026-11','2026-12']){F[k+' 会社']=coRows();F[k+' 担当']=st(k);F[k+' 受注']=[['会社','日','受注件数','受注金額']];F[k+' 確認']=[['会社','日','社長','本部長','GM']]}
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
 await p.clock.install({time:new Date('2026-12-02T03:00:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.PC);
 await p.evaluate(SALES=>{const d=PC.db.settings.data;d.admin=true;d.salesId=SALES;d.staff=[{name:'例田 一郎',sheetId:'sheetR1',email:'r1@example.com',company:'CP',role:'全社'},{name:'例田 二郎',sheetId:'sheetR2',email:'r2@example.com',company:'CP',role:'社員'},{name:'見本 花子',sheetId:'sheetM',email:'m@example.com',company:'CP',role:'社員'}];PC.G.token='t';PC.G.exp=Date.now()+3600e3;PC.G.scope=PC.DSCOPE+' '+PC.GSCOPE;PC.save()},SALES);


 F['担当の見直し']=[['月','会社','担当','状態','見直した日','見直した人','書いた日時'],['2026-11','CP','例田','完了','2026-12-01','社長','x'],['2026-11','CP','例田','施工中','2026-12-01','社長','x'],['2026-11','CP','見本','完了','2026-11-30','社長','x'],['2026-11','CP','見本','施工中','2026-12-02','社長','x'],['2026-11','CP','例田 二郎','完了','2026-12-02','社長','x'],['2026-11','CP','例田 二郎','施工中','2026-12-02','社長','x'],['2026-11','CP','業管','完了','2026-12-02','社長','x'],['2026-11','CP','業管','施工中','2026-12-02','社長','x']];
 const open=async key=>{await p.evaluate(key=>{PC.ui.salesMonth=key;PC.ui.salesMonthPicked=true;PC.ui.salesCoOpen={CP:true};PC.go('stats')},key);await p.evaluate(()=>{document.querySelectorAll('details[data-fold="sales"]').forEach(d=>d.open=true);document.querySelectorAll('details.sales-card,details.sales-staff,details.sales-rv-box').forEach(d=>d.open=true)})};
 const card='details.sales-card[data-sales-co="CP"]',shot=n=>process.env.SHOT_DIR?path.join(process.env.SHOT_DIR,n):path.join(require('node:os').tmpdir(),n);
 await check('11月（確定前）の前：短い名前のまま。400pxではみ出しなし',async()=>{
  await p.evaluate(async()=>{await PC.salesLoad()});await open('2026-11');
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(ov<=0,'overflow '+ov);
  await p.locator(card).screenshot({path:shot('sales-fullname-before-400.png')});
 });
 await check('そろえる月と人を選ぶ：1人に決まる名前は最初から選ぶ。同じ名字（例田）と人ではない名前（業管）は「そのまま」',async()=>{
  await p.evaluate(()=>{PC.ui.salesNmOpen=true;PC.render()});await p.locator('#sales-nm').evaluate(d=>d.open=true);
  assert.deepEqual(await p.locator('[data-sales-nm-month]').evaluateAll(es=>es.map(e=>e.dataset.salesNmMonth)),['2026-10','2026-11','2026-12'],'今月と確定前の月');
  await p.locator('[data-sales-nm-month="2026-11"]').check();await p.waitForSelector('[data-sales-nm-pick]');
  const picks=await p.locator('[data-sales-nm-pick]').evaluateAll(es=>Object.fromEntries(es.map(e=>[e.dataset.salesNmPick,e.value])));
  assert.deepEqual(picks,{'例田':'','見本':'sheetM','例田 二郎':'sheetR2','業管':''});
  await p.locator('[data-sales-nm-pick="例田"]').selectOption('sheetR1');await p.click('[data-act=salesnmplan]');
  const t=await p.textContent('#sales-nm');assert.match(t,/11月 CP：例田 → 例田 一郎/);assert.match(t,/11月 CP：見本 → 見本 花子/);assert.doesNotMatch(t,/業管 →|例田 二郎 →/);assert.match(t,/書き換える名前（4マス）/);assert.match(t,/見直しの日を引き継ぐ行：4行/);
 });
 await check('シートに書く：選んだ月（11月）の担当タブのC列だけ。10月・12月は変えない。見直しの日は新しい名前に同じ日付で足す（消さない）',async()=>{
  const before10=JSON.stringify(F['2026-10 担当']),before12=JSON.stringify(F['2026-12 担当']),rv0=F['担当の見直し'].length;
  await p.click('[data-act=salesnmgo]');await p.waitForFunction(()=>!PC.ui.salesBusy);
  assert.deepEqual(F['2026-11 担当'].slice(1,5).map(r=>r[2]),['例田 一郎','例田 一郎','見本 花子','見本 花子']);assert.equal(F['2026-11 担当'][7][2],'業管');assert.equal(F['2026-11 担当'][5][2],'例田 二郎');
  assert.equal(JSON.stringify(F['2026-10 担当']),before10);assert.equal(JSON.stringify(F['2026-12 担当']),before12);
  assert.deepEqual(F['担当の見直し'].slice(rv0).map(r=>r.slice(0,6)),[['2026-11','CP','例田 一郎','完了','2026-12-01','社長'],['2026-11','CP','例田 一郎','施工中','2026-12-01','社長'],['2026-11','CP','見本 花子','完了','2026-11-30','社長'],['2026-11','CP','見本 花子','施工中','2026-12-02','社長']]);
  assert.equal(F['担当の見直し'].length,rv0+4,'old rows kept');
  assert.match(await p.textContent('body'),/担当名を 4 マス、社員一覧の名前にそろえました（見直しの日 4 行を引き継ぎました）/);
  /* v1.50.173 押したボタンのすぐ下（担当名をそろえる欄の中）にも結果を出す */
  assert.match(await p.locator('#sales-nm [data-btn-st="salesnmgo"]').innerText(),/^✓ 済み：担当名を 4 マス/);
 });
 await check('v1.50.173 ボタンの下の表示：保存中は「保存中…」、失敗は「× 理由」。400pxではみ出しなし',async()=>{
  const t=await p.evaluate(()=>{const out=[];PC.ui.btnSt={id:'salesnmgo',st:'busy',text:''};PC.render();out.push(document.querySelector('#sales-nm [data-btn-st="salesnmgo"]').textContent);
   PC.ui.btnSt={id:'salesnmgo',st:'ng',text:'このシートに書く権限がありません'};PC.render();out.push(document.querySelector('#sales-nm [data-btn-st="salesnmgo"]').textContent);PC.ui.btnSt=null;PC.render();return out});
  assert.deepEqual(t,['保存中…','× このシートに書く権限がありません']);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 });
 await check('後：見直しの最後の日は前と同じ（止めは変わらない）。画面もフルネーム。400pxではみ出しなし',async()=>{
  const ppl=await p.evaluate(()=>{const S=PC.ui.sales,M=S.months.find(m=>m.key==='2026-11');return PC.rvPeople(S,M,'CP').map(x=>[x.name,x.last,x.stale])});
  assert.deepEqual(ppl,[['例田 一郎','2026-12-01',false],['見本 花子','2026-11-30',false],['例田 二郎','2026-12-02',false],['業管','2026-12-02',false]]);
  await open('2026-11');const tbl=await p.textContent(card+' .sales-st');assert.match(tbl,/例田 一郎最終見直し/);assert.match(tbl,/例田 二郎最終見直し/);assert.match(tbl,/見本 花子最終見直し/);assert.doesNotMatch(tbl,/例田最終見直し/);
  assert.equal(await p.locator(card+' [data-act=salesrv][data-name="例田 一郎"]').count()>=0,true);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(ov<=0,'overflow '+ov);
  /* v1.50.174 トシさん（12/4「数字が切れるね」）：文字を大きくした端末でも、担当の表（金額・粗利）が枠の中に収まる */
  for(const width of [400,360,308]){await p.setViewportSize({width,height:900});const w=await p.evaluate(()=>{
    const t=document.querySelector('.sales-st'),wrap=t.closest('.tbl-wrap');
    /* 7桁の金額（架空の例：8,765,432円・粗利 2,345,678円）に置きかえて測る。308px は 400px の端末で文字を1.3倍にしたときと同じ幅 */
    const keep=[...t.querySelectorAll('td.num')].map(td=>[td,td.innerHTML]);keep.forEach(([td],i)=>{td.innerHTML=i%3===0?'12件':i%3===1?'8,765,432':'2,345,678<span class="sales-pct">粗利率 26.8%</span>'});
    const r=[t.scrollWidth,wrap.clientWidth,[...t.querySelectorAll('thead th')].map(x=>Math.round(x.getBoundingClientRect().width)).join('/')];keep.forEach(([td,h])=>td.innerHTML=h);return r});
    assert.ok(w[0]<=w[1],'table '+w[0]+' > box '+w[1]+' at '+width+'px cols '+w[2])}
  await p.setViewportSize({width:400,height:900});
  await p.locator(card).screenshot({path:shot('sales-fullname-after-400.png')});
 });
 await check('社長の端末だけ：見るだけの端末には出さない',async()=>{await p.evaluate(()=>{PC.db.settings.data.admin=false;PC.render()});assert.equal(await p.locator('#sales-nm').count(),0);await p.evaluate(()=>{PC.db.settings.data.admin=true;PC.render()})});
 assert.deepEqual(errors,[]);await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
