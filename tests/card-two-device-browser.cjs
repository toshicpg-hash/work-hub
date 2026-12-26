/* v1.50.228 法人カードを2台でそろえる（記録シートの「法人カード」・立替の「カード」列・記録を戻すとき・同じカードをまとめる）。
   Synthetic fixtures only (fictional names, example data). In-memory Sheets; no live accounts or network writes. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),KEY='workhub_proto_v1',OWN='synthetic-own-record-sheet-0001';
const hook='window.ED={get db(){return DB},get ui(){return ui},authorize(){G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000;},dataSync,dataConnect,dataRows,go,render,save,CASE_DEFAULTS,RECEIPT_DEFAULTS,cardPeriods};';
const DATA_TABS=['案件','入金','立替','ToDo'];
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const sheets={};let calls=[],fault=null;
const blankSheet=()=>({'案件':[],'入金':[],'立替':[],'情報':[]});
async function device(width=400){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html'){const s=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();');return r.fulfill({contentType:'text/html',body:s})}return r.continue()}
  if(u.hostname!=='sheets.googleapis.com')return r.fulfill({status:200,body:''});
  const m=u.pathname.match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/),id=m&&m[1],tail=decodeURIComponent(m&&m[2]||''),method=r.request().method(),S=sheets[id];
  const json=b=>r.fulfill({contentType:'application/json',body:JSON.stringify(b)});
  if(!S)return r.fulfill({status:404,body:'{}'});
  const body=method==='GET'?null:r.request().postDataJSON();calls.push({method,tail,body});
  if(fault&&fault({method,tail,body}))return r.fulfill({status:503,body:'{}'});
  if(method==='GET'&&!tail)return json({properties:{title:'CPG HUB_見本 一郎'},sheets:Object.keys(S).map((title,sheetId)=>({properties:{title,sheetId,gridProperties:{rowCount:1000,columnCount:40}}}))});
  if(method==='GET'&&tail==='/values:batchGet'){const ts=u.searchParams.getAll('ranges').map(t=>t.replace(/^'|'$/g,''));if(ts.some(t=>!S[t]))return r.fulfill({status:400,body:'{}'});return json({valueRanges:ts.map(t=>({values:structuredClone(S[t])}))})}
  if(method==='POST'&&tail===':batchUpdate'){for(const q of body.requests){if(q.addSheet)S[q.addSheet.properties.title]=[];else if(q.updateCells)S['案件']=q.updateCells.rows.map(x=>x.values.map(v=>Object.values(v.userEnteredValue||{})[0]??''))}return json({})}
  const v=tail.match(/^\/values\/'([^']+)'(?:!A1)?(:clear)?$/);
  if(v&&S[v[1]]){if(method==='POST'&&v[2]){S[v[1]]=[];return json({})}if(method==='PUT'){S[v[1]]=structuredClone(body.values);return json({})}}
  throw Error('unexpected Sheets call '+method+' '+tail);
 });
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date('2026-11-03T01:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.ED);await p.evaluate(()=>ED.authorize());
 return {c,p,errors};
}
const OWNC='synthetic-card-sheet-01';
const syncRows=async p=>p.evaluate(async()=>{const rows=[];await ED.dataSync((name,ok,msg)=>rows.push({name,ok,msg}));return rows});
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row,.ro')].map(x=>x.scrollWidth-x.clientWidth))});
const fill=own=>{const D=ED.db,R=o=>Object.assign(ED.RECEIPT_DEFAULTS(),o);D.settings.rcpt.name='見本 一郎';D.settings.data.sheetId=own;D.settings.rcpt.useCard=true;
 D.settings.rcpt.cards=[{id:'Ka1',company:'CP',name:'見本カード',closeDay:0},{id:'Ka2',company:'CPY',name:'試験カード',closeDay:15}];
 D.cases=[Object.assign(ED.CASE_DEFAULTS(),{id:'U-0041',company:'CP',type:'reno',stage:'new',client:'見本管理',clientKind:'管理会社',property:'見本荘',room:'1',tantou:'見本',receivedAt:'2026-10-01T01:00:00.000Z'})];D.seq=41;
 D.receipts=[R({id:'R-0051',date:'2026-10-11',payee:'見本商店',item:'見本の材料',amount:1200,company:'CP',method:'法人カード',cardId:'Ka1',cat:'材料費',createdAt:'2026-10-11T01:00:00.000Z'}),
  R({id:'R-0052',date:'2026-10-12',payee:'試験ストア',item:'試験の消耗品',amount:800,company:'CPY',method:'法人カード',cardId:'Ka2',cat:'消耗品費',closeNo:'CPY-C20261015-Ka2',createdAt:'2026-10-12T01:00:00.000Z'}),
  R({id:'R-0053',date:'2026-10-13',payee:'見本商店',item:'見本の立替',amount:500,company:'CP',method:'立替',cat:'材料費',status:'未提出',createdAt:'2026-10-13T01:00:00.000Z'})];D.rseq=53;D.todos=[];ED.save()};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 sheets[OWNC]=blankSheet();
 const A=await device();
 await check('同期で記録シートに「法人カード」タブ（名前・会社・締め日、カード番号なし）ができ、立替の行の最後に「カード」が入る',async()=>{
  await A.p.evaluate(fill,OWNC);const rows=await syncRows(A.p);assert.ok(rows.every(x=>x.ok),JSON.stringify(rows));
  assert.deepEqual(sheets[OWNC]['法人カード'],[['カードID','会社','カード名','締め日'],['Ka1','CP','見本カード','末日'],['Ka2','CPY','試験カード','毎月15日']]);
  const rc=sheets[OWNC]['立替'],ci=rc[0].indexOf('カード');assert.equal(ci,rc[0].length-1);
  const by=Object.fromEntries(rc.slice(1).map(r=>[r[0],r[ci]]));assert.deepEqual(by,{'R-0051':'見本カード','R-0052':'試験カード','R-0053':''});
 });
 const B=await device();
 await check('記録のない端末で「共有の記録から取り込む」と、カードも戻り、締めの一覧も同じに出る（締め済みも）',async()=>{
  await B.p.evaluate(own=>{ED.db.settings.data.sheetId=own;ED.db.settings.rcpt.name='見本 一郎';ED.save()},OWNC);await syncRows(B.p);
  await B.p.evaluate(()=>ED.go('home'));await B.p.click('[data-act=sgrestore]');await B.p.waitForFunction(()=>!ED.ui.sgBusy);
  const st=await B.p.evaluate(()=>({cards:ED.db.settings.rcpt.cards,use:ED.db.settings.rcpt.useCard,rc:ED.db.receipts.map(r=>[r.id,r.cardId]).sort(),per:ED.db.settings.rcpt.cards.map(k=>ED.cardPeriods(k).map(p=>[p.close,p.list.length,p.closed]))}));
  assert.deepEqual(st.cards.map(k=>[k.id,k.company,k.name,k.closeDay]),[['Ka1','CP','見本カード',0],['Ka2','CPY','試験カード',15]]);assert.equal(st.use,true);
  assert.deepEqual(st.rc,[['R-0051','Ka1'],['R-0052','Ka2'],['R-0053','']]);
  assert.deepEqual(st.per,[[['2026-10-31',1,false]],[['2026-10-15',1,true]]]);
 });
 await check('同じカードが2つ（2台で別々に登録）：お知らせが出て、勝手にはまとめない。本人が「まとめる」で選ぶと領収書（締め済みも）が移る',async()=>{
  await A.p.evaluate(()=>{const D=ED.db,R=o=>Object.assign(ED.RECEIPT_DEFAULTS(),o);D.settings.rcpt.cards.push({id:'Kb1',company:'CP',name:'見本 カード',closeDay:0});
   D.receipts.push(R({id:'R-0054',date:'2026-10-20',payee:'見本商店',item:'見本の材料2',amount:300,company:'CP',method:'法人カード',cardId:'Kb1',cat:'材料費',closeNo:'CP-C20261031-Kb1',createdAt:'2026-10-20T01:00:00.000Z'}));ED.save();ED.go('rcpt',{rTab:'settings'});ED.ui.rTab='settings';ED.render()});
  const tabBtn=A.p.locator('[data-rtab]').filter({hasText:'設定'});if(await tabBtn.count())await tabBtn.first().click();
  await A.p.waitForSelector('[data-cardmerge]');
  assert.match(await A.p.textContent('main'),/同じ名前のカードが2つ以上あります：見本カード（CP・2つ）/);
  assert.equal(await A.p.evaluate(()=>ED.db.settings.rcpt.cards.length),3,'not merged automatically');
  await A.p.click('[data-cardmerge="Kb1"]');await A.p.waitForSelector('#cm_to');
  assert.equal(await A.p.inputValue('#cm_to'),'Ka1');assert.match(await A.p.textContent('main'),/このカードの領収書 1件（うち締め済み 1件）を「見本カード」に移し/);
  if(process.env.CARD_SHOT)await A.p.screenshot({path:process.env.CARD_SHOT,fullPage:false});
  assert.ok(await overflow(A.p)<=0,'no overflow at 400px');
  await A.p.click('[data-act=cardmergego]');
  const st=await A.p.evaluate(()=>({ids:ED.db.settings.rcpt.cards.map(k=>k.id),r:ED.db.receipts.find(r=>r.id==='R-0054').cardId,p:ED.cardPeriods(ED.db.settings.rcpt.cards[0]).map(p=>[p.close,p.list.length,p.closed])}));
  assert.deepEqual(st.ids,['Ka1','Ka2']);assert.equal(st.r,'Ka1');assert.deepEqual(st.p,[['2026-10-31',2,false]]);
  assert.doesNotMatch(await A.p.textContent('main'),/同じ名前のカードが2つ以上あります/);
 });
 await check('「やめる」では何も変えない。エラーなし',async()=>{
  await A.p.evaluate(()=>{ED.db.settings.rcpt.cards.push({id:'Kc1',company:'CPY',name:'別の試験カード',closeDay:0});ED.save();ED.render()});
  await A.p.click('[data-cardmerge="Kc1"]');await A.p.click('[data-act=cardmergeno]');assert.equal(await A.p.evaluate(()=>ED.db.settings.rcpt.cards.length),3);
  assert.deepEqual(A.errors,[]);assert.deepEqual(B.errors,[]);
 });
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
