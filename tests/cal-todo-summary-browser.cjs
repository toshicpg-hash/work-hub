/* v1.50.175 予定の画面の今日の欄のToDo：何人かのToDoが出るときは件数の1行だけ、1人分は今までどおり1件ずつ。架空のデータだけ */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),hook='window.CS={get db(){return DB},G,ui,go,render,save,CASE_DEFAULTS,scopeTodos,scopeAvailableTodos,scopeContext};';
(async()=>{let browser;const server=http.createServer((req,res)=>{try{let f=req.url.split('?')[0];if(f==='/')f='/index.html';let data=fs.readFileSync(path.join(root,f));if(f==='/index.html')data=data.toString().replace('corpKeepLoad();\nrender();',hook+'\ncorpKeepLoad();\nrender();');res.setHeader('content-type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'image/png');res.end(data)}catch{res.writeHead(404).end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
let n=0;const ok=async(name,fn)=>{await fn();n++;console.log('PASS',name)};
try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});const ctx=await browser.newContext({viewport:{width:400,height:900},timezoneId:'Asia/Tokyo'});await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.fulfill({status:200,body:''}));
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-11-10T03:00:00Z')});await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>window.CS);
 await p.evaluate(()=>{const d=CS.db.settings.data;d.ob={legacy:true};d.sheetId='syn-me';CS.db.cases=[];CS.db.receipts=[];
  CS.db.todos=[{id:'t1',title:'見本の見積を出す',due:'2026-11-05',done:false,tantou:'',caseId:''},{id:'t2',title:'見本の電話をする',due:'2026-11-10',done:false,tantou:'',caseId:''}];CS.save();
  CS.go('cal',{calDay:'2026-11-10',calMonth:'2026-11',calView:'week'})});
 await ok('自分のToDoだけのときは、今までどおり1件ずつ出す（週・日）',async()=>{
  let t=await p.locator('main').innerText();assert.match(t,/見本の見積を出す/);assert.match(t,/見本の電話をする/);assert.equal(await p.locator('.td-sum').count(),0);
  await p.evaluate(()=>CS.go('cal',{calView:'day',calDay:'2026-11-10'}));t=await p.locator('main').innerText();assert.match(t,/見本の見積を出す/);assert.equal(await p.locator('.td-sum').count(),0);
 });
 await ok('社長の端末で何人かのToDoが出るときは、件数の1行だけ（押すとToDoの画面）。月の画面の件数は今までどおり',async()=>{
  await p.evaluate(()=>{const d=CS.db.settings.data;d.admin=true;d.staff=[{sheetId:'syn-me',name:'例田 社長',company:'CP',role:'全社'},{sheetId:'syn-b',name:'見本 二郎',company:'CP',role:'社員'},{sheetId:'syn-c',name:'見本 三郎',company:'CP',role:'社員'}];CS.save();
   const row=(sid,name,todo)=>({ok:true,s:{sheetId:sid,name,company:'CP',role:'社員'},todo,cases:[],pay:[],rc:[]});
   CS.ui.corp={at:Date.now(),data:[row('syn-b','見本 二郎',[{'内容':'見本B 立会の日程を調整','期限':'2026-11-03','担当':'見本 二郎','状態':'未完了'}]),row('syn-c','見本 三郎',[{'内容':'見本C 現地調査','期限':'2026-11-10','担当':'見本 三郎','状態':'未完了'}])]};
   CS.go('cal',{calView:'week',calDay:'2026-11-10'})});
  /* 社長の画面のように「全員」を選ぶ */
  if(await p.locator('[data-scope-person]').count())await p.selectOption('[data-scope-person]','all');
  const sum=p.locator('.td-sum');
  if(await sum.count()===0){const dbg=await p.evaluate(()=>({all:CS.scopeAvailableTodos().map(x=>[x.title,x.due,x._scopeOwner]),sc:CS.scopeTodos().length}));throw Error('no summary line: '+JSON.stringify(dbg))}
  assert.equal(await sum.count(),1);const st=await sum.innerText();assert.match(st,/期限切れ \d+件/);assert.match(st,/ToDoで見る/);assert.match(st,/（\d+人）/);
  assert.doesNotMatch(await p.locator('main').innerText(),/見本B 立会の日程を調整/,'not listed one by one');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.evaluate(()=>CS.go('cal',{calView:'day',calDay:'2026-11-10'}));assert.equal(await p.locator('.td-sum').count(),1);
  await p.evaluate(()=>CS.go('cal',{calView:'month',calMonth:'2026-11'}));assert.match(await p.locator('main').innerText(),/ToDo \d+/);
  await p.evaluate(()=>CS.go('cal',{calView:'week',calDay:'2026-11-10'}));await p.locator('.td-sum').click();assert.equal(await p.evaluate(()=>CS.ui.view),'todo');
 });
 assert.deepEqual(errors,[]);console.log('ALL PASS',n);
}catch(e){console.error(e);process.exitCode=1}finally{if(browser)await browser.close();server.close()}})();
