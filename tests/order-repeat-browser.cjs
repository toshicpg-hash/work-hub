/* v1.50.222 毎月くり返すタスクリクエスト。Synthetic fixtures only（架空の名前・番号）。Googleには問い合わせない（まねの表計算） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.OR={get db(){return DB},get ui(){return ui},render,save,go,adminOrderAdd,adminOrderRepeatRun,adminOrderRepeatStop,orepParse,ordersSync,setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize()}};';
const SHEET='synthetic-order-repeat-staff-01';
const store={[SHEET]:{'指示':[['指示ID','内容','期限','指示日','状態','完了日','完了メモ'],['I-20261201-aaaaaa','見本の前からある依頼（架空）','2026-12-05','2026-12-01','未完了']]}};
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 const J=(r,o,st=200)=>r.fulfill({status:st,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
 const tabOf=x=>{let t=decodeURIComponent(x).replace(/!.*$/,'');if(t.startsWith("'"))t=t.slice(1,-1).replace(/''/g,"'");return t};
 const writes=[];
 await c.route('**/*',async r=>{const u=new URL(r.request().url()),method=r.request().method();
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname!=='sheets.googleapis.com')return J(r,{});
  const m=decodeURIComponent(u.pathname).match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/),id=m[1],rest=m[2],sh=store[id];if(!sh)return J(r,{error:{code:404}},404);
  if(method!=='GET')writes.push(rest);
  if(rest===''&&method==='GET')return J(r,{sheets:Object.keys(sh).map((title,i)=>({properties:{title,sheetId:i+1}}))});
  if(rest==='/values:batchGet'){const rs=u.searchParams.getAll('ranges').map(tabOf);return J(r,{valueRanges:rs.map(t=>({values:sh[t]||[]}))})}
  const v=rest.match(/^\/values\/([^:]+)(:append)?$/);if(v){const raw=decodeURIComponent(v[1]),t=tabOf(raw),vals=r.request().postDataJSON().values.map(x=>x.map(y=>y==null?'':String(y)));
   if(v[2])sh[t].push(vals[0]);else{const cell=raw.split('!')[1],col=cell.charCodeAt(0)-65,row=Number(cell.slice(1))-1;while(sh[t].length<=row)sh[t].push([]);sh[t][row][col]=vals[0][0]}return J(r,{})}
  return J(r,{});
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.OR);
 await p.evaluate(()=>{OR.setup();OR.db.settings.data.admin=true});
 const x=()=>p.evaluate(SHEET=>window.__x||(window.__x={s:{sheetId:SHEET,name:'見本 次郎'},ok:true,orders:[{'指示ID':'I-20261201-aaaaaa','内容':'見本の前からある依頼（架空）','期限':'2026-12-05','指示日':'2026-12-01','状態':'未完了'}]}),SHEET);
 const run=day=>p.evaluate(day=>OR.adminOrderRepeatRun([window.__x],day),day);
 const rows=()=>store[SHEET]['指示'];
 await check('社長の端末で「毎月くり返す」を付けて出すと、8列目「くり返し」に「毎月25日|R-…」が入る（見出しも足す）',async()=>{
  await x();await p.evaluate(()=>OR.adminOrderAdd(window.__x,'見本カードの確定額の明細を送る（架空）','2026-12-25',true));
  assert.equal(rows()[0][7],'くり返し');const last=rows()[rows().length-1];assert.equal(last[2],'2026-12-25');assert.match(last[7],/^毎月25日\|R-[0-9a-z]+$/);
  assert.equal(rows()[1].length,5,'old rows untouched');
 });
 await check('次の月の分は、期限の3日前（1/22）から1行だけ足す。前の日は足さない。同じ日にもう一度同期しても二重にしない',async()=>{
  const n0=rows().length;assert.deepEqual(await run('2027-01-21'),[]);assert.equal(rows().length,n0);
  const r=await run('2027-01-22');assert.equal(r.length,1);assert.ok(r[0].ok,JSON.stringify(r));assert.match(r[0].text,/見本 次郎さん：毎月のリクエスト（1\/25まで）を出しました/);
  const last=rows()[rows().length-1];assert.equal(last[1],'見本カードの確定額の明細を送る（架空）');assert.equal(last[2],'2027-01-25');assert.match(last[3],/^\d{4}-\d{2}-\d{2}$/);assert.equal(last[4],'未完了');assert.equal(last[7],rows()[n0-1][7],'same series');
  assert.deepEqual(await run('2027-01-23'),[]);assert.equal(rows().length,n0+1,'no duplicate');
 });
 await check('社長の端末がもう1台あっても（読み込み直した一覧で）同じ月は足さない',async()=>{
  const n0=rows().length;const fresh=await p.evaluate(rows=>{const [h,...rs]=rows;return rs.map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]??''])))},rows());
  const r=await p.evaluate(([fresh,SHEET])=>OR.adminOrderRepeatRun([{s:{sheetId:SHEET,name:'見本 次郎'},ok:true,orders:fresh}],'2027-01-24'),[fresh,SHEET]);assert.deepEqual(r,[]);assert.equal(rows().length,n0);
 });
 await check('月末より大きい日（31日）は、その月の最後の日にする',async()=>{
  assert.equal(await p.evaluate(()=>{const o=[{'指示ID':'I-1','内容':'見本','期限':'2027-01-31','状態':'未完了','くり返し':'毎月31日|R-test01'}];window.__y={s:{sheetId:'synthetic-order-repeat-staff-01',name:'見本'},ok:true,orders:o};return 1}),1);
  const n0=rows().length;const r=await p.evaluate(()=>OR.adminOrderRepeatRun([window.__y],'2027-02-25'));assert.equal(r.length,1);assert.equal(rows()[rows().length-1][2],'2027-02-28');
  store[SHEET]['指示']=rows().slice(0,n0);
 });
 await check('「くり返しをやめる」で、いちばん新しい行を「停止|R-…」にし、次の月からは出さない',async()=>{
  const last=rows()[rows().length-1];await p.evaluate(()=>{window.__x.orders=window.__x.orders})
  await p.evaluate(oid=>OR.adminOrderRepeatStop(window.__x,oid),last[0]);assert.match(rows()[rows().length-1][7],/^停止\|R-/);
  const n0=rows().length;assert.deepEqual(await run('2027-02-22'),[]);assert.equal(rows().length,n0);
 });
 await check('社長の端末でないときは動かない（書かない）',async()=>{
  const w=writes.length;const r=await p.evaluate(SHEET=>{OR.db.settings.data.admin=false;return OR.adminOrderRepeatRun([{s:{sheetId:SHEET,name:'見本'},ok:true,orders:[{'指示ID':'I-2','内容':'見本','期限':'2027-03-25','状態':'未完了','くり返し':'毎月25日|R-test02'}]}],'2027-04-25')},SHEET);
  assert.deepEqual(r,[]);assert.equal(writes.length,w);await p.evaluate(()=>{OR.db.settings.data.admin=true});
 });
 await check('社員の端末：8列目があっても、今までどおりToDoに出る（くり返しの列は使わない）',async()=>{
  const n=await p.evaluate(async SHEET=>{OR.db.settings.data.admin=false;OR.db.todos=[];await OR.ordersSync(SHEET);return OR.db.todos.filter(t=>t.order).map(t=>t.title+'|'+t.due)},SHEET);
  assert.ok(n.includes('見本カードの確定額の明細を送る（架空）|2027-01-25'),JSON.stringify(n));
  await p.evaluate(()=>{OR.db.settings.data.admin=true});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);assert.deepEqual(errors,[]);
 });
 await c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
