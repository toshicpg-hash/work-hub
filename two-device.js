/* v1.50.218 2台で使う（スマホとPC）：2台の記録を合わせる部分だけ。通信も端末の保存もしない。
   base＝前回この端末が合わせたときの中身、local＝この端末の今、remote＝控えファイルの今。
   1件ずつ・1項目ずつ「前回から変わった方」を残す。両方で同じ項目を違う値に直したときだけ、この端末の値を残して知らせる */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WorkHubTwoDevice=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const FORMAT='workhub-two-device-v1',KINDS=['cases','receipts','todos'];
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function canonical(v){if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(object(v))return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';return v===undefined?'null':JSON.stringify(v);}
const same=(a,b)=>canonical(a)===canonical(b);
function fail(code,message){const e=new Error(message);e.code=code;throw e;}
/* 控えファイルに入れるもの：案件・立替・手入力のToDo・番号。タスクリクエスト（指示・指示箱）は記録シートから読むので入れない */
/* v1.50.229 領収書の設定のうち、2台でそろえるもの：「法人カードを使う」・精算日・提出先 */
const RSET_CO=['CP','CPY','AT'];
function rcptSetOf(s){const o={useCard:s.useCard===true,payDays:{},to:{}};for(const co of RSET_CO){if(object(s.payDays)&&s.payDays[co]!==undefined)o.payDays[co]=Number(s.payDays[co]);if(object(s.to)&&s.to[co]!==undefined)o.to[co]=String(s.to[co]??'');}return o;}
/* 初期値（index.html の RSET_DEFAULTS と同じ） */
const RSET_DEF={useCard:false,payDays:{CP:4,CPY:2,AT:-1},to:{CP:'',CPY:'',AT:''}};
const RSET_LABEL={useCard:'法人カードを使う',payDays:'精算日',to:'提出先'};
function pack(db){
  if(!object(db)||!Array.isArray(db.cases)||!Array.isArray(db.receipts)||!Array.isArray(db.todos))fail('FORMAT','端末の記録の形を確かめられません。');
  const s=object(db.settings)&&object(db.settings.rcpt)?db.settings.rcpt:{};
  return {format:FORMAT,cases:clone(db.cases),receipts:clone(db.receipts),todos:clone(db.todos.filter(t=>object(t)&&!t.order)),seq:Number(db.seq)||0,rseq:Number(db.rseq)||0,noSeq:clone(object(s.noSeq)?s.noSeq:{}),cards:clone((Array.isArray(s.cards)?s.cards:[]).filter(k=>object(k)&&typeof k.id==='string'&&k.id)),rcptSet:rcptSetOf(s)};
}
function check(data,label){
  if(!object(data)||data.format!==FORMAT||KINDS.some(k=>!Array.isArray(data[k])))fail('FORMAT',label+'の形が違います。');
  for(const k of KINDS){const ids=new Set();for(const x of data[k]){if(!object(x)||typeof x.id!=='string'||!x.id)fail('FORMAT',label+'に番号のない記録があります。');if(ids.has(x.id))fail('DUPLICATE',label+'に同じ番号の記録が2つあります（'+x.id+'）。');ids.add(x.id);}}
  if(data.cards!==undefined){if(!Array.isArray(data.cards))fail('FORMAT',label+'の法人カードの形が違います。');const ids=new Set();for(const k of data.cards){if(!object(k)||typeof k.id!=='string'||!k.id||ids.has(k.id))fail('FORMAT',label+'の法人カードの番号を確かめられません。');ids.add(k.id);}}
  return data;
}
/* 配列（入金・記録の履歴・写真など）：両方で足したものは両方残し、どちらかで消したもの（前回はあった）は消す */
function mergeList(b,l,r){
  const key=canonical,bk=new Set((Array.isArray(b)?b:[]).map(key)),lk=new Set(l.map(key)),rk=new Set(r.map(key));
  const keep=x=>{const k=key(x);return !(bk.has(k)&&(!lk.has(k)||!rk.has(k)))};
  const out=[],seen=new Set();for(const x of l.concat(r)){const k=key(x);if(seen.has(k)||!keep(x))continue;seen.add(k);out.push(clone(x));}
  return out;
}
const TRUE_WINS=['done','cancelled'];
function mergeFields(b,l,r,path,conflicts){
  const out={},keys=new Set([...Object.keys(l),...Object.keys(r)]);
  for(const k of keys){
    const lv=l[k],rv=r[k],bv=object(b)?b[k]:undefined;
    if(same(lv,rv)){if(lv!==undefined)out[k]=clone(lv);continue;}
    if(Array.isArray(lv)&&Array.isArray(rv)){out[k]=mergeList(bv,lv,rv);continue;}
    if(object(lv)&&object(rv)){out[k]=mergeFields(object(bv)?bv:{},lv,rv,path.concat(k),conflicts);continue;}
    if(b!==null&&same(lv,bv)){if(rv!==undefined)out[k]=clone(rv);continue;}
    if(b!==null&&same(rv,bv)){if(lv!==undefined)out[k]=clone(lv);continue;}
    if(TRUE_WINS.includes(k)&&(lv===true||rv===true)){out[k]=true;continue;}
    conflicts.push({path:path.concat(k),local:clone(lv),remote:clone(rv)});
    if(lv!==undefined)out[k]=clone(lv);
  }
  /* 完了・取り消しは「した」方を残す。そのときの日時などは、した方の値を使う */
  for(const k of TRUE_WINS){if(out[k]!==true)continue;const src=l[k]===true?l:r;for(const f of Object.keys(src))if(/^(done|cancel|completed)/i.test(f)&&f!==k&&out[f]===undefined)out[f]=clone(src[f]);}
  return out;
}
const numParts=id=>{const m=String(id).match(/^(.*?)(\d+)$/);return m?{pre:m[1],n:Number(m[2]),w:m[2].length}:null};
function freeId(id,taken){
  const p=numParts(id);
  if(!p){let i=2;while(taken.has(id+'-'+i))i++;return id+'-'+i;}
  let n=Math.max(p.n,...[...taken].map(numParts).filter(q=>q&&q.pre===p.pre).map(q=>q.n))+1;
  while(taken.has(p.pre+String(n).padStart(p.w,'0')))n++;
  return p.pre+String(n).padStart(p.w,'0');
}
/* base が null のとき（はじめて合わせる）は、どちらかにしかない記録は消さずに両方残す */
function merge(base,local,remote){
  check(local,'この端末の記録');check(remote,'控えファイル');if(base!==null)check(base,'前回の記録');
  const conflicts=[],renamed=[],kept=[],dropped=[],out={format:FORMAT};
  const localData=clone(local);
  /* 同じ番号で別の記録（2台で同じ番号を使った）：この端末の分を空いている番号に付け替える。立替・ToDoの「どの案件か」も付け替える */
  for(const kind of KINDS){
    const bm=new Map((base?base[kind]:[]).map(x=>[x.id,x])),rm=new Map(remote[kind].map(x=>[x.id,x]));
    const taken=new Set([...localData[kind],...remote[kind]].map(x=>x.id));
    for(const x of localData[kind]){
      if(bm.has(x.id)||!rm.has(x.id)||same(x,rm.get(x.id)))continue;
      /* 受け付けた日時（立替は作った日時）が違えば別の記録。同じなら、同じ記録を2台で直したものとして項目ごとに合わせる */
      const y=rm.get(x.id),bl=x.receivedAt||x.createdAt,br=y.receivedAt||y.createdAt;if(!(bl&&br&&bl!==br))continue;
      const old=x.id,nu=freeId(old,taken);taken.add(nu);x.id=nu;renamed.push({kind,from:old,to:nu});
      if(kind==='cases')for(const k of ['receipts','todos'])for(const y of localData[k])if(y.caseId===old)y.caseId=nu;
    }
  }
  for(const kind of KINDS){
    const bm=new Map((base?base[kind]:[]).map(x=>[x.id,x])),lm=new Map(localData[kind].map(x=>[x.id,x])),rm=new Map(remote[kind].map(x=>[x.id,x]));
    const ids=[...new Set([...lm.keys(),...rm.keys()])],list=[];
    for(const id of ids){
      const b=bm.has(id)?bm.get(id):null,l=lm.get(id),r=rm.get(id);
      if(l&&r){list.push(mergeFields(base===null?null:b||{},l,r,[kind,id],conflicts));continue;}
      const one=l||r,other=l?'remote':'local';
      if(b&&base!==null){
        if(same(one,b)){dropped.push({kind,id,by:other});continue;}
        kept.push({kind,id,why:'消された記録が、もう1台で直されていたので残しました'});
      }
      list.push(clone(one));
    }
    out[kind]=list;
  }
  /* v1.50.228 法人カードの登録（名前・会社・締め日。カード番号は持たない）も2台で合わせる。前の控えにカードがない（古い版）ときは、はじめて合わせるのと同じく両方残す。
     どこかの領収書が使っているカードは、片方で消されていても残す */
  {const bc=base&&Array.isArray(base.cards)?base.cards:null,lc=Array.isArray(local.cards)?local.cards:[],rc=Array.isArray(remote.cards)?remote.cards:[];
   const bm=new Map((bc||[]).map(x=>[x.id,x])),lm=new Map(lc.map(x=>[x.id,x])),rm=new Map(rc.map(x=>[x.id,x])),used=new Set(out.receipts.map(r=>r.cardId).filter(Boolean)),list=[];
   for(const id of new Set([...lm.keys(),...rm.keys()])){
     const b=bm.has(id)?bm.get(id):null,l=lm.get(id),r=rm.get(id);
     if(l&&r){list.push(mergeFields(bc===null?null:b||{},l,r,['cards',id],conflicts));continue;}
     const one=l||r;
     if(b&&bc!==null&&same(one,b)&&!used.has(id)){dropped.push({kind:'cards',id,by:l?'remote':'local'});continue;}
     if(b&&bc!==null)kept.push({kind:'cards',id,why:used.has(id)?'消されたカードに、もう1台の領収書があるので残しました':'消されたカードが、もう1台で直されていたので残しました'});
     list.push(clone(one));
   }
   out.cards=list;}
  /* v1.50.229 領収書の設定：項目ごとに「前回から変わった方」を残す。前の控えに設定がない（古い版）ときは、「法人カードを使う」はどちらかがオンならオン、
     初期値（RSET_DEF）を前回の値とみなし、変えた方を残す（両方とも初期値から変えていて違うときは、この端末の値を残して知らせる）。カードが登録されていれば、オンにする */
  {const ls=object(local.rcptSet)?local.rcptSet:null,rs=object(remote.rcptSet)?remote.rcptSet:null,bs=base&&object(base.rcptSet)?base.rcptSet:null;
   if(ls||rs){let v;
     if(ls&&rs){const before=conflicts.length;v=mergeFields(bs||RSET_DEF,ls,rs,['rcptSet'],conflicts);
       for(const c of conflicts.slice(before)){const k=c.path[1];c.path=['設定','領収書の設定',RSET_LABEL[k]+(c.path[2]?'（'+c.path[2]+'）':'')];}}
     else v=clone(ls||rs);
     if(out.cards.length)v.useCard=true;
     out.rcptSet=v;}}
  const maxNum=(xs,re)=>Math.max(0,...xs.filter(x=>re.test(x.id)).map(x=>numParts(x.id).n));
  out.seq=Math.max(Number(local.seq)||0,Number(remote.seq)||0,maxNum(out.cases,/^(U|[A-Z]{2,3})-\d+$/));
  out.rseq=Math.max(Number(local.rseq)||0,Number(remote.rseq)||0,maxNum(out.receipts,/^R-\d+$/));
  out.noSeq={};for(const s of [remote.noSeq,local.noSeq])for(const [k,v] of Object.entries(object(s)?s:{}))out.noSeq[k]=Math.max(out.noSeq[k]||0,Number(v)||0);
  check(out,'合わせた記録');
  return {data:out,conflicts,renamed,kept,dropped};
}
/* 合わせた中身を端末の記録に戻す。タスクリクエスト・設定など、控えファイルに入れないものはこの端末のまま */
function apply(db,data){
  check(data,'合わせた記録');
  const next=clone(db);next.cases=clone(data.cases);next.receipts=clone(data.receipts);
  if(Array.isArray(data.cards)&&object(next.settings)&&object(next.settings.rcpt))next.settings.rcpt.cards=clone(data.cards);
  if(object(data.rcptSet)&&object(next.settings)&&object(next.settings.rcpt)){const n=next.settings.rcpt,v=data.rcptSet;
    if(typeof v.useCard==='boolean')n.useCard=v.useCard;
    for(const k of ['payDays','to'])if(object(v[k])){n[k]=object(n[k])?n[k]:{};for(const co of RSET_CO)if(v[k][co]!==undefined)n[k][co]=k==='payDays'?Number(v[k][co]):String(v[k][co]);}}
  next.todos=clone(data.todos).concat(clone((db.todos||[]).filter(t=>object(t)&&t.order)));
  next.seq=Math.max(Number(db.seq)||0,data.seq);next.rseq=Math.max(Number(db.rseq)||0,data.rseq);
  if(object(next.settings)&&object(next.settings.rcpt)){const n=next.settings.rcpt.noSeq=object(next.settings.rcpt.noSeq)?next.settings.rcpt.noSeq:{};for(const [k,v] of Object.entries(data.noSeq||{}))n[k]=Math.max(Number(n[k])||0,v);}
  return next;
}
const counts=data=>({cases:data.cases.length,receipts:data.receipts.length,todos:data.todos.length});
return {FORMAT,pack,check,merge,apply,counts,canonical,same};
});
