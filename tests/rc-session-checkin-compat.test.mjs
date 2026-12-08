import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadOnlyBridge} from '../src/lib/supabase-readonly-adapter.mjs';
import {batchNonemptyIds,summarizeClassSessionCheckins,MAX_CLASS_SESSIONS} from '../src/lib/class-session-checkin-summary.mjs';

const own='10000000-0000-4000-8000-000000000001';
const classId='20000000-0000-4000-8000-000000000002';
const otherClass='20000000-0000-4000-8000-000000000003';
const alice='30000000-0000-4000-8000-000000000001';
const bob='30000000-0000-4000-8000-000000000002';
const archived='30000000-0000-4000-8000-000000000003';
const elsewhere='30000000-0000-4000-8000-000000000004';
const s1='40000000-0000-4000-8000-000000000001';
const s2='40000000-0000-4000-8000-000000000002';
const foreign='40000000-0000-4000-8000-000000000003';
const next='50000000-0000-4000-8000-000000000001';
const rows={
 classes:[{id:classId,name:'虚构测试班级',owner_id:own}],
 students:[
  {id:alice,class_id:classId,archived_at:null,student_no:'01',name:'甲'},
  {id:bob,class_id:classId,archived_at:null,student_no:'02',name:'乙'},
  {id:archived,class_id:classId,archived_at:'2026-11-01',student_no:'03',name:'丙'},
  {id:elsewhere,class_id:otherClass,archived_at:null,student_no:'04',name:'丁'}
 ],
 class_sessions:[
  {id:s1,class_id:classId,session_date:'2026-12-01',state:'已结算'},
  {id:s2,class_id:classId,session_date:'2026-12-02',state:'进行中'},
  {id:foreign,class_id:otherClass,session_date:'2026-12-01',state:'已结算'},
  {id:next,class_id:classId,session_date:'2027-01-01',state:'已结算'}
 ],
 session_attendance:[
  {id:'1',session_id:s1,student_id:alice,status:'已签到'},
  {id:'2',session_id:s1,student_id:bob,status:'已签到'},
  {id:'3',session_id:s2,student_id:alice,status:'已签到'},
  {id:'4',session_id:s2,student_id:bob,status:'未知'},
  {id:'5',session_id:s2,student_id:archived,status:'已签到'},
  {id:'6',session_id:foreign,student_id:elsewhere,status:'已签到'},
  {id:'7',session_id:next,student_id:alice,status:'已签到'}
 ]
};
function mock({notOwner=false,failTable='',nullCountTable='',overrides={}}={}){
 const calls=[];
 const tables={...rows,...overrides};
 const client={auth:{getUser:async()=>({data:{user:{id:notOwner?elsewhere:own}},error:null})},
  from(table){
   let fields='',head=false,limit=Infinity,conditions=[],requestedCount=false;
   const q={
    select(f,o={}){fields=f;head=o.head===true;requestedCount=o.count==='exact';calls.push({table,fields,head,requestedCount});return q;},
    eq(k,v){conditions.push(row=>row[k]===v);return q;},
    is(k,v){conditions.push(row=>row[k]===v);return q;},
    gte(k,v){conditions.push(row=>row[k]>=v);return q;},
    lte(k,v){conditions.push(row=>row[k]<=v);return q;},
    in(k,vals){conditions.push(row=>vals.includes(row[k]));return q;},
    order(){return q;},
    limit(n){limit=n;return q;},
    then(resolve,reject){
     const filtered=(tables[table]??[]).filter(row=>conditions.every(check=>check(row)));
     const data=head?null:filtered.slice(0,limit);
     const count=table===nullCountTable?null:requestedCount?filtered.length:null;
     const result=table===failTable?{data:null,count:null,error:new Error('RLS denied')}:{data,error:null,count};
     return Promise.resolve(result).then(resolve,reject);
    }
   };
   return q;
  }
 };
 return {client,calls};
}
test('real legacy session ledger count is disjoint from day-level attendance and scope-limited to active students',async()=>{
 const {client,calls}=mock();
 const summary=await createReadOnlyBridge(client).classSessionCheckinSummaryForOwner(classId,'2026-12-01','2026-12-31');
 assert.deepEqual([summary.sessionCount,summary.settledSessionCount,summary.ongoingSessionCount,summary.checkinCount,summary.currentRosterCount],[2,1,1,4,2]);
 assert.match(summary.limitation,/不等于学生出勤人数、旷课节数、迟到次数/);
 assert.match(summary.basis,/session_attendance/);
 assert.equal(calls.filter(x=>x.table==='session_attendance').length,1);
 assert.ok(calls.filter(x=>x.table==='session_attendance').every(x=>x.head&&x.fields==='id'&&x.requestedCount));
 assert.equal(calls.filter(x=>x.table==='attendance').length,0,'day attendance never fetched or overwritten');
});
test('forbidden owner must never query class sessions nor check-in rows',async()=>{
 const {client,calls}=mock({notOwner:true});
 await assert.rejects(createReadOnlyBridge(client).classSessionCheckinSummaryForOwner(classId,'2026-12-01','2026-12-31'),/班主任|不可见/);
 assert.equal(calls.some(x=>x.table==='session_attendance'||x.table==='class_sessions'),false);
});
test('missing or invalid time range aborts before any class read',async()=>{
 const {client,calls}=mock();
 const reader=createReadOnlyBridge(client);
 await assert.rejects(reader.classSessionCheckinSummaryForOwner(classId,'','2026-12-31'),/日期/);
 await assert.rejects(reader.classSessionCheckinSummaryForOwner(classId,'2026-12-31','2026-12-01'),/范围/);
 assert.equal(calls.length,0);
});
test('RLS failure, count missing, and truncated session list never become a fabricated zero',async()=>{
 for(const key of ['class_sessions','session_attendance']){
  const {client}=mock({failTable:key});
  await assert.rejects(createReadOnlyBridge(client).classSessionCheckinSummaryForOwner(classId,'2026-12-01','2026-12-31'),/RLS denied/);
 }
 for(const key of ['class_sessions','session_attendance']){
  const {client}=mock({nullCountTable:key});
  await assert.rejects(createReadOnlyBridge(client).classSessionCheckinSummaryForOwner(classId,'2026-12-01','2026-12-31'),/不完整|计数/);
 }
 const tooMany=Array.from({length:MAX_CLASS_SESSIONS+1},(_,i)=>({
  id:'60000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),
  class_id:classId,session_date:'2026-12-01',state:'进行中'
 }));
 const {client,calls}=mock({overrides:{class_sessions:tooMany}});
 await assert.rejects(createReadOnlyBridge(client).classSessionCheckinSummaryForOwner(classId,'2026-12-01','2026-12-31'),/上限/);
 assert.equal(calls.some(x=>x.table==='session_attendance'),false);
});
test('0 verified sessions means exactly 0 rows, without unscoped historical attendance query',async()=>{
 const {client,calls}=mock();
 const result=await createReadOnlyBridge(client).classSessionCheckinSummaryForOwner(classId,'2026-10-01','2026-10-31');
 assert.equal(result.sessionCount,0);
 assert.equal(result.checkinCount,0);
 assert.equal(calls.some(x=>x.table==='session_attendance'),false);
});
test('invalid duplicate IDs and impossible counts are hard errors, never forced into a plausible report',()=>{
 assert.throws(()=>batchNonemptyIds([s1,s1],50),/重复/);
 assert.throws(()=>batchNonemptyIds(['bogus'],50),/无效标识/);
 assert.deepEqual(batchNonemptyIds([s1,s2],1),[[s1],[s2]]);
 assert.throws(()=>summarizeClassSessionCheckins({startOn:'2026-12-01',endOn:'2026-12-31',currentRosterCount:1,
  sessions:[{id:s1,state:'已结算'}],checkins:2}),/重复记录|异常/);
});
test('UI shows separate historical data only for owner: does not change preview or day attendance workflows',()=>{
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 const panel=readFileSync(new URL('../src/components/SessionCheckinSummaryPanel.tsx',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../src/lib/supabase-readonly-adapter.mjs',import.meta.url),'utf8');
 assert.match(app,/owned&&reportTab==='overview'&&<SessionCheckinSummaryPanel/);
 assert.match(app,/reader\.classSessionCheckinSummaryForOwner/);
 assert.match(panel,/不合并到日考勤或违纪处分/);
 assert.doesNotMatch(panel,/submit\(|insert\(|update\(|delete\(|client\.from\(/);
 assert.match(bridge,/\.in\('session_id',sessionIds\)\.in\('student_id',studentIds\)/);
});
