/* Synthetic fixtures only. No live Google calls.
   v1.50.206 領収書を保存する前に、日付・支払先・金額が同じ領収書があれば知らせる（止めはしない） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let pw;try{pw=require('playwright')}catch{pw=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),KEY='workhub_proto_v1',shots=process.env.SHOT_DIR||'';
const hook='window.TR={get db(){return DB},ui,go,emptyDB,RECEIPT_DEFAULTS,rSaveForm,rDupOf};';
let server,browser,origin,fixture;const results=[];
async function setup(db,width=400){
 const ctx=await browser.newContext({viewport:{width,height:1000},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
 await ctx.addInitScript(({db,KEY})=>{if(localStorage.getItem('dupSeed'))return;if(db)localStorage.setItem(KEY,JSON.stringify(db));localStorage.setItem('dupSeed','1')},{db,KEY});
 const errors=[];
 await ctx.route('**/*',r=>{const u=r.request().url();if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/index.html','utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin+'/'))return r.continue();return r.fulfill({status:200,body:''})});
 const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-10-27T10:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.TR);return {ctx,p,errors};
}
const state=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('workhub_proto_v1')));
async function form(p,id=null){await p.evaluate(id=>TR.go('rform',{rId:id}),id);await p.locator('#rForm').waitFor();}
async function fill(p,{date='2026-10-20',amount='1000',payee='ミホン パーク',item='駐車場代'}={}){await p.locator('#r_date').fill(date);await p.locator('#r_amount').fill(amount);await p.locator('#r_payee').fill(payee);await p.locator('#r_item').fill(item);}
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row,form')].map(x=>x.scrollWidth-x.clientWidth))});
async function check(name,fn){await fn();results.push(name);console.log('PASS',name);}
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return res.writeHead(404).end();res.end(b)})}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await pw.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const seed=await setup(null);fixture=await seed.p.evaluate(()=>{const db=TR.emptyDB(),D=TR.RECEIPT_DEFAULTS;db.receipts=[
  {...D(),id:'R-0001',date:'2026-10-20',payee:'ﾐﾎﾝﾊﾟｰｸ',item:'駐車場代',amount:1000,company:'CP',method:'立替',cat:'駐車場代',status:'精算済',claimNo:'CP-20261021-01',photos:[],edits:[],createdAt:'2026-10-20T00:00:00Z'},
  {...D(),id:'R-0002',date:'2026-10-21',payee:'見本ホームセンター',item:'部材',amount:437,company:'CP',method:'立替',photos:[],edits:[],createdAt:'2026-10-21T00:00:00Z'}];return db});await seed.ctx.close();
 for(const width of [400,360])await check('同じ日付・支払先（書き方の違い）・金額で知らせ、やめると保存しない '+width+'px',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture),width);await form(p);await fill(p);
  assert.equal(await p.locator('#rDupAsk').isHidden(),true);
  await p.locator('#rForm button[type=submit]').click();
  await p.locator('#rDupAsk').waitFor({state:'visible'});
  const t=await p.textContent('#rDupAsk');assert.match(t,/同じ領収書がもう入っています/);assert.match(t,/R-0001/);assert.match(t,/精算済（CP-20261021-01）/);
  assert.match(await p.textContent('#rSaveStatus'),/まだ保存していません/);
  assert.equal((await state(p)).receipts.length,2);
  assert.ok(await overflow(p)<=0,'overflow');
  if(shots&&width===400)await p.locator('#rForm').screenshot({path:path.join(shots,'receipt-dup-ask.png')});
  await p.locator('[data-act=rdupno]').click();assert.equal(await p.locator('#rDupAsk').isHidden(),true);
  assert.equal(await p.locator('#r_payee').inputValue(),'ミホン パーク');assert.equal(await p.locator('#r_amount').inputValue(),'1000');
  assert.equal((await state(p)).receipts.length,2);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('「それでも保存する」で保存できる',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture));await form(p);await fill(p);
  await p.locator('#rForm button[type=submit]').click();await p.locator('#rDupAsk').waitFor({state:'visible'});
  await p.locator('[data-act=rdupyes]').click();
  await p.waitForFunction(()=>TR.ui.view==='rcpt');
  const s=await state(p);assert.equal(s.receipts.length,3);const r=s.receipts.find(x=>x.id!=='R-0001'&&x.id!=='R-0002');assert.equal(r.payee,'ミホン パーク');assert.equal(r.amount,1000);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('金額か日付が違えば聞かずに保存する',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture));await form(p);await fill(p,{amount:'1100'});
  await p.locator('#rForm button[type=submit]').click();await p.waitForFunction(()=>TR.ui.view==='rcpt');
  assert.equal((await state(p)).receipts.length,3);
  await form(p);await fill(p,{date:'2026-10-22'});await p.locator('#rForm button[type=submit]').click();await p.waitForFunction(()=>TR.ui.view==='rcpt');
  assert.equal((await state(p)).receipts.length,4);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('直している領収書そのものとは比べない／中身を変えたら、また確かめる',async()=>{
  const {ctx,p,errors}=await setup(structuredClone(fixture));await form(p,'R-0002');await p.locator('#r_item').fill('部材（直した）');
  await p.locator('#rForm button[type=submit]').click();await p.waitForFunction(()=>TR.ui.view==='rcpt');
  assert.equal((await state(p)).receipts.find(x=>x.id==='R-0002').item,'部材（直した）');
  assert.equal(await p.evaluate(()=>TR.rDupOf({date:'2026-10-20',payee:' ﾐﾎﾝ ﾊﾟｰｸ ',amount:1000},'').length),1);
  assert.equal(await p.evaluate(()=>TR.rDupOf({date:'2026-10-20',payee:'ミホンパーク',amount:1000},'R-0001').length),0);
  assert.equal(await p.evaluate(()=>TR.rDupOf({date:'2026-10-20',payee:'',amount:1000},'').length),0);
  await form(p);await fill(p);await p.locator('#rForm button[type=submit]').click();await p.locator('#rDupAsk').waitFor({state:'visible'});
  await p.locator('[data-act=rdupno]').click();await p.locator('#r_amount').fill('1200');await p.locator('#r_amount').fill('1000');
  await p.locator('#rForm button[type=submit]').click();await p.locator('#rDupAsk').waitFor({state:'visible'});
  assert.equal((await state(p)).receipts.length,2);
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await check('v1.50.208 現場が両方入っていて違えば別の領収書（支払先「駐車場」だけの書き方）。片方が空なら今までどおり知らせる',async()=>{
  const db=structuredClone(fixture),D=db.receipts[0];db.receipts.push({...D,id:'R-0003',date:'2026-10-25',payee:'駐車場',amount:400,status:'未提出',claimNo:'',site:'見本ハイツ',room:'101'});
  const {ctx,p,errors}=await setup(db);
  await form(p);await fill(p,{date:'2026-10-25',amount:'400',payee:'駐車場',item:''});await p.locator('#r_site').fill('見本コーポ');await p.locator('#r_room').fill('202');
  await p.locator('#rForm button[type=submit]').click();await p.waitForFunction(()=>TR.ui.view==='rcpt');
  assert.equal((await state(p)).receipts.length,4,'different site: saved without asking');
  await form(p);await fill(p,{date:'2026-10-25',amount:'400',payee:'駐車場',item:''});await p.locator('#r_site').fill('見本ハイツ');await p.locator('#r_room').fill('101');
  await p.locator('#rForm button[type=submit]').click();await p.locator('#rDupAsk').waitFor({state:'visible'});
  assert.match(await p.textContent('#rDupAsk'),/R-0003.*見本ハイツ 101/,'same site: asks, and shows the site');
  await p.locator('[data-act=rdupno]').click();await p.locator('#r_site').fill('');await p.locator('#r_room').fill('');
  await p.locator('#rForm button[type=submit]').click();await p.locator('#rDupAsk').waitFor({state:'visible'});
  assert.equal((await state(p)).receipts.length,4,'empty site: still asks');
  assert.equal(await p.evaluate(()=>TR.rDupOf({date:'2026-10-25',payee:'駐車場',amount:400,site:'見本ハイツ',room:'１０１'},'').length),1,'full-width room number is the same site');
  assert.deepEqual(errors,[]);await ctx.close();
 });
 await browser.close();server.close();console.log('OK',results.length);
})().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
