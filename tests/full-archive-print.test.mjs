import test from 'node:test';
import assert from 'node:assert/strict';
import {collectCompleteArchive,assertArchivePage,MAX_ARCHIVE_PRINT_ROWS} from '../src/lib/complete-case-archive.mjs';
import {activatePrintArea} from '../src/lib/print-scope.mjs';

const mk=(i)=>({id:'case-'+i,status:'已结案',closed_at:'2026-11-20T08:00:00Z'});
function loader(count,mutate=()=>{}){
 const rows=Array.from({length:count},(_,i)=>mk(i+1));
 const calls=[];
 return {calls,fn:async ({page,pageSize,kind,from,to})=>{
  calls.push({page,pageSize,kind,from,to});
  const result={items:rows.slice((page-1)*pageSize,page*pageSize),count,page,pageSize};
  mutate(result);
  return result;
 }};
}
test('cross-page print fully loads and verifies 45 results with no missing or duplicate IDs',async()=>{
 const {calls,fn}=loader(45);
 const result=await collectCompleteArchive(fn,{kind:'家校沟通',from:'2026-11-01',to:'2026-11-30'});
 assert.equal(result.count,45);
 assert.equal(result.items.length,45);
 assert.equal(result.pageCount,3);
 // The second read detects concurrent edits without pretending to hold a database snapshot.
 assert.deepEqual(calls.map(x=>x.page),[1,2,3,1,2,3]);
 assert.ok(calls.every(x=>x.kind==='家校沟通'&&x.from==='2026-11-01'&&x.to==='2026-11-30'));
 assert.equal(result.limit,MAX_ARCHIVE_PRINT_ROWS);
});
test('cross-page print rejects >300 results instead of silently truncating',async()=>{
 const {fn,calls}=loader(301);
 await assert.rejects(()=>collectCompleteArchive(fn,{kind:'全部'}),/超过安全打印上限300条/);
 assert.deepEqual(calls.map(x=>x.page),[1]);
});
test('cross-page print catches missing page, changing count, repeated case ID and non-closed rows',async()=>{
 const missing=loader(23,r=>{if(r.page===2)r.items.pop()});
 await assert.rejects(()=>collectCompleteArchive(missing.fn,{}),/不完整/);
 const drifting=loader(45,r=>{if(r.page===2)r.count=46});
 await assert.rejects(()=>collectCompleteArchive(drifting.fn,{}),/总数发生变化/);
 const dup=loader(40,r=>{if(r.page===2)r.items[0].id='case-1'});
 await assert.rejects(()=>collectCompleteArchive(dup.fn,{}),/重复/);
 const reopened=loader(20,r=>{r.items[0].status='处理中'});
 await assert.rejects(()=>collectCompleteArchive(reopened.fn,{}),/不符合结案条件/);
 assert.throws(()=>assertArchivePage({items:[],count:null,page:1,pageSize:20},{page:1,pageSize:20}));
});
test('empty complete archive is truly empty; malformed print options rejected',async()=>{
 const {fn}=loader(0);
 const result=await collectCompleteArchive(fn,{kind:'全部'});
 assert.equal(result.count,0);assert.equal(result.items.length,0);assert.equal(result.pageCount,0);
 await assert.rejects(()=>collectCompleteArchive(fn,{}, {pageSize:100}));
});
function fakeDocument(){
 const elements=new Map();
 const listeners=new Map();
 const cls=(initial=[])=>{
  const data=new Set(initial);
  return {contains:x=>data.has(x),add:x=>data.add(x),remove:x=>data.delete(x)};
 };
 const chosen={id:'print-student-growth',classList:cls(['print-document'])};
 const previous={id:'print-monthly-case',classList:cls(['print-document','print-active'])};
 elements.set(chosen.id,chosen);elements.set(previous.id,previous);
 const view={
  addEventListener(k,cb){listeners.set(k,cb)},
  removeEventListener(k){listeners.delete(k)},
  print(){view.times++},times:0
 };
 const doc={defaultView:view,getElementById:id=>elements.get(id),
  querySelectorAll:()=>[chosen,previous].filter(x=>x.classList.contains('print-active'))};
 return {doc,view,listeners,chosen,previous};
}
test('only explicitly requested report becomes printable, and afterprint cleans up',()=>{
 const {doc,view,chosen,previous,listeners}=fakeDocument();
 const cleanup=activatePrintArea('print-student-growth',doc);
 assert.equal(view.times,1);
 assert.equal(chosen.classList.contains('print-active'),true);
 assert.equal(previous.classList.contains('print-active'),false);
 listeners.get('afterprint')();
 assert.equal(chosen.classList.contains('print-active'),false);
 cleanup();
});
test('bad/missing print sheets refuse action rather than printing unrelated app',()=>{
 const f=fakeDocument();
 assert.throws(()=>activatePrintArea('print-unsafe-id',f.doc),/尚未完整生成/);
 assert.throws(()=>activatePrintArea('wrong',f.doc),/打印目标无效/);
 assert.equal(f.view.times,0);
});
