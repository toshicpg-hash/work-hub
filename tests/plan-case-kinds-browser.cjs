/* v1.50.226 予定を入れる：直行・直帰・営業・打合せでも案件から選べる。Synthetic fixtures only（架空の名前・場所・example.com）。Googleには問い合わせない */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.PA={get db(){return DB},get ui(){return ui},G,go,save,render,CASE_DEFAULTS,authorize(){G.token="synthetic";G.scope=GSCOPE+" "+DSCOPE;G.exp=Date.now()+3600000}};';
const OWN='staff-own@example.com',SHARED='shared-hub@group.example.com';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});const calls=[];
 await c.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.origin===origin){if(u.pathname==='/'||u.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});return r.continue()}
  if(u.hostname==='www.googleapis.com'&&u.pathname.startsWith('/calendar/v3/calendars/')){const m=r.request().method();if(m==='GET')return r.fulfill({contentType:'application/json',body:'{"items":[]}'});calls.push({path:decodeURIComponent(u.pathname),body:r.request().postDataJSON()});return r.fulfill({contentType:'application/json',body:'{"id":"x"}'})}
  return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date('2026-11-06T01:00:00Z'));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.PA);
 await p.evaluate(({OWN,SHARED})=>{const D=PA.db;D.settings.data.ob={legacy:true};D.settings.rcpt.name='見本 一郎';
  D.cases.push(Object.assign(PA.CASE_DEFAULTS(),{id:'MHN-0007',company:'CP',type:'reno',stage:'won',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'201',addr:'見本市見本町1-2-3',tantou:'見本 一郎',receivedAt:'2026-11-01T00:00:00.000Z'}));
  PA.G.cals=[{id:OWN,name:'自分',primary:true,owner:true,write:true},{id:SHARED,name:'CPG HUB',primary:false,owner:false,write:true}];PA.authorize();PA.save();PA.go('cal',{calView:'day',calDay:'2026-11-06'})},{OWN,SHARED});
 await p.click('[data-act=planopen]');
 await check('案件の欄は「作業・直行・直帰・営業・打合せ」だけに出る（ほかの種類は今のまま）',async()=>{
  const out={};for(const k of ['在社','会議','打合せ','来社','直行','直帰','作業','営業','資材','緊急','公休']){await p.click('[data-plan-kind="'+k+'"]');out[k]=await p.locator('#pl_case').count()}
  assert.deepEqual(out,{'在社':0,'会議':0,'打合せ':1,'来社':0,'直行':1,'直帰':1,'作業':1,'営業':1,'資材':0,'緊急':0,'公休':0});
 });
 await check('「直行」で案件を選ぶと内容と場所が入り、「直行　見本ハイツ 201」を受付番号つきで「CPG HUB」に入れる',async()=>{
  await p.click('[data-plan-kind="直行"]');await p.selectOption('#pl_case','MHN-0007');
  assert.equal(await p.inputValue('#pl_text'),'見本ハイツ 201');assert.equal(await p.inputValue('#pl_place'),'見本ハイツ 201　見本市見本町1-2-3');
  assert.match(await p.textContent('#plan-add'),/予定の名前：直行　見本ハイツ 201/);
  await p.selectOption('#pl_sh','08');await p.selectOption('#pl_sm','30');await p.selectOption('#pl_eh','09');await p.selectOption('#pl_em','00');
  await p.click('[data-act=planadd]');await p.waitForFunction(()=>!PA.ui.planBusy);
  const b=calls[0];assert.equal(b.path,'/calendar/v3/calendars/'+SHARED+'/events');assert.equal(b.body.summary,'直行　見本ハイツ 201');assert.equal(b.body.location,'見本ハイツ 201　見本市見本町1-2-3');
  assert.match(b.body.description,/種類：直行/);assert.match(b.body.description,/受付番号：MHN-0007/);assert.equal(b.body.extendedProperties.private.cpgHubPlanCase,'MHN-0007');
 });
 await check('「営業」でも選べて受付番号が入る。案件を選ばないときは受付番号を入れない',async()=>{
  await p.click('[data-plan-kind="営業"]');await p.selectOption('#pl_case','MHN-0007');
  await p.selectOption('#pl_sh','10');await p.selectOption('#pl_sm','00');await p.selectOption('#pl_eh','11');await p.selectOption('#pl_em','00');
  await p.click('[data-act=planadd]');await p.waitForFunction(()=>!PA.ui.planBusy);assert.match(calls[1].body.description,/受付番号：MHN-0007/);assert.equal(calls[1].body.summary,'営業　見本ハイツ 201');
  await p.click('[data-plan-kind="直帰"]');await p.fill('#pl_text','見本の現場から');await p.fill('#pl_place','見本市見本町9');
  await p.selectOption('#pl_sh','17');await p.selectOption('#pl_sm','00');await p.selectOption('#pl_eh','17');await p.selectOption('#pl_em','30');
  await p.click('[data-act=planadd]');await p.waitForFunction(()=>!PA.ui.planBusy);assert.doesNotMatch(calls[2].body.description,/受付番号/);assert.equal(calls[2].body.summary,'直帰　見本の現場から');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);assert.deepEqual(errors,[]);
 });
 await c.close();await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
