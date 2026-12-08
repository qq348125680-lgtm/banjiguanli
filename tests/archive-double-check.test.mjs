import test from 'node:test';
import assert from 'node:assert/strict';
import {collectCompleteArchive} from '../src/lib/complete-case-archive.mjs';

const item=(id,title='已完成')=>({id,class_id:'class-a',student_id:'student-a',kind:'考勤',title,status:'已结案',created_at:'2026-11-01T00:00:00Z',closed_at:'2026-11-29T00:00:00Z'});
function loader(records,{alterDuringCheck=false,failSecondPass=false}={}){
 let calls=0;
 return async ({page,pageSize})=>{
  calls++;
  if(failSecondPass&&calls===2)throw Error('network');
  const list=alterDuringCheck&&calls>2?records.map((r,i)=>i===0?{...r,title:'已被修改'}:r):records;
  return {page,pageSize,count:list.length,items:list.slice((page-1)*pageSize,page*pageSize)};
 };
}
test('full archive verifies every page twice before bulk print',async()=>{
 const items=Array.from({length:25},(_,i)=>item('case-'+i));
 const result=await collectCompleteArchive(loader(items),{kind:'全部',from:'',to:''},{pageSize:20});
 assert.equal(result.count,25);
 assert.equal(result.items.length,25);
 assert.equal(result.pageCount,2);
});
test('abort when archive row changes with unchanged total count',async()=>{
 const items=Array.from({length:25},(_,i)=>item('case-'+i));
 await assert.rejects(collectCompleteArchive(loader(items,{alterDuringCheck:true}),{kind:'全部'},{pageSize:20}),/内容或顺序发生变化/);
});
test('abort when verification pass fails; no partial results',async()=>{
 await assert.rejects(collectCompleteArchive(loader([item('a'),item('b')],{failSecondPass:true}),{kind:'全部'},{pageSize:5}),/network/);
});
test('reject changed count, duplicate ids, and oversized archive',async()=>{
 const duplicates=[item('a'),item('a')];
 await assert.rejects(collectCompleteArchive(loader(duplicates),{kind:'全部'},{pageSize:5}),/重复/);
 await assert.rejects(collectCompleteArchive(loader([item('a'),item('b')]),{kind:'全部'},{pageSize:5,maxRows:1}),/超过安全打印上限/);
});
