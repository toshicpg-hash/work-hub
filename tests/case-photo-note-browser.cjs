/* v1.50.230 案件の画面の「写真」：保存されないことをはっきり書く。Synthetic fixtures only（架空の案件） */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const hook='window.CP={get db(){return DB},get ui(){return ui},go,render,save,CASE_DEFAULTS};';
let server,browser;
async function main(){
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))}catch{res.writeHead(404).end()}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true,args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 await c.route('**/*',async r=>{const u=r.request().url();if(u===origin+'/'||u===origin+'/index.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();')});if(u.startsWith(origin))return r.continue();return r.fulfill({status:200,contentType:'application/json',body:'{}'})});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/');await p.waitForFunction(()=>!!window.CP);
 await p.evaluate(()=>{CP.db.cases=[Object.assign(CP.CASE_DEFAULTS(),{id:'U-0091',company:'CP',type:'reno',stage:'site',client:'見本管理',clientKind:'管理会社',property:'見本荘',room:'1',tantou:'見本',receivedAt:'2026-12-01T01:00:00.000Z',siteDate:'2026-12-02'})];CP.save();CP.go('detail',{caseId:'U-0091'})});
 const t=await p.textContent('main');
 assert.match(t,/ここには保存されません。画面を閉じたり開き直したりすると消え、記録シートや2台目にも残りません。現場写真はスマホのカメラで撮ってください。/);
 assert.doesNotMatch(t,/試作では写真は保存されず/);
 const m=fs.readFileSync(path.join(root,'manual.html'),'utf8');
 assert.doesNotMatch(m,/入れた箇所・写真・メモは消えません/);assert.doesNotMatch(m,/メモ・住所の詳細・写真まで入ります/);assert.match(m,/案件の画面の「写真」は、どの端末にも保存されません/);
 assert.doesNotMatch(m,/社長に頼まれた人だけ使ってください|〈試用中〉/);assert.match(m,/だれでも使えます/);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);assert.deepEqual(errors,[]);
 if(process.env.SHOT)await p.locator('.panel:has(h3:text("写真"))').screenshot({path:process.env.SHOT});
 console.log('ALL PASS 1');await browser.close();server.close();
}
main().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
