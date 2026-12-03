#!/usr/bin/env node
/* 社長の端末がなくても、正規氏名の変更を HUB と同じ順番・同じ中身で行うための道具（v1.50.173 時点の adminNameSave と同じ）。
   この道具はシートを読み書きしない。読むのも書くのも、運営企画室がシートの道具で行う。道具は「次に足す1行」と「確かめ」だけを出す。
   使い方：
     node scripts/admin-name.cjs next  state.json   … 次に足す行（または「終わり」）を出す。初めてのときは変更IDを決めて state.json に残す
     node scripts/admin-name.cjs check state.json   … 3つのファイルの履歴を確かめ、新しい名前になったかを出す
   state.json：
     { "sheetId": 本人の記録シートID, "newName": "名字 名前",
       "staff": 社員一覧「社員」タブの値（見出し行つき・2次元の配列）,
       "history": { "list": 社員一覧の「社員氏名履歴」, "record": 本人の記録シートの「社員氏名履歴」, "view": 見る人用一覧の「社員氏名履歴」 }（どれも見出し行つき。タブがなければ []）,
       "change": （道具が書く。手で書かない） }
   守ること：書く前に社長のOK（前と後を見せる）。1行足すたびに、そのファイルの履歴を読み直して state.json を直し、もう一度 next を走らせる。 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const N=require(path.join(__dirname,'..','staff-names.js'));
const COLS=['変更ID','段階','記録JSON'];
function rowsOf(table,where){
  if(!Array.isArray(table)||!table.length)return [];
  if(JSON.stringify(table[0])!==JSON.stringify(COLS))throw Error(where+'：社員氏名履歴の見出しが違います。止めました。');
  return N.parse(table.slice(1).filter(r=>r&&r.length).map(r=>{let x;try{x=JSON.parse(r[2])}catch(_){throw Error(where+'：社員氏名履歴を読めません。止めました。')}if(x.id!==r[0]||x.state!==r[1])throw Error(where+'：社員氏名履歴の行が合いません。止めました。');return x}));
}
function staffOf(table){
  if(!Array.isArray(table)||table.length<2)throw Error('社員一覧の「社員」タブが空です。');
  const h=table[0].map(String),ix=k=>h.indexOf(k);
  for(const k of ['氏名','シートID','状態'])if(ix(k)<0)throw Error('社員一覧の見出しに「'+k+'」がありません。');
  return table.slice(1).filter(r=>r&&r[ix('シートID')]).map(r=>({name:String(r[ix('氏名')]),sheetId:String(r[ix('シートID')]),removed:r[ix('状態')]==='共有を外した'}));
}
function load(file){const s=JSON.parse(fs.readFileSync(file,'utf8'));if(!s.sheetId||!s.newName)throw Error('sheetId と newName を入れてください。');return s}
/* HUB の adminNameSave と同じ考えで、使う変更（intent）を決める */
function decide(s,list){
  const staff=N.overlay(staffOf(s.staff),list),p=staff.find(x=>x.sheetId===s.sheetId&&!x.removed);
  if(!p)throw Error('変更できる社員が見つかりません（シートID・状態を確かめてください）。');
  const pend=N.pending(list,s.sheetId);if(pend.length>1)throw Error('未確認の氏名変更が複数あります。個別に確かめてください。');
  const want=N.clean(s.newName);let change=pend[0];
  if(change&&want!==change.after)throw Error('未確認の変更「'+change.after+'」が先にあります。先にそれを確かめてください。');
  if(!change&&want===N.clean(p.name)){const last=N.chain(list,s.sheetId).at(-1);if(last)change=list.find(x=>x.id===last.id&&x.state==='intent');}
  if(!change&&s.change&&s.change.sheetId===s.sheetId&&s.change.after===want)change=s.change; /* 決めたが、まだ1行も書いていない */
  if(!change)change=N.change(p,want,crypto.randomUUID(),new Date().toISOString());
  return {p,change};
}
function steps(change){const conf={...change,state:'confirmed'},row=r=>[r.id,r.state,JSON.stringify(r)];
  return [['list',change],['record',change],['record',conf],['view',change],['view',conf],['list',conf]].map(([f,r])=>({file:f,record:r,row:row(r)}));}
const has=(rows,r)=>{const e=rows.find(x=>x.id===r.id&&x.state===r.state);if(e&&JSON.stringify(e)!==JSON.stringify(r))throw Error('同じ変更IDに別の内容があります。止めました。');return !!e};
const NAMES={list:'社員一覧',record:'本人の記録シート',view:'見る人用一覧'};
function next(file){
  const s=load(file),H={list:rowsOf(s.history.list,NAMES.list),record:rowsOf(s.history.record,NAMES.record),view:rowsOf(s.history.view,NAMES.view)};
  const {p,change}=decide(s,H.list);if(!s.change||s.change.id!==change.id){s.change=change;fs.writeFileSync(file,JSON.stringify(s,null,1))}
  const all=steps(change);let done=0;for(const st of all){if(has(H[st.file],st.record))done++;else break}
  for(const st of all.slice(done))if(has(H[st.file],st.record))throw Error(NAMES[st.file]+'に順番を飛ばした行があります。止めました。');
  const out={before:p.name,after:change.after,changeId:change.id,done,total:all.length};
  if(done===all.length)out.next=null;else{const f=all[done].file;out.next={file:NAMES[f],tab:'社員氏名履歴',row:all[done].row,headerIfEmpty:(s.history[f]||[]).length?null:COLS};}
  return out;
}
function check(file){
  const s=load(file),H={list:rowsOf(s.history.list,NAMES.list),record:rowsOf(s.history.record,NAMES.record),view:rowsOf(s.history.view,NAMES.view)};
  const staff=N.overlay(staffOf(s.staff),H.list),p=staff.find(x=>x.sheetId===s.sheetId),want=N.clean(s.newName);
  const res={社員一覧の名前:p?p.name:null,新しい名前になった:!!p&&p.name===want,未確認:N.pending(H.list,s.sheetId).length};
  for(const f of ['record','view']){const v=N.overlay([{name:'',sheetId:s.sheetId}],H[f])[0];res[NAMES[f]]=v.name||null}
  res.全部そろった=res.新しい名前になった&&res.未確認===0&&res[NAMES.record]===want&&res[NAMES.view]===want;
  return res;
}
if(require.main===module){
  const [cmd,file]=process.argv.slice(2);
  try{const r=cmd==='next'?next(file):cmd==='check'?check(file):(()=>{throw Error('使い方：admin-name.cjs next|check state.json')})();console.log(JSON.stringify(r,null,1))}
  catch(e){console.error('止めました：'+e.message);process.exitCode=1}
}
module.exports={next,check,steps};
