/* v1.50.216 予定さがし（cal.html・社長専用・見るだけ）。Synthetic fixtures only（架空のカレンダーと予定）。Googleには実際に問い合わせない */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let pw;try{pw=require('playwright')}catch{pw=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const root=path.resolve(__dirname,'..');
const CALS=[{id:'me@example.com',summary:'me@example.com',primary:true,accessRole:'owner',backgroundColor:'#3366cc'},
 {id:'golf-cal@example.com',summary:'GOLF',accessRole:'owner',backgroundColor:'#33aa55'},
 {id:'hub-cal@example.com',summary:'CPG HUB',accessRole:'owner',backgroundColor:'#cc8800'},
 {id:'staff-cal@example.com',summary:'見本 社員',accessRole:'reader',backgroundColor:'#999999'}];
const EVENTS={'me@example.com':[{summary:'見本の会議',start:{dateTime:'2026-03-02T10:00:00+09:00'},end:{dateTime:'2026-03-02T11:00:00+09:00'}},{summary:'見本のToDo',start:{dateTime:'2026-12-01T00:00:00+09:00'},end:{dateTime:'2026-12-01T00:00:00+09:00'}}],
 'golf-cal@example.com':[{summary:'見本ゴルフコンペ',location:'見本カントリー',start:{date:'2026-05-10'},end:{date:'2026-05-11'}},{summary:'ゴルフ練習（見本）',start:{dateTime:'2026-01-05T07:00:00+09:00'},end:{dateTime:'2026-01-05T08:00:00+09:00'}},{summary:'取り消した予定',status:'cancelled',start:{date:'2026-06-01'},end:{date:'2026-06-02'}}],
 'hub-cal@example.com':Array.from({length:40},(_,i)=>({summary:'見本 社員'+(i+1)+' 在社',start:{date:'2026-12-'+String(1+i%28).padStart(2,'0')},end:{date:'2026-12-'+String(2+i%28).padStart(2,'0')}})),
 'staff-cal@example.com':[{summary:'社員の予定（出してはいけない）',start:{date:'2026-04-01'},end:{date:'2026-04-02'}}]};
const GIS="window.google={accounts:{oauth2:{initTokenClient(cfg){return {requestAccessToken(){setTimeout(()=>cfg.callback({access_token:'tok',expires_in:3600}),5)}}}}}};";
let server,browser,origin;const results=[];
async function check(name,fn){await fn();results.push(name);console.log('PASS',name)}
(async()=>{
 server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return res.writeHead(404).end();res.setHeader('content-type','text/html');res.end(b)})}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await pw.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 for(const width of [400,360])await check('年・言葉・カレンダーで絞り込み、本人が持ち主のカレンダーだけを見るだけで出す '+width+'px',async()=>{
  const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tokyo',locale:'ja-JP'});const calls=[];
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());const J=o=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
   if(u.hostname==='accounts.google.com')return r.fulfill({contentType:'text/javascript',body:GIS});
   if(u.hostname==='www.googleapis.com'){calls.push([r.request().method(),u.pathname,u.search]);
    if(u.pathname.endsWith('/users/me/calendarList'))return J({items:CALS.filter(c=>u.searchParams.get('minAccessRole')!=='owner'||c.accessRole==='owner')});
    const m=u.pathname.match(/calendars\/([^/]+)\/events$/);if(m){const id=decodeURIComponent(m[1]),q=u.searchParams.get('q')||'',a=Date.parse(u.searchParams.get('timeMin')),z=Date.parse(u.searchParams.get('timeMax')),at=e=>Date.parse(e.start.dateTime||e.start.date+'T00:00:00+09:00');
     return J({items:(EVENTS[id]||[]).filter(e=>(!q||(e.summary+(e.location||'')).includes(q))&&at(e)>=a&&at(e)<z)})}
    return r.fulfill({status:404,body:'{}'})}
   return r.continue()});
  const p=await ctx.newPage();const errors=[];const openF=async()=>{if(!await p.evaluate(()=>document.getElementById('filt').open))await p.click('#filt>summary')};p.on('pageerror',e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-20T00:00:00+09:00'));await p.goto(origin+'/cal.html');
  assert.equal(await p.title(),'予定さがし');assert.match(await p.textContent('main'),/今日（12\/20）の月の予定を見る/);
  assert.equal(await p.inputValue('#month'),'12','the month starts at this month');
  await p.selectOption('#year','2026');await p.selectOption('#month','0');await p.click('[data-quick="ゴルフ"]');await p.waitForFunction(()=>/件/.test(document.querySelector('.count')?.textContent||''));
  let t=await p.textContent('main');
  assert.match(t,/2026年・「ゴルフ」：2件/);assert.match(t,/1月.*1\/5（月） 07:00〜08:00ゴルフ練習（見本）/s);assert.match(t,/5月.*5\/10（日） 終日見本ゴルフコンペGOLF・見本カントリー/s);
  assert.doesNotMatch(t,/社員の予定|取り消した予定/);
  /* 12/20 社長「ほとんど予定が見えないね」：さがしたら絞り込みの欄はたたむ（1行）。押せば開く */
  assert.equal(await p.evaluate(()=>document.getElementById('filt').open),false,'collapsed after searching');assert.match(await p.textContent('#filt>summary'),/2026年・「ゴルフ」・カレンダー 2\/3ひらく|2026年・「ゴルフ」・カレンダー 2\/3/);
  await openF();
  assert.ok(!calls.some(c=>c[1].includes('staff-cal')),'staff calendars are never read');
  /* 12/20 社長：最初は「CPG HUB」（社員みんなの予定）を外した形 */
  assert.equal(await p.getAttribute('[data-cal="hub-cal@example.com"]','aria-pressed'),'false','CPG HUB starts off');assert.ok(!calls.some(c=>c[1].includes('hub-cal')),'and is not read');assert.ok(calls.every(c=>c[0]==='GET'),'read only');
  /* カレンダーを外すと、その分は読まない・出さない */
  await p.click('[data-cal="golf-cal@example.com"]');await p.waitForFunction(()=>/：0件/.test(document.querySelector('.count')?.textContent||''));
  assert.match(await p.textContent('main'),/当てはまる予定はありません/);
  {const pref=JSON.parse(await p.evaluate(()=>localStorage.getItem('calsearch_pref_v1')));assert.deepEqual(pref.off.sort(),['golf-cal@example.com','hub-cal@example.com'],'only the hidden calendars are kept');assert.deepEqual(Object.keys(pref).sort(),['off','seen'],'no event contents are kept')}
  await p.click('[data-cal="golf-cal@example.com"]');await p.click('[data-quick=""]');await p.waitForFunction(()=>/2026年：4件/.test(document.querySelector('.count')?.textContent||''));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,'no horizontal overflow');
  /* 12/20 社長：0:00〜0:00の時刻付きの予定は「終日」 */
  assert.match(await p.textContent('main'),/12\/1（火） 終日見本のToDo/);assert.doesNotMatch(await p.textContent('main'),/00:00〜00:00/);
  /* 12/20 社長「今日をスタートページに」：今日の月を出し、今日の予定に「今日」 */
  await p.clock.setFixedTime(new Date('2026-05-10T09:00:00+09:00'));await p.reload();await p.click('[data-act=today]');
  await p.waitForFunction(()=>/2026年5月：1件/.test(document.querySelector('.count')?.textContent||''));
  assert.match(await p.textContent('li.today'),/5\/10（日） 終日今日見本ゴルフコンペ/);assert.equal(await p.inputValue('#month'),'5');
  assert.equal(await p.evaluate(()=>document.getElementById('filt').open),false,'collapsed after the today button');
  /* CPG HUB を入れると読む。入れた選びは端末に覚え、開き直しても入ったまま */
  await openF();await p.selectOption('#month','12');await p.click('[data-cal="hub-cal@example.com"]');await p.waitForFunction(()=>/2026年12月：41件/.test(document.querySelector('.count')?.textContent||''));
  await p.reload();await p.selectOption('#month','12');await p.click('[data-act=go]');await p.waitForFunction(()=>/2026年12月：41件/.test(document.querySelector('.count')?.textContent||''));
  assert.equal(await p.getAttribute('[data-cal="hub-cal@example.com"]','aria-pressed'),'true','remembered after the user turned it on');
  /* 絞り込みは下に送っても見える（上に止まる）。右下の「いちばん上へ」 */
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await p.waitForTimeout(100);
  const box=await p.locator('#filt>summary').boundingBox();assert.ok(box&&box.y>=0&&box.y<120,'filter stays at the top: '+JSON.stringify(box));
  if(width===400&&process.env.SHOT2)await p.screenshot({path:process.env.SHOT2});
  assert.equal(await p.locator('#totop').isVisible(),true);await p.click('#totop');await p.waitForFunction(()=>window.scrollY<5);
  /* たたんだ形は1行。押せば開き、開くと説明文も出る */
  assert.equal(await p.evaluate(()=>document.getElementById('filt').open),false);assert.match(await p.textContent('#filt>summary'),/2026年12月・カレンダー 3\/3/);
  assert.ok((await p.locator('#filt>summary').boundingBox()).height<=60,'one line');assert.equal(await p.locator('text=見るだけです').isVisible(),false,'the note is hidden when collapsed');
  if(width===400&&process.env.SHOT3)await p.screenshot({path:process.env.SHOT3});
  await p.click('#filt>summary');assert.equal(await p.evaluate(()=>document.getElementById('filt').open),true);
  if(width===400&&process.env.SHOT)await p.screenshot({path:process.env.SHOT,fullPage:true});
  assert.deepEqual(errors,[]);await ctx.close();
 });
 /* 12/20 社長「寂しいね」：専用のアイコンとアプリとして入れられる設定（CPG HUB 本体とは別） */
 await check('予定さがしのアプリの設定とアイコン（名前・アイコン192/512/マスク用・apple-touch-icon）。CPG HUB本体の設定は別のまま',async()=>{
  const m=JSON.parse(fs.readFileSync(path.join(root,'cal.webmanifest'),'utf8')),hub=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
  assert.equal(m.name,'予定さがし');assert.equal(m.short_name,'予定さがし');assert.equal(m.id,'/work-hub/cal.html');assert.equal(m.start_url,'/work-hub/cal.html');assert.equal(m.display,'standalone');
  assert.equal(hub.id,'/work-hub/');assert.equal(hub.start_url,'/work-hub/');assert.equal(hub.scope,'/work-hub/');assert.notEqual(m.id,hub.id);
  const size=f=>{const d=fs.readFileSync(path.join(root,f.split('?')[0]));return [d.readUInt32BE(16),d.readUInt32BE(20)]};
  for(const ic of m.icons){const [w,h]=size(ic.src);assert.equal(w+'x'+h,ic.sizes,ic.src)}
  assert.deepEqual(m.icons.map(i=>i.sizes+'/'+i.purpose),['192x192/any','512x512/any','512x512/maskable']);
  const html=fs.readFileSync(path.join(root,'cal.html'),'utf8');assert.match(html,/<link rel="manifest" href="\.\/cal\.webmanifest">/);
  {const t=html.match(/<link rel="apple-touch-icon" href="\.\/([^"?]+)/)[1];assert.deepEqual(size(t),[180,180])}
  /* Chrome から見て、アプリとして入れられるか（入れられない理由がないか） */
  const ctx=await browser.newContext();await ctx.route('https://accounts.google.com/**',r=>r.fulfill({contentType:'text/javascript',body:''}));
  const p=await ctx.newPage();await p.goto(origin+'/cal.html');await p.waitForTimeout(300);
  const cdp=await ctx.newCDPSession(p);const ie=await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual((ie.installabilityErrors||[]).map(e=>e.errorId).filter(x=>x!=='not-from-secure-origin'&&x!=='in-incognito'),[],'installable: '+JSON.stringify(ie));
  const ma=await cdp.send('Page.getAppManifest');assert.deepEqual(ma.errors||[],[],'manifest has no errors');
  await ctx.close();
 });
 await browser.close();server.close();console.log('ALL PASS',results.length);
})().catch(async e=>{console.error(e);try{await browser?.close()}catch{}server?.close();process.exit(1)});
