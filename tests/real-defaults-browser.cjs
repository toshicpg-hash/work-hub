/* Synthetic fixtures only (fictional names, example.com). No Google requests; nothing is written to real data. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.RD={get db(){return DB},ui,G,go,render,save,gCalName,gShowIds,rcptToParse,rcptToFill,staffSetRows,RS,ADMIN_ACCOUNT,RCPT_TO_KEY};';
let server,browser,origin;const results=[];
const check=async(name,fn)=>{await fn();results.push(name);console.log('PASS',name)};
async function main(){
 server=http.createServer((req,res)=>{try{res.end(fs.readFileSync(path.join(root,req.url.split('?')[0])))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({headless:true});
 /* 社長 12/6「常に iPhone と Android と両方でできる形に」：Android（Pixel 7 のまね）でも流す。iPhone の Safari（WebKit）はこの環境にないので未確認 */
 for(const dev of [400,'Android']){
  const c=await browser.newContext(dev==='Android'?{...playwright.devices['Pixel 7'],timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'}:{viewport:{width:400,height:844},timezoneId:'Asia/Tokyo',locale:'ja-JP',serviceWorkers:'block'});
  await c.route('**/*',async r=>{const u=r.request().url();if(u===origin+'/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin+'/'))return r.continue();return r.abort()});
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/');await p.waitForFunction(()=>!!window.RD);
  const tag=dev==='Android'?'Android':dev+'px';
  await check('新しい端末の精算書の送り先は空（コードに名前を持たない）・'+tag,async()=>{
   assert.deepEqual(await p.evaluate(()=>RD.RS().to),{CP:'',CPY:'',AT:''});
   assert.doesNotMatch(fs.readFileSync(path.join(root,'index.html'),'utf8'),/const GNAMES=/,'no hard-coded calendar names');
  });
  await check('精算書の送り先：社長が配った「CP｜○○」を、空の会社だけ埋める（入れてある値は変えない）・'+tag,async()=>{
   assert.deepEqual(await p.evaluate(()=>RD.rcptToParse('CP｜見本 一郎\nCPY|見本 二郎\n XX｜だめ\nAT｜例題 三郎\nCP｜重ね')),{CP:'見本 一郎',CPY:'見本 二郎',AT:'例題 三郎'});
   const r=await p.evaluate(()=>{const S=RD.RS();S.to.CPY='手入力の人';RD.db.settings.data.rcptToSet='CP｜見本 一郎\nCPY｜見本 二郎\nAT｜例題 三郎';const ch=RD.rcptToFill();return [ch,{...S.to},RD.staffSetRows()]});
   assert.equal(r[0],true);assert.deepEqual(r[1],{CP:'見本 一郎',CPY:'手入力の人',AT:'例題 三郎'});
   assert.ok(r[2].some(x=>x[0]==='精算書の送り先'&&/CP｜見本 一郎/.test(x[1])),'handed to the staff record sheets');
   assert.equal(await p.evaluate(()=>RD.rcptToFill()),false,'nothing more to fill');
   await p.evaluate(()=>RD.go('rcpt'));assert.match(await p.textContent('main'),/./);
  });
  await check('カレンダーの名前：社員一覧のGmailから名前を付ける。最初に出すのは社長と全社の人（前と同じ）・'+tag,async()=>{
   const r=await p.evaluate(()=>{const d=RD.db.settings.data;d.admin=true;d.staff=[{name:'例題 太郎',email:'zensha@example.com',sheetId:'sA',role:'全社',company:'CP'},{name:'見本 花子',email:'staff@example.com',sheetId:'sB',role:'社員',company:'CP'}];
     RD.G.cals=[{id:'me@example.com',name:'自分',primary:true},{id:'zensha@example.com',summary:'zensha'},{id:'staff@example.com',summary:'staff'},{id:'other@example.com',summary:'ほかのカレンダー'},{id:RD.ADMIN_ACCOUNT,summary:'x'}].map(c=>({...c,name:RD.gCalName(c)}));
     delete RD.db.settings.gShow;return {names:RD.G.cals.map(c=>c.name),show:RD.gShowIds()}});
   assert.deepEqual(r.names.slice(0,4),['自分','例題 太郎','見本 花子','ほかのカレンダー']);assert.equal(r.names[4],'社長');
   assert.ok(r.show.includes('zensha@example.com')&&r.show.includes('me@example.com'),'all-company person shown by default: '+r.show);
   assert.ok(!r.show.includes('other@example.com'),'a calendar of nobody in the list is not added by default');
  });
  assert.deepEqual(errors,[]);await c.close();
 }
 await browser.close();server.close();console.log('ALL PASS',results.length);
}
main().catch(async e=>{console.error(e);try{await browser?.close();server?.close()}catch{}process.exit(1)});
