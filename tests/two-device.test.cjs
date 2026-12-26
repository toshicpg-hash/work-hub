'use strict';
/* 2台で使う：合わせる部分の単体テスト（データはすべて架空） */
const test=require('node:test'),assert=require('node:assert/strict'),T=require('../two-device.js');
const C=(id,extra)=>({id,type:'genjo',stage:'uketsuke',property:'見本ハイツ（架空）',room:'101',client:'見本不動産（架空）',tantou:'担当A',receivedAt:'2026-12-01T01:00:00.000Z',note:'',payments:[],payLog:[],...extra});
const R=(id,extra)=>({id,date:'2026-12-01',payee:'見本商店（架空）',amount:1000,photos:[],drive:{},status:'未提出',createdAt:'2026-12-01T02:00:00.000Z',...extra});
const D=(id,extra)=>({id,title:'見本の確認（架空）',due:'2026-12-25',tantou:'担当A',done:false,...extra});
const db=(o={})=>({schemaVersion:2,seq:o.seq??3,rseq:o.rseq??2,settings:{data:{sheetId:'synthetic-sheet'},rcpt:{name:'担当A',noSeq:o.noSeq||{}}},cases:o.cases||[C('CP-0001'),C('CP-0002'),C('CP-0003')],receipts:o.receipts||[R('R-0001'),R('R-0002')],todos:o.todos||[D('T1'),{id:'o1',order:true,title:'見本のリクエスト（架空）'}]});
const P=o=>T.pack(db(o));
const ids=xs=>xs.map(x=>x.id).sort();

