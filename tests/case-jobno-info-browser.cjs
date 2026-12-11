/* Synthetic fixtures only. Google requests are intercepted; no live credentials or mutations.
   v1.50.199 受付内容に仕事番号の行（施工中は番号と引渡日、受注でまだなら「まだ入っていません」、受注前は出さない） */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.CA={get db(){return DB},ui,go,emptyDB,CASE_DEFAULTS,save,G,render,gRegister,caseDescCal};';
let server,browser,origin;
async function context(width,db){
 const c=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.addInitScript(({db})=>{if(!localStorage.getItem('testSeed')){if(db)localStorage.setItem('workhub_proto_v1',JSON.stringify(db));localStorage.setItem('testSeed','1')}},{db});
 const errors=[],calls=[];
 await c.route('**/*',async r=>{
  const u=r.request().url(),m=r.request().method();
  if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});
  if(u.startsWith(origin+'/'))return r.continue();
  if(u.startsWith('https://www.googleapis.com/')){calls.push({u,m,body:r.request().postData()?JSON.parse(r.request().postData()):null});return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({htmlLink:'https://www.google.com/calendar/event?eid=x',items:[]})})}
  return r.fulfill({status:200,body:''});
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-11-24T03:00:00Z')});await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CA);
 await require('./scope-selection-helper').allPeople(p);
 return {c,p,errors,calls};
}
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
const overflow=p=>p.evaluate(()=>{const d=document.documentElement;return Math.max(d.scrollWidth-d.clientWidth,...[...document.querySelectorAll('.panel,section,.row,details')].map(x=>x.scrollWidth-x.clientWidth))});
const openCase=(p,id)=>p.evaluate(id=>{CA.ui.caseId=id;CA.go('detail')},id);
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const seed=await context(400);const defs=await seed.p.evaluate(()=>CA.CASE_DEFAULTS());const db=await seed.p.evaluate(()=>CA.emptyDB());await seed.c.close();
 const mk=extra=>({...defs,company:'AT',type:'vacant',client:'見本管理',clientKind:'管理会社',property:'見本ハイツ',room:'203',tantou:'黒木',receivedAt:'2026-11-17T09:52:00.000Z',estAmount:1000,estSentDate:'2026-11-19',...extra});
 db.seq=503;db.cases=[mk({id:'U-0500',stage:'working',orderDate:'2026-11-28',handedDate:'2026-11-29',jobNo:'90500'}),mk({id:'U-0501',stage:'won',orderDate:'2026-11-28'}),mk({id:'U-0502',stage:'quoted'})];
 const info=p=>p.evaluate(()=>{const h=[...document.querySelectorAll('#main .panel h3')].find(x=>x.textContent==='受付内容');return h?h.parentElement.textContent:''});
 for(const width of [400,360])await check('受付内容の仕事番号'+width+'px',async()=>{
  const {p,c,errors}=await context(width,db);
  await openCase(p,'U-0500');assert.match(await info(p),/仕事番号90500（11\/29）/);assert.ok(await overflow(p)<=0,'overflow');
  await openCase(p,'U-0501');assert.match(await info(p),/仕事番号まだ入っていません/);
  await openCase(p,'U-0502');assert.doesNotMatch(await info(p),/仕事番号/);
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
