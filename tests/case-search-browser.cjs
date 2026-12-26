/* v1.50.228 案件の検索：全角・半角、空白、担当の名前。Synthetic fixtures only（架空の物件・番号・名前） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.CS={get db(){return DB},ui,go,render,roBuild};';
let server,browser;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin))return r.continue();return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CS);
 await p.evaluate(()=>{const d=CS.db.settings.data;d.admin=true;
  d.staff=[{name:'見本 一郎',email:'test-a@example.com',sheetId:'sheetA00000000000000000001',company:'CP',role:'社員',lastSync:'2026-12-26 08:00'}];
  const row=(no,prop,room,job)=>({'受付番号':no,'種類':'リノベーション','段階':'請求済・入金待ち','段階キー':'billed','物件':prop,'部屋':room,'担当':'見本','会社':'CP','依頼元':'見本管理','仕事番号':job,'請求日':'2026-12-01','請求額':'1000','受付日':'2026-11-20'});
  CS.ui.corp={at:Date.now(),data:[{s:d.staff[0],ok:true,rc:[],orders:[],todo:[],cases:[row('U-0001','見本コーポ','301','99991'),row('U-0002','見本ハイツ','102','99992')]}]};
  CS.roBuild(CS.ui.corp.data);CS.go('cases')});
 await require('./scope-selection-helper').allPeople(p);
 const hits=async q=>{await p.fill('#q',q);await p.waitForTimeout(150);return p.$$eval('.list .card .ttl',a=>a.map(x=>x.textContent.trim().split(' ')[0]))};
 await check('仕事番号：半角でも全角（日本語入力のまま）でも見つかる',async()=>{
  assert.deepEqual(await hits('99991'),['見本コーポ']);assert.deepEqual(await hits('９９９９１'),['見本コーポ']);
 });
 await check('物件と部屋：空白のあり・なし、全角の数字でも見つかる',async()=>{
  assert.deepEqual(await hits('見本コーポ301'),['見本コーポ']);assert.deepEqual(await hits('見本コーポ　３０１'),['見本コーポ']);
 });
 await check('受付番号は小文字・全角でも見つかる。担当の名前でも探せる',async()=>{
  assert.deepEqual(await hits('ｕ-0002'),['見本ハイツ']);assert.equal((await hits('見本 一郎')).length,2);
  assert.deepEqual(await hits('存在しない'),[]);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);assert.deepEqual(errors,[]);
 });
 await c.close();console.log('ALL PASS',results.length);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)server.close()});
