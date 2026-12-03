/* 社長の端末なしで正規氏名を変える道具（scripts/admin-name.cjs）。架空のデータだけ。シートは読み書きしない */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const T=require('../scripts/admin-name.cjs'),N=require('../staff-names.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'admin-name-')),file=path.join(dir,'state.json');
const STAFF=[['氏名','Gmail','シートID','シートのリンク','状態'],['例田一郎','a@example.com','sheetA','','共有中'],['見本 花子','b@example.com','sheetB','','共有中']];
const COLS=['変更ID','段階','記録JSON'];
const write=s=>fs.writeFileSync(file,JSON.stringify(s));
const read=()=>JSON.parse(fs.readFileSync(file,'utf8'));
let n=0;const ok=(name,fn)=>{fn();n++;console.log('PASS',name)};
/* 道具の「次の1行」を、運営企画室がシートに足したつもりで足していく */
function run(s){const seen=[];for(let i=0;i<10;i++){write(s);const r=T.next(file);s=read();if(!r.next)return {s,seen,r};const key={'社員一覧':'list','本人の記録シート':'record','見る人用一覧':'view'}[r.next.file];
  if(r.next.headerIfEmpty)s.history[key]=[r.next.headerIfEmpty];s.history[key].push(r.next.row);seen.push(key+':'+r.next.row[1])}throw Error('終わらない')}
ok('前と後を出し、HUBと同じ順番（社員一覧intent→本人intent・confirmed→見る人用一覧intent・confirmed→社員一覧confirmed）で6行',()=>{
  write({sheetId:'sheetA',newName:'例田 一郎',staff:STAFF,history:{list:[],record:[],view:[]}});
  const first=T.next(file);assert.equal(first.before,'例田一郎');assert.equal(first.after,'例田 一郎');assert.deepEqual(first.next.headerIfEmpty,COLS);
  const {s,seen,r}=run(read());
  assert.deepEqual(seen,['list:intent','record:intent','record:confirmed','view:intent','view:confirmed','list:confirmed']);
  assert.equal(r.done,6);assert.equal(r.changeId,first.changeId,'the change id is kept between runs');
  const c=T.check(file);assert.equal(c.全部そろった,true);assert.equal(c.社員一覧の名前,'例田 一郎');
  /* HUBの読み方（CPGNames.overlay）でも新しい名前。登録名（鍵）は前のまま */
  const rows=s.history.list.slice(1).map(x=>JSON.parse(x[2]));const o=N.overlay([{name:'例田一郎',sheetId:'sheetA'}],rows)[0];assert.equal(o.name,'例田 一郎');assert.equal(o.nameKey,'例田一郎');
});
ok('途中で止まったら（社員一覧にintentだけ）、同じ変更の続きから。別の名前を頼むと止める',()=>{
  let s={sheetId:'sheetB',newName:'見本 華子',staff:STAFF,history:{list:[],record:[],view:[]}};write(s);
  const r1=T.next(file);s=read();s.history.list=[COLS,r1.next.row];write(s);
  const r2=T.next(file);assert.equal(r2.changeId,r1.changeId);assert.equal(r2.done,1);assert.equal(r2.next.file,'本人の記録シート');
  s=read();s.newName='見本 はなこ';write(s);assert.throws(()=>T.next(file),/未確認の変更「見本 華子」/);
});
ok('同じ変更IDで中身が違う行があれば止める。見出しが違えば止める。名前が変わらなければ止める',()=>{
  let s={sheetId:'sheetB',newName:'見本 華子',staff:STAFF,history:{list:[],record:[],view:[]}};write(s);
  const r=T.next(file);s=read();const bad=JSON.parse(r.next.row[2]);bad.after='別人';s.history.list=[COLS,[bad.id,'intent',JSON.stringify(bad)]];s.change=null;write(s);
  assert.throws(()=>T.next(file),/未確認の変更「別人」/);
  write({sheetId:'sheetB',newName:'見本 華子',staff:STAFF,history:{list:[['ID','段階','中身']],record:[],view:[]}});assert.throws(()=>T.next(file),/見出しが違います/);
  write({sheetId:'sheetB',newName:'見本  花子',staff:STAFF,history:{list:[],record:[],view:[]}});assert.throws(()=>T.next(file),/変わっていません/);
});
ok('すでに全部そろっていれば「終わり」（もう書かない）',()=>{
  const {s}=run({sheetId:'sheetA',newName:'例田 一郎',staff:STAFF,history:{list:[],record:[],view:[]}});write(s);
  const r=T.next(file);assert.equal(r.next,null);assert.equal(r.done,6);
});
fs.rmSync(dir,{recursive:true,force:true});console.log('ALL PASS',n);
