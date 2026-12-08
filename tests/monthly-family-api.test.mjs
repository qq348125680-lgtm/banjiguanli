import test from 'node:test';
import assert from 'node:assert/strict';
import {createEventCaseApi} from '../src/lib/event-case-api.mjs';
const cls='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const owner='11111111-1111-4111-8111-111111111111';
const student='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const caseId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const group={id:caseId,class_id:cls,student_id:student,title:'家校回访安排',kind:'家校沟通',status:'处理中',due_on:null};
function build({authorized=true,error=null,rows=[]}={}){
 const calls=[],rpcCalls=[];
 const client={
  auth:{getUser:async()=>({data:{user:{id:owner}},error:null})},
  rpc:async(name,p)=>{rpcCalls.push({name,p});return {data:[{metric:'created',item:'家校沟通',amount:1}],error}},
  from(table){
   const q={table,filters:[],columns:'',opts:null};calls.push(q);
   const chain={
    select(fields,opts){q.columns=fields;q.opts=opts;return chain},
    eq(k,v){q.filters.push(['eq',k,v]);return chain},
    neq(k,v){q.filters.push(['neq',k,v]);return chain},
    gte(k,v){q.filters.push(['gte',k,v]);return chain},
    lte(k,v){q.filters.push(['lte',k,v]);return chain},
    lt(k,v){q.filters.push(['lt',k,v]);return chain},
    is(k,v){q.filters.push(['is',k,v]);return chain},
    order(){return chain},
    limit(n){q.limit=n;return Promise.resolve({data:rows,count:rows.length,error})},
    maybeSingle(){return Promise.resolve({data:authorized?{id:cls}:null,error})}
   };return chain;
  }
 };
 return {api:createEventCaseApi(client),calls,rpcCalls};
}
test('班主任家校回访读取精确计数，并且只查询家校工单有限字段',async()=>{
 const m=build({rows:[]});
 const result=await m.api.familyFollowups(cls);
 assert.equal(result.groups.length,3);
 assert.equal(result.total,0);
 const qs=m.calls.filter(x=>x.table==='v7_event_cases');
 assert.equal(qs.length,3);
 assert.ok(qs.every(q=>q.filters.some(([f,k,v])=>f==='eq'&&k==='kind'&&v==='家校沟通')));
 assert.ok(qs.every(q=>q.filters.some(([f,k,v])=>f==='neq'&&k==='status'&&v==='已结案')));
 assert.ok(qs.every(q=>q.filters.some(([f,k,v])=>f==='eq'&&k==='class_id'&&v===cls)));
 assert.ok(qs.every(q=>q.opts?.count==='exact'&&q.limit===5));
 assert.ok(qs.every(q=>!/(contact_phone|guardian|description|summary)/i.test(q.columns)));
 const filters=qs.map(q=>q.filters.map(x=>x[0]+':'+x[1]));
 assert.ok(filters.some(a=>a.includes('is:due_on')));
 assert.ok(filters.some(a=>a.includes('lt:due_on')));
 assert.ok(filters.some(a=>a.includes('gte:due_on')&&a.includes('lte:due_on')));
});
test('未授权班级和服务器错误不能把家校回访伪装成没有任务',async()=>{
 const denied=build({authorized:false});
 await assert.rejects(()=>denied.api.familyFollowups(cls),/仅班主任/);
 assert.equal(denied.calls.filter(x=>x.table==='v7_event_cases').length,0);
 const bad=build({error:{code:'42501'}});
 await assert.rejects(()=>bad.api.familyFollowups(cls));
});
test('月报只能调用单个当前班级自然月 RPC，拒绝非月初和服务器错误',async()=>{
 const m=build();
 const rows=await m.api.monthlyReport(cls,'2026-11-01');
 assert.equal(rows.length,1);
 assert.deepEqual(m.rpcCalls,[{name:'v7_monthly_case_report',p:{p_class_id:cls,p_month_start:'2026-11-01'}}]);
 await assert.rejects(()=>m.api.monthlyReport(cls,'2026-11-02'));
 await assert.rejects(()=>m.api.monthlyReport(cls,'2026-13-01'));
 await assert.rejects(()=>build({error:{code:'42501'}}).api.monthlyReport(cls,'2026-11-01'));
});
