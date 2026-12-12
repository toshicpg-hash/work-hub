/* Synthetic fixtures only. Google requests are intercepted; no live credentials or mutations.
   v1.50.204 役割の保存は、変えた人と関係する人だけを確かめる（全社が関わるときは全員） */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..'),results=[];
const hook='window.CA={get db(){return DB},ui,go,emptyDB,CASE_DEFAULTS,save,G,render,roleSaveScope};';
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
 await check('役割の保存で確かめる人',async()=>{
  const {p,c,errors}=await context(400);
  const r=await p.evaluate(()=>{const mk=(id,co,role='社員',x={})=>({name:'見本 '+id,email:id+'@example.com',sheetId:'s-'+id,company:co,role,gmCo:'',charge:'',removed:false,...x});
   const staff=[mk('全','CP,CPY,AT','全社',{gmCo:'CP'}),mk('C1','CP'),mk('C2','CP'),mk('Y1','CPY','GM',{gmCo:'CPY'}),mk('Y2','CPY'),mk('A1','AT','GM',{gmCo:'AT'}),mk('A2','AT'),mk('A3','AT'),mk('K','CP','業務管理',{charge:'CP'})];
   const ids=sc=>sc?[...sc].sort():null;
   const old=staff.find(x=>x.sheetId==='s-A3'),now={...old,role:'業務管理',charge:'AT'};const st2=staff.map(x=>x===old?now:x);
   const a=CA.roleSaveScope(old,now,st2,'');
   const oldY=staff.find(x=>x.sheetId==='s-Y2'),movY={...oldY,company:'AT'};const b=CA.roleSaveScope(oldY,movY,staff.map(x=>x===oldY?movY:x),'');
   const oldC=staff.find(x=>x.sheetId==='s-C1'),bossC={...oldC,role:'全社'};const z=CA.roleSaveScope(oldC,bossC,staff,'');
   return {a:ids(a),aCos:a&&a.cos,b:ids(b),bCos:b&&b.cos,z}});
  assert.deepEqual(r.a,['s-A1','s-A2','s-A3','s-全'],'AT people and the person who sees everyone');assert.deepEqual(r.aCos,['AT']);
  assert.deepEqual(r.b,['s-A1','s-A2','s-A3','s-Y1','s-Y2','s-全'],'old and new company');assert.deepEqual(r.bCos.sort(),['AT','CPY']);
  assert.equal(r.z,null,'全社 involved: everyone');
  assert.deepEqual(errors,[]);await c.close();
 });
 await browser.close();server.close();console.log(JSON.stringify({passed:results.length,results},null,1));
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