test('pack keeps cases, receipts, hand-made ToDos and numbers, never task requests',()=>{
  const p=P({noSeq:{'CP-20261201-':2}});
  assert.equal(p.format,T.FORMAT);assert.deepEqual(ids(p.todos),['T1']);assert.equal(p.seq,3);assert.equal(p.rseq,2);assert.deepEqual(p.noSeq,{'CP-20261201-':2});
});
test('new records on each device are both kept',()=>{
  const base=P(),l=P(),r=P();l.cases.push(C('CP-0004',{receivedAt:'2026-12-02T00:00:00.000Z'}));r.receipts.push(R('R-0003'));r.todos.push(D('T2'));
  const m=T.merge(base,l,r);
  assert.deepEqual(ids(m.data.cases),['CP-0001','CP-0002','CP-0003','CP-0004']);assert.deepEqual(ids(m.data.receipts),['R-0001','R-0002','R-0003']);assert.deepEqual(ids(m.data.todos),['T1','T2']);
  assert.equal(m.conflicts.length,0);assert.equal(m.data.seq,4);assert.equal(m.data.rseq,3);
});
test('different fields edited on each device are both kept',()=>{
  const base=P(),l=P(),r=P();l.cases[0].note='スマホで書いたメモ';r.cases[0].stage='mitsumori';r.cases[0].estAmount=50000;
  const m=T.merge(base,l,r),c=m.data.cases.find(x=>x.id==='CP-0001');
  assert.equal(c.note,'スマホで書いたメモ');assert.equal(c.stage,'mitsumori');assert.equal(c.estAmount,50000);assert.equal(m.conflicts.length,0);
});
test('same field changed differently: this device wins and it is reported',()=>{
  const base=P(),l=P(),r=P();l.cases[1].room='201';r.cases[1].room='202';
  const m=T.merge(base,l,r);
  assert.equal(m.data.cases.find(x=>x.id==='CP-0002').room,'201');
  assert.deepEqual(m.conflicts,[{path:['cases','CP-0002','room'],local:'201',remote:'202'}]);
});
test('payments added on both devices are both kept; one removed on a device is removed',()=>{
  const p1={date:'2026-12-05',amount:1000,by:'見本'},p2={date:'2026-12-06',amount:2000,by:'見本'},p3={date:'2026-12-07',amount:3000,by:'見本'};
  const base=P({cases:[C('CP-0001',{payments:[p1]})]}),l=P({cases:[C('CP-0001',{payments:[p1,p2]})]}),r=P({cases:[C('CP-0001',{payments:[p3]})]});
  const m=T.merge(base,l,r);
  assert.deepEqual(m.data.cases[0].payments,[p2,p3]);
});
test('done or cancelled on either device stays done, with its time',()=>{
  const base=P(),l=P(),r=P();r.todos[0].done=true;r.todos[0].doneAt='2026-12-10T03:00:00.000Z';l.todos[0].title='見本の確認（架空・直した）';
  const m=T.merge(base,l,r),t=m.data.todos.find(x=>x.id==='T1');
  assert.equal(t.done,true);assert.equal(t.doneAt,'2026-12-10T03:00:00.000Z');assert.equal(t.title,'見本の確認（架空・直した）');
  const b2=P(),l2=P(),r2=P();l2.todos[0].done=true;r2.todos[0].done=false;r2.todos[0].due='2026-12-31';
  const m2=T.merge(b2,l2,r2);assert.equal(m2.data.todos[0].done,true);assert.equal(m2.data.todos[0].due,'2026-12-31');
});
test('a record deleted on one device is deleted, unless the other device edited it',()=>{
  const base=P(),l=P(),r=P();l.cases=l.cases.filter(c=>c.id!=='CP-0003');r.receipts=r.receipts.filter(x=>x.id!=='R-0002');
  const m=T.merge(base,l,r);
  assert.deepEqual(ids(m.data.cases),['CP-0001','CP-0002']);assert.deepEqual(ids(m.data.receipts),['R-0001']);assert.equal(m.dropped.length,2);
  const b2=P(),l2=P(),r2=P();l2.cases=l2.cases.filter(c=>c.id!=='CP-0003');r2.cases[2].note='PCで書いたメモ';
  const m2=T.merge(b2,l2,r2);
  assert.equal(m2.data.cases.find(c=>c.id==='CP-0003').note,'PCで書いたメモ');assert.equal(m2.kept.length,1);
});
test('the same number used for two different records: this device moves to a free number, with its receipts',()=>{
  const base=P(),l=P(),r=P();
  l.cases.push(C('CP-0004',{property:'見本コーポ（架空）',receivedAt:'2026-12-03T00:00:00.000Z'}));l.receipts.push(R('R-0003',{caseId:'CP-0004',createdAt:'2026-12-03T01:00:00.000Z'}));
  r.cases.push(C('CP-0004',{property:'見本マンション（架空）',receivedAt:'2026-12-04T00:00:00.000Z'}));r.receipts.push(R('R-0003',{payee:'見本工具（架空）',createdAt:'2026-12-04T01:00:00.000Z'}));
  const m=T.merge(base,l,r);
  assert.deepEqual(m.renamed,[{kind:'cases',from:'CP-0004',to:'CP-0005'},{kind:'receipts',from:'R-0003',to:'R-0004'}]);
  assert.equal(m.data.cases.find(c=>c.id==='CP-0004').property,'見本マンション（架空）');assert.equal(m.data.cases.find(c=>c.id==='CP-0005').property,'見本コーポ（架空）');
  assert.equal(m.data.receipts.find(x=>x.id==='R-0004').caseId,'CP-0005');assert.equal(m.data.seq,5);assert.equal(m.data.rseq,4);
});
test('first time (no base): nothing is deleted and the same record is merged, not doubled',()=>{
  const l=P(),r=P();l.cases=l.cases.slice(0,2);r.receipts=r.receipts.slice(0,1);l.cases[0].note='スマホのメモ';r.cases[0].note='PCのメモ';r.cases[1].stage='mitsumori';
  const m=T.merge(null,l,r);
  assert.deepEqual(ids(m.data.cases),['CP-0001','CP-0002','CP-0003']);assert.deepEqual(ids(m.data.receipts),['R-0001','R-0002']);
  assert.equal(m.data.cases[0].note,'スマホのメモ');assert.equal(m.renamed.length,0);assert.equal(m.conflicts.length,2);
});
test('nested objects (photo links) are merged key by key',()=>{
  const base=P(),l=P(),r=P();l.receipts[0].photos=['k1'];l.receipts[0].drive={k1:{id:'f1',link:'https://example.invalid/1'}};r.receipts[0].photos=['k2'];r.receipts[0].drive={k2:{id:'f2',link:'https://example.invalid/2'}};
  const x=T.merge(base,l,r).data.receipts[0];
  assert.deepEqual(x.photos,['k1','k2']);assert.deepEqual(Object.keys(x.drive).sort(),['k1','k2']);
});
test('numbers never go backwards and receipt-claim numbers take the larger count',()=>{
  const l=P({seq:9,rseq:1,noSeq:{'CP-20261201-':2}}),r=P({seq:4,rseq:6,noSeq:{'CP-20261201-':3,'AT-20261202-':1}});
  const d=T.merge(null,l,r).data;
  assert.equal(d.seq,9);assert.equal(d.rseq,6);assert.deepEqual(d.noSeq,{'CP-20261201-':3,'AT-20261202-':1});
});
test('apply keeps task requests and settings of this device and never lowers numbers',()=>{
  const d0=db({seq:12,noSeq:{'CP-20261201-':5}}),r=P();r.cases.push(C('CP-0004',{receivedAt:'2026-12-09T00:00:00.000Z'}));
  const m=T.merge(T.pack(d0),T.pack(d0),r),n=T.apply(d0,m.data);
  assert.deepEqual(ids(n.todos),['T1','o1']);assert.equal(n.settings.data.sheetId,'synthetic-sheet');assert.equal(n.seq,12);assert.equal(n.settings.rcpt.noSeq['CP-20261201-'],5);
  assert.ok(n.cases.some(c=>c.id==='CP-0004'));assert.equal(d0.cases.length,3);
});
test('broken input stops without guessing',()=>{
  const good=P();
  assert.throws(()=>T.merge(null,good,{format:'other',cases:[],receipts:[],todos:[]}),{code:'FORMAT'});
  const dup=P();dup.cases.push(C('CP-0001'));assert.throws(()=>T.merge(null,good,dup),{code:'DUPLICATE'});
  assert.throws(()=>T.pack({cases:[]}),{code:'FORMAT'});
});
test('merging is stable: merging the result again changes nothing',()=>{
  const base=P(),l=P(),r=P();l.cases[0].note='メモ';r.receipts.push(R('R-0003'));
  const m=T.merge(base,l,r),again=T.merge(m.data,m.data,m.data);
  assert.ok(T.same(m.data,again.data));assert.equal(again.conflicts.length,0);
});
/* v1.50.228 法人カードの登録（名前・会社・締め日だけ）も2台で合わせる */
const K=(id,extra)=>({id,company:'CP',name:'見本カード（架空）',closeDay:0,...extra});
const PK=(cards,o={})=>{const d=db(o);d.settings.rcpt.cards=cards;return T.pack(d)};
test('cards: a card registered on the phone appears on the PC, and apply puts it in the settings',()=>{
  const base=PK([]),l=PK([]),r=PK([K('Kphone')]);
  const m=T.merge(base,l,r);assert.deepEqual(ids(m.data.cards),['Kphone']);
  const next=T.apply(db(),m.data);assert.deepEqual(next.settings.rcpt.cards.map(k=>k.id),['Kphone']);
});
test('cards: a card deleted on one device is dropped, but kept when a receipt on the other device uses it',()=>{
  const base=PK([K('K1'),K('K2')]),l=PK([K('K2')]),r=PK([K('K1'),K('K2')]);
  assert.deepEqual(ids(T.merge(base,l,r).data.cards),['K2']);
  const r2=PK([K('K1'),K('K2')],{receipts:[R('R-0001'),R('R-0002'),R('R-0009',{method:'法人カード',cardId:'K1',createdAt:'2026-12-03T00:00:00.000Z'})]});
  const m=T.merge(base,l,r2);assert.deepEqual(ids(m.data.cards),['K1','K2']);assert.ok(m.kept.some(x=>x.kind==='cards'&&x.id==='K1'));
});
test('cards: an older backup without cards keeps this device cards; edits on each side are merged',()=>{
  const old=P(),l=PK([K('K1')]);delete old.cards;
  assert.deepEqual(ids(T.merge(null,l,old).data.cards),['K1']);
  const base=PK([K('K1')]),a=PK([K('K1',{name:'見本カード2（架空）'})]),b=PK([K('K1',{closeDay:15})]);
  const k=T.merge(base,a,b).data.cards[0];assert.equal(k.name,'見本カード2（架空）');assert.equal(k.closeDay,15);
});
test('cards: a broken card list is refused',()=>{
  const l=PK([K('K1'),K('K1')]);assert.throws(()=>T.merge(null,l,P()),/法人カード/);
});
/* v1.50.229 領収書の設定（「法人カードを使う」・精算日・提出先）も2台でそろえる */
const PS=(set,cards=[])=>{const d=db();Object.assign(d.settings.rcpt,{useCard:false,payDays:{CP:4,CPY:2,AT:-1},to:{CP:'',CPY:'',AT:''}},set,{cards});return T.pack(d)};
test('receipt settings: the first time, the side changed from the defaults wins; a turned-on card switch is kept',()=>{
  const phone=PS({useCard:true,payDays:{CP:3,CPY:2,AT:-1},to:{CP:'見本 経理（架空）',CPY:'',AT:''}}),pc=PS({});
  const m=T.merge(null,pc,phone),v=m.data.rcptSet;
  assert.equal(v.useCard,true);assert.deepEqual(v.payDays,{CP:3,CPY:2,AT:-1});assert.equal(v.to.CP,'見本 経理（架空）');assert.equal(m.conflicts.length,0);
  const next=T.apply(db(),m.data);assert.equal(next.settings.rcpt.useCard,true);assert.equal(next.settings.rcpt.payDays.CP,3);assert.equal(next.settings.rcpt.to.CP,'見本 経理（架空）');
});
test('receipt settings: later changes follow the base; both changed differently keeps this device and reports it',()=>{
  const base=PS({useCard:true}),l=PS({useCard:false}),r=PS({useCard:true,payDays:{CP:4,CPY:3,AT:-1}});
  const v=T.merge(base,l,r).data.rcptSet;assert.equal(v.useCard,false);assert.equal(v.payDays.CPY,3);
  const m=T.merge(base,PS({useCard:true,payDays:{CP:1,CPY:2,AT:-1}}),PS({useCard:true,payDays:{CP:5,CPY:2,AT:-1}}));
  assert.equal(m.data.rcptSet.payDays.CP,1);assert.deepEqual(m.conflicts.map(c=>c.path),[['設定','領収書の設定','精算日（CP）']]);
});
test('receipt settings: registered cards turn the card switch on; an older backup without settings keeps this device',()=>{
  const m=T.merge(PS({}),PS({}),PS({},[K('K1')]));assert.equal(m.data.rcptSet.useCard,true);
  const old=P();delete old.rcptSet;const v=T.merge(null,PS({payDays:{CP:2,CPY:2,AT:-1}}),old).data.rcptSet;assert.equal(v.payDays.CP,2);
});
