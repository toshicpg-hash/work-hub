/* v1.50.225 直行・直帰をワンタップで。Synthetic fixtures only（架空の名前・場所・example.com）。Googleには問い合わせない（まねのカレンダー） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.PA={get db(){return DB},get ui(){return ui},G,go,save,render,authorize(){G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000}};';
const OWN='staff-own@example.com',SHARED='shared-hub@group.example.com';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const ev=(id,summary,loc,s,e)=>({id,summary,location:loc,start:{dateTime:'2026-11-06T'+s+':00+09:00'},end:{dateTime:'2026-11-06T'+e+':00+09:00'}});
const DAY=[ev('e1','作業　見本ハイツ 退去立会','見本市見本町1-2','10:00','12:00'),ev('e2','営業　見本不動産','見本市本町3','14:00','16:00')];
async function device(width,items,admin){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});const calls=[];let dup=false;
 await c.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname==='www.googleapis.com'&&u.pathname.startsWith('/calendar/v3/calendars/')){const m=r.request().method(),p=decodeURIComponent(u.pathname);
   if(m==='GET')return r.fulfill({contentType:'application/json',body:JSON.stringify({items:p.includes(OWN)?items:[]})});
   const body=r.request().postDataJSON();const seen=calls.some(x=>x.body.id===body.id);calls.push({path:p,body});
   if(seen){dup=true;return r.fulfill({status:409,contentType:'application/json',body:'{"error":{"code":409}}'})}
   return r.fulfill({contentType:'application/json',body:JSON.stringify({id:body.id})})}
  return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date('2026-11-06T01:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.PA);
 await p.evaluate(({OWN,SHARED,admin})=>{const D=PA.db;D.settings.data.ob={legacy:true};D.settings.data.sheetId='synthetic-own-sheet';D.settings.data.admin=!!admin;D.settings.rcpt.name='見本 一郎';
  PA.G.cals=[{id:OWN,name:'自分',primary:true,owner:true,write:true},{id:SHARED,name:'CPG HUB',primary:false,owner:false,write:true}];PA.authorize();PA.save();PA.go('cal',{calView:'day',calDay:'2026-11-06'})},{OWN,SHARED,admin});
 await p.waitForTimeout(1200);await p.evaluate(()=>PA.render());await p.waitForTimeout(300);
 return {c,p,errors,calls,dup:()=>dup};
}
const btns=d=>d.p.$$eval('[data-dir]',a=>a.map(x=>x.textContent));
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [360,400]){
  const d=await device(width,DAY);
  await check('日の表示：最初の現場の上に「＋直行」、最後の現場の下に「＋直帰」 '+width+'px',async()=>{
   assert.deepEqual(await btns(d),['＋直行（10:00の前）','＋直帰（16:00のあと）']);
   const order=await d.p.evaluate(()=>[...document.querySelectorAll('.list>.card')].map(e=>e.querySelector('[data-dir]')?e.querySelector('[data-dir]').dataset.dir:e.querySelector('.ttl')?.textContent));
   assert.deepEqual(order,['go','作業　見本ハイツ 退去立会','営業　見本不動産','back']);
   assert.equal(await d.p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,'no overflow');
  });
  await check('「＋直行」→「30分」で「直行　見本ハイツ 退去立会」9:30〜10:00 を「CPG HUB」に入れる（場所も写す） '+width+'px',async()=>{
   await d.p.click('[data-dir=go]');assert.deepEqual(await d.p.$$eval('[data-dirmin]',a=>a.map(x=>x.textContent)),['15分','30分','45分','1時間']);
   if(width===400&&process.env.SHOT){await d.p.evaluate(()=>window.scrollTo(0,0));await d.p.screenshot({path:process.env.SHOT})}
   await d.p.click('[data-dirmin="30"]');await d.p.waitForFunction(()=>!PA.ui.dirBusy);
   const b=d.calls[0];assert.equal(b.path,'/calendar/v3/calendars/'+SHARED+'/events','shared CPG HUB calendar');
   assert.equal(b.body.summary,'直行　見本ハイツ 退去立会');assert.equal(b.body.location,'見本市見本町1-2');
   assert.equal(b.body.start.dateTime,'2026-11-06T09:30:00+09:00');assert.equal(b.body.end.dateTime,'2026-11-06T10:00:00+09:00');
   assert.match(b.body.description,/種類：直行/);assert.match(b.body.description,/担当：見本 一郎/);assert.match(b.body.description,/（CPG HUBから登録）/);
   assert.equal(b.body.extendedProperties.private.cpgHubPlan,'直行');assert.match(b.body.id,/^[a-v0-9]{5,}$/,'calendar id chars');
   assert.match(await d.p.textContent('main'),/「直行　見本ハイツ 退去立会」（09:30〜10:00）を「CPG HUB」に入れました/);
  });
  await check('「＋直帰」→「45分」で「直帰　見本不動産」16:00〜16:45。同じ日にもう一度押しても二重にならない（同じIDで送る） '+width+'px',async()=>{
   await d.p.click('[data-dir=back]');await d.p.click('[data-dirmin="45"]');await d.p.waitForFunction(()=>!PA.ui.dirBusy);
   const b=d.calls[1];assert.equal(b.body.summary,'直帰　見本不動産');assert.equal(b.body.start.dateTime,'2026-11-06T16:00:00+09:00');assert.equal(b.body.end.dateTime,'2026-11-06T16:45:00+09:00');
   await d.p.click('[data-dir=go]');await d.p.click('[data-dirmin="15"]');await d.p.waitForFunction(()=>!PA.ui.dirBusy);
   assert.equal(d.calls[2].body.id,d.calls[0].body.id,'same id');assert.ok(d.dup(),'second press is a 409 duplicate');assert.match(await d.p.textContent('main'),/直行　見本ハイツ 退去立会/);
   assert.deepEqual(d.errors,[]);
  });
  await d.c.close();
 }
 await check('その日にもう「直行」「直帰」があれば出さない',async()=>{
  const d=await device(400,DAY.concat([ev('e3','直行　見本ハイツ','見本市見本町1-2','09:30','10:00'),ev('e4','直帰　見本不動産','','16:00','16:30')]));
  assert.deepEqual(await btns(d),[]);await d.c.close();
 });
 await check('会社での予定（在社・会議、場所が会社）から始まる日・終わる日は出さない',async()=>{
  const d=await device(400,[ev('e1','在社　見積書作成','会社','08:30','09:30')].concat(DAY,[ev('e5','会議　営業会議','会社','17:00','18:00')]));
  assert.deepEqual(await btns(d),[]);await d.c.close();
  const d2=await device(400,[ev('e1','打合せ　見本様邸','会社','08:30','09:30')].concat(DAY));assert.deepEqual(await btns(d2),['＋直帰（16:00のあと）'],'place 会社 is not a site');await d2.c.close();
 });
 await check('予定のない日・社長の端末では出さない',async()=>{
  const d=await device(400,[]);assert.deepEqual(await btns(d),[]);await d.c.close();
  const a=await device(400,DAY,true);assert.deepEqual(await btns(a),[]);assert.deepEqual(a.errors,[]);await a.c.close();
 });
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
