import test from 'node:test';
import assert from 'node:assert/strict';
import {collectBulkGrowth,MAX_BULK_GROWTH} from '../src/lib/bulk-growth-report.mjs';
import {GROWTH_CATEGORIES,GROWTH_CASE_STATUSES} from '../src/lib/student-growth-report.mjs';

const students=Array.from({length:3},(_,i)=>({id:'student-'+i,name:'虚构学生'+i,student_no:String(i)}));
const summary=()=>({counts:Object.fromEntries(GROWTH_CASE_STATUSES.map(k=>[k,0])),total:0});
const page=async(studentId,section,page,pageSize)=>({page,pageSize,count:2,items:[{id:studentId+section}]});

test('generates only explicitly selected students, all six categories',async()=>{
 let calls=0;
 const fetch=async(...args)=>{calls++;return page(...args)};
 const result=await collectBulkGrowth(students.slice(0,2),fetch,async()=>summary());
 assert.equal(result.length,2);assert.equal(calls,GROWTH_CATEGORIES.length*2);
 assert.deepEqual(result.map(s=>s.studentId),students.slice(0,2).map(s=>s.id));
 assert.equal(result[0].recordTotal,12);
});
test('reject empty, duplicate and excessive selections',async()=>{
 await assert.rejects(collectBulkGrowth([],page,async()=>summary()),/选择/);
 await assert.rejects(collectBulkGrowth([students[0],students[0]],page,async()=>summary()),/重复/);
 const tooMany=Array.from({length:MAX_BULK_GROWTH+1},(_,i)=>({id:String(i),name:'模拟'}));
 await assert.rejects(collectBulkGrowth(tooMany,page,async()=>summary()),/选择/);
});
test('rejects unknown totals and truncated page claims',async()=>{
 await assert.rejects(collectBulkGrowth([students[0]],async()=>({page:1,pageSize:5,count:null,items:[]}),async()=>summary()),/分页/);
 await assert.rejects(collectBulkGrowth([students[0]],async()=>({page:1,pageSize:5,count:0,items:[{}]}),async()=>summary()),/分页/);
});
test('rejects case summary count mismatch and query failures',async()=>{
 await assert.rejects(collectBulkGrowth([students[0]],page,async()=>({counts:summary().counts,total:5})),/数量不一致/);
 await assert.rejects(collectBulkGrowth(students,page,async studentId=>{
  if(studentId===students[1].id)throw Error('permission denied');
  return summary();
 }),/permission denied/);
});
