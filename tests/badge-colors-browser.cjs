/* Synthetic fixtures only. Google requests are intercepted; no live credentials or mutations.
   v1.50.201 担当者の札の色：会社ごとの並びで回す。同じ会社で隣どうしは同じ色にならない・6人までは全員ちがう・4人目は緑・各社の1人目はちがう色 */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.CA={get db(){return DB},ui,go,emptyDB,CASE_DEFAULTS,save,G,render,pbOf};';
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
 await check('会社ごとの並びで色を回す',async()=>{
  const {c,p,errors}=await context(400);
  const r=await p.evaluate(()=>{const mk=(n,co,x)=>({name:'見本 '+n,company:co,sheetId:'s-'+n,removed:false,...x});
   const list=[mk('一',"CP,CPY,AT"),...['二','三','四','五','六','七','八'].map(n=>mk(n,'CP')),mk('甲','CPY'),mk('乙','CPY'),mk('丙','CPY'),mk('丁','CPY'),mk('戊','CPY'),mk('己','CPY'),mk('退','CPY',{removed:true}),mk('A','AT'),mk('B','AT')];
   const cls=list.map(x=>CA.pbOf(x,list));return {cls,names:list.map(x=>x.name),co:list.map(x=>x.company)}});
  const by=co=>r.cls.filter((_,i)=>r.co[i].split(',')[0]===co&&!r.names[i].includes('退'));
  for(const co of ['CP','CPY','AT']){const a=by(co);for(let i=1;i<a.length;i++)assert.notEqual(a[i],a[i-1],co+' neighbours '+a)}
  const cpy=by('CPY');assert.equal(new Set(cpy).size,6,'6 people in a company, 6 colours');assert.equal(cpy[3],'pb2','4th in CPY is green');
  assert.equal(new Set([by('CP')[0],by('CPY')[0],by('AT')[0]]).size,3,'first people of each company differ');
  assert.equal(await p.evaluate(()=>CA.pbOf({name:'x'},[])),'','not in the list');
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
