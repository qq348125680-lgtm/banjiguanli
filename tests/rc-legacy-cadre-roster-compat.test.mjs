import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSafeWorkflow} from '../src/lib/safe-workflow.mjs';
const cls='20000000-0000-4000-8000-000000000001',elsewhere='20000000-0000-4000-8000-000000000002';
const a='30000000-0000-4000-8000-000000000001',b='30000000-0000-4000-8000-000000000002';
const row=(class_id,student_id,student_name='虚构学生')=>({
 class_id,class_name:'只应被后端处理的班级',student_id,student_no:'001',student_name
});
function mock({v7Error={code:'PGRST202'},v7Data=[{student_id:a,student_no:'001',student_name:'正常V7'}],
 legacyData=[row(cls,a),row(elsewhere,b)],legacyError=null,userPresent=true}={}){
 const calls=[];
 const client={auth:{getUser:async()=>({data:{user:userPresent?{id:'10000000-0000-4000-8000-000000000001'}:null},error:null})},
  from(){throw Error('roster should never query tables directly')},
  rpc:async(name,args)=>{
   calls.push({name,args});
   if(name==='v7_cadre_roster')return {data:v7Data,error:v7Error};
   if(name==='my_cadre_roster')return {data:legacyData,error:legacyError};
   throw Error('unexpected RPC '+name);
  }};
 return {api:createSafeWorkflow(client),calls};
}
test('new authorized class-scoped V7 RPC is preferred without legacy fallback',async()=>{
 const {api,calls}=mock({v7Error:null});
 const result=await api.roster(cls);
 assert.equal(result[0].student_name,'正常V7');
 assert.deepEqual(calls.map(x=>x.name),['v7_cadre_roster']);
 assert.deepEqual(calls[0].args,{p_class_id:cls});
});
test('missing V7 RPC reuses only existing authenticated legacy roster, filters to selected class',async()=>{
 const {api,calls}=mock();
 const list=await api.roster(cls);
 assert.deepEqual(list,[{student_id:a,student_no:'001',student_name:'虚构学生'}]);
 assert.deepEqual(calls.map(x=>x.name),['v7_cadre_roster','my_cadre_roster']);
 assert.equal(calls[1].args,undefined);
 assert.ok(list.every(x=>!Object.hasOwn(x,'class_id')&&!Object.hasOwn(x,'class_name')));
});
test('401 / RLS / timeout errors cannot be bypassed with legacy RPC fallback',async()=>{
 for(const error of [{code:'42501',message:'no class'}, {code:'PGRST301'}, {code:'504',message:'gateway timeout'}]){
  const {api,calls}=mock({v7Error:error});
  await assert.rejects(api.roster(cls));
  assert.deepEqual(calls.map(x=>x.name),['v7_cadre_roster']);
 }
});
test('failed old RPC and missing rows are not confused with authorized content',async()=>{
 const {api}=mock({legacyError:{code:'42501',message:'RLS denied'}});
 await assert.rejects(api.roster(cls),error=>error?.code==='42501'&&error?.message==='RLS denied');
 const o=mock({legacyData:[row(elsewhere,b)]});
 assert.deepEqual(await o.api.roster(cls),[]);
});
test('legacy schema corruption and duplicate records fail closed',async()=>{
 for(const records of [[row(cls,a),row(cls,a)], [{...row(cls,a),student_name:null}],
                          [{...row(cls,a),student_id:'invalid'}],null]){
  const {api}=mock({legacyData:records});
  await assert.rejects(api.roster(cls));
 }
});
test('even fallback path requires a signed-in user',async()=>{
 const {api,calls}=mock({userPresent:false});
 await assert.rejects(api.roster(cls),/请先登录/);
 assert.equal(calls.length,0);
});
test('never auto-fallback to unsafe old approval RPC, which can overwrite attendance',()=>{
 const source=readFileSync(new URL('../src/lib/safe-workflow.mjs',import.meta.url),'utf8');
 assert.match(source,/client\.rpc\('v7_review_attendance'/);
 assert.doesNotMatch(source,/client\.rpc\('review_cadre_submission'/);
 assert.match(source,/PGRST202/);
});
