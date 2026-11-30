import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadOnlyBridge} from '../src/lib/supabase-readonly-adapter.mjs';

const owner='10000000-0000-4000-8000-000000000001';
const classId='20000000-0000-4000-8000-000000000002';
const otherClass='20000000-0000-4000-8000-000000000003';
const s='30000000-0000-4000-8000-000000000001';
const archived='30000000-0000-4000-8000-000000000002';
const other='30000000-0000-4000-8000-000000000003';
const businessTables={
 attendance:['on_date'],leave_requests:['start_on'],incidents:['happened_on'],
 point_events:['happened_on'],duty_assignments:['duty_date'],family_contacts:['contacted_on']
};
function mockClient({allowed=true,failTable=''}={}){
 const calls=[];
 const records={classes:allowed?[{id:classId,name:'测试班',owner_id:owner}]:[],
  students:[{id:s,class_id:classId,archived_at:null,student_no:'01',name:'测试甲'},
   {id:archived,class_id:classId,archived_at:'2026-08-03',student_no:'02',name:'归档乙'},
   {id:other,class_id:otherClass,archived_at:null,student_no:'03',name:'其他班学生'}]};
 for(const [table,[dateField]] of Object.entries(businessTables)){
  records[table]=[
   {id:table+'-1',student_id:s,class_id:classId,[dateField]:'2026-09-10'},
   {id:table+'-2',student_id:archived,class_id:classId,[dateField]:'2026-09-10'},
   {id:table+'-3',student_id:other,class_id:otherClass,[dateField]:'2026-09-10'},
   {id:table+'-4',student_id:s,class_id:classId,[dateField]:'2026-07-10'}
  ];
 }
 const client={auth:{getUser:async()=>({data:{user:{id:owner}},error:null})},
  from(table){
   const conditions=[];
   let head=false,fields='';
   const q={
    select(f,options){fields=f;head=options?.head===true;calls.push({table,fields,head});return q;},
    eq(key,value){conditions.push(row=>row[key]===value);return q;},
    is(key,value){conditions.push(row=>row[key]===value);return q;},
    in(key,values){conditions.push(row=>values.includes(row[key]));return q;},
    gte(key,value){conditions.push(row=>row[key]>=value);return q;},
    lte(key,value){conditions.push(row=>row[key]<=value);return q;},
    order(){return q;},
    then(resolve,reject){
     const rows=(records[table]??[]).filter(row=>conditions.every(ok=>ok(row)));
     const response=table===failTable?{data:null,count:null,error:new Error('RLS denied')}:
      {data:head?null:rows,count:head?rows.length:null,error:null};
     return Promise.resolve(response).then(resolve,reject);
    }
   };
   return q;
  }};
 return {client,calls};
}
test('only current class in-read roster records counted; HEAD never downloads business data',async()=>{
 const {client,calls}=mockClient();
 const result=await createReadOnlyBridge(client).classSemesterCountsForOwner(classId,'2026-08-01','2026-11-30');
 assert.equal(result.currentRosterCount,1);
 assert.deepEqual(Object.values(result.counts),[1,1,1,1,1,1]);
 const business=calls.filter(v=>Object.hasOwn(businessTables,v.table));
 assert.equal(business.length,6);
 assert.ok(business.every(c=>c.head&&c.fields==='id'));
});
test('not class owner cannot query class business totals',async()=>{
 const {client,calls}=mockClient({allowed:false});
 await assert.rejects(createReadOnlyBridge(client).classSemesterCountsForOwner(classId,'2026-08-01','2026-11-30'),/班主任|不可见/);
 assert.equal(calls.filter(v=>Object.hasOwn(businessTables,v.table)).length,0);
});
test('one category RLS error aborts report, no fake zeros',async()=>{
 const {client}=mockClient({failTable:'family_contacts'});
 await assert.rejects(createReadOnlyBridge(client).classSemesterCountsForOwner(classId,'2026-08-01','2026-11-30'),/RLS denied/);
});
test('missing or inverted semester dates rejected before records fetch',async()=>{
 const {client,calls}=mockClient();
 const bridge=createReadOnlyBridge(client);
 await assert.rejects(bridge.classSemesterCountsForOwner(classId,'','2026-11-30'),/日期/);
 await assert.rejects(bridge.classSemesterCountsForOwner(classId,'2026-11-30','2026-08-01'),/日期范围/);
 assert.equal(calls.length,0);
});
