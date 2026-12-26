/* v1.50.227 元帳に合わせて進める。Synthetic fixtures only（架空の物件・番号・金額）。Googleには問い合わせない（まねの表計算） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.LF={get db(){return DB},get ui(){return ui},render,save,go,lfPanel,lfCheck,lfSend,ledgerFixSync,lfNotice,remainOf,paidSum,setSrc(cs){scopeSourceCases=()=>cs.slice()},setup(){gAuthorize=async()=>{G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000};gAuthorize()}};';
const SHEET='synthetic-ledger-fix-staff-01';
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
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.LF);
 await p.evaluate(()=>LF.setup());
 /* 社員の端末の案件（架空） */
 const mk=(id,stage,extra)=>Object.assign({id,type:'reform',stage,property:'見本ハイツ',room:id.slice(-3),client:'見本 管理',tantou:'見本 次郎',jobNo:'J'+id.slice(-3),payments:[],caseFix:[]},extra||{});
 const roOf=(cs,id,extra)=>Object.assign({},cs,{ro:true,id:cs.id+'・'+SHEET,srcId:cs.id,_ownerSheet:SHEET,owner:'見本 次郎'},extra||{});
 const A=mk('T-901','built'),B=mk('T-902','built',{billAmount:100000}),Cc=mk('T-903','billed',{billDate:'2026-12-01',billAmount:50000,payDue:'2026-12-31'}),Dd=mk('T-904','paid',{billDate:'2026-11-01',billAmount:30000,paidDate:'2026-11-30',payments:[{date:'2026-11-30',amount:30000}]});
 const rows=()=>store[SHEET]['段階の直し'];
 await check('社長の端末：確認の画面に「今のHUB」と「元帳（送る値）」の請求額を並べ、違うときは赤で知らせる',async()=>{
  const html=await p.evaluate(c=>{LF.db.settings.data.admin=true;LF.ui.lfOpen=c.id;LF.ui.lfForm={to:'billed',bill:'2026-12-10',bamt:'110,000'};LF.ui.lfConfirm=c.id;return LF.lfPanel(c)},roOf(B));
  assert.match(html,/今のHUB/);assert.match(html,/元帳（送る値）/);assert.match(html,/100,000円/);assert.match(html,/110,000円/);assert.match(html,/請求額がHUBと元帳で違います/);
  await p.evaluate(h=>{const d=document.createElement('div');d.id='lfx';d.innerHTML=h;document.querySelector('main,body').prepend(d)},html);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,'no horizontal overflow at 400px');
  await p.evaluate(()=>document.getElementById('lfx').remove());
 });
 await check('社長の端末：入れ忘れ・HUBがもう同じか先の段階のときは送らない',async()=>{
  assert.match(await p.evaluate(c=>LF.lfCheck(c,{to:'billed',bill:'',bamt:'1'}),roOf(A)),/請求日/);
  assert.match(await p.evaluate(c=>LF.lfCheck(c,{to:'billed',bill:'2026-12-10',bamt:'abc'}),roOf(A)),/請求額/);
  assert.match(await p.evaluate(c=>LF.lfCheck(c,{to:'paid',bill:'2026-12-10',bamt:'1000'}),roOf(A)),/入金日/);
  assert.match(await p.evaluate(c=>LF.lfCheck(c,{to:'billed',bill:'2026-12-10',bamt:'1000'}),roOf(Cc)),/もう「/);
  assert.equal(await p.evaluate(c=>LF.lfCheck(c,{to:'paid',bill:'2026-12-01',bamt:'50000',paid:'2026-12-20',pamt:'50000'}),roOf(Cc)),'');
 });
 await check('社長の端末：送ると本人の記録シートに「段階の直し」タブができ、未反映の行が入る（送ったときのHUBの金額も残す）',async()=>{
  await p.evaluate(async([a,b,cc,d])=>{await LF.lfSend(a,{to:'billed',bill:'2026-12-10',bamt:'220000'});await LF.lfSend(b,{to:'paid',bill:'2026-12-10',bamt:'110000',paid:'2026-12-25',pamt:'110000'});await LF.lfSend(cc,{to:'paid',bill:'2026-12-01',bamt:'50000',paid:'2026-12-20',pamt:'50000'});await LF.lfSend(d,{to:'billed',bill:'2026-11-01',bamt:'30000'})},[roOf(A),roOf(B),roOf(Cc),roOf(Dd)]);
  assert.equal(rows()[0][0],'直しID');assert.equal(rows()[0][11],'状態');assert.equal(rows().length,5);
  assert.deepEqual(rows()[2].slice(1,12),['T-902','J902','paid','2026-12-10','110000','2026-12-25','110000','100000','',rows()[2][10],'未反映']);
 });
 await check('社員の端末：同期で手前の段階だけ進め、請求額は元帳の値にして前の値は履歴に残す。先に進んでいる案件は戻さない',async()=>{
  const r=await p.evaluate(async([a,b,cc,d,SHEET])=>{const D=LF.db;D.settings.data.admin=false;D.cases=[a,b,cc,d];const r=await LF.ledgerFixSync(SHEET);return {r,cs:D.cases,news:D.settings.data.ledgerFixNews}},[A,B,Cc,Dd,SHEET]);
  assert.deepEqual(r.r,{applied:3,skipped:1});
  const [a,b,cc,d]=r.cs;
  assert.equal(a.stage,'billed');assert.equal(a.billDate,'2026-12-10');assert.equal(a.billAmount,220000);assert.equal(a.billTo,'見本 管理');
  assert.equal(b.stage,'paid');assert.equal(b.billAmount,110000);assert.equal(b.paidDate,'2026-12-25');assert.equal(b.payments[0].amount,110000);assert.match(b.caseFix[0].text,/請求額 100,000円→110,000円/);assert.equal(b.caseFix[0].kind,'ledger');
  assert.equal(cc.stage,'paid');assert.equal(cc.payments.length,1);
  assert.equal(d.stage,'paid');assert.equal(d.caseFix.length,0,'already ahead: untouched');
  assert.deepEqual(rows().slice(1).map(x=>x[11]),['反映済','反映済','反映済','反映済']);assert.match(rows()[4][13],/もう「入金済/);
  assert.equal(r.news.length,3);
 });
 await check('もう一度同期しても二重に入れない（反映済の行は読まない）',async()=>{
  const r=await p.evaluate(async SHEET=>{const r=await LF.ledgerFixSync(SHEET);return {r,pays:LF.db.cases[1].payments.length,fix:LF.db.cases[1].caseFix.length}},SHEET);
  assert.deepEqual(r.r,{applied:0,skipped:0});assert.equal(r.pays,1);assert.equal(r.fix,1);
 });
 await check('仕事番号が違う・案件がない行は「反映できず」と理由を返す',async()=>{
  rows().push(['L-x1','T-901','J999','paid','2026-12-10','1','2026-12-11','1','','','2026-12-26','未反映','','']);
  rows().push(['L-x2','T-999','','billed','2026-12-10','1','','','','','2026-12-26','未反映','','']);
  await p.evaluate(SHEET=>LF.ledgerFixSync(SHEET),SHEET);
  assert.equal(rows()[5][11],'反映できず');assert.match(rows()[5][13],/仕事番号が違います/);assert.equal(rows()[6][11],'反映できず');assert.match(rows()[6][13],/見つかりません/);
  assert.equal(await p.evaluate(()=>LF.db.cases[0].stage),'billed');
 });
 await check('社員のホームにお知らせが出て、「確認しました」で消える。400pxではみ出さず、エラーもない',async()=>{
  await p.evaluate(()=>{LF.go('home');LF.render()});
  await p.waitForSelector('.lfnews');assert.match(await p.textContent('.lfnews'),/元帳に合わせて案件を直しました（3件）/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  await p.click('.lfnews [data-act="lfseen"]');assert.equal(await p.$('.lfnews'),null);
  assert.deepEqual(errors,[]);
 });
 await check('社長の端末の案件画面で：開く→入れる→確認する→送る、の順に押せる（送るまでは書かない）',async()=>{
  const ro=roOf(mk('T-905','built',{billAmount:80000}));const n0=rows().length;
  await p.evaluate(ro=>{LF.db.settings.data.admin=true;LF.setSrc([ro]);LF.ui.lfOpen=null;LF.ui.lfForm=null;LF.ui.lfConfirm=null;LF.ui.lfMsg=null;LF.go('detail',{caseId:ro.id});LF.ui.caseId=ro.id;LF.render()},ro);
  await p.click('[data-act="lfopen"]');await p.fill('#lf_bill','2026-12-15');await p.fill('#lf_bamt','88000');await p.click('[data-act="lfcheck"]');
  await p.waitForSelector('.lf-cmp');assert.equal(rows().length,n0,'not written before 送る');
  if(process.env.LF_SHOT)await p.locator('.panel.lf').screenshot({path:process.env.LF_SHOT});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
  await p.click('[data-act="lfsend"]');await p.waitForFunction(()=>/送りました/.test(document.querySelector('.panel.lf')?.textContent||''));
  assert.equal(rows().length,n0+1);assert.deepEqual(rows()[n0].slice(1,9),['T-905','J905','billed','2026-12-15','88000','','','80000']);
  assert.deepEqual(errors,[]);
 });
 await c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
