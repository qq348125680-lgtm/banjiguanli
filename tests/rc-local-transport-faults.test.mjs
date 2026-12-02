import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateLostSuccessfulResponseOnce,expectUncertainOutcome} from '../scripts/local-rc-transport-faults.mjs';

test('transport fault discards exactly one successful response after the server call',async()=>{
 let commits=0;
 const realFetch=async()=>{commits++;return new Response('{}',{status:201});};
 const fault=simulateLostSuccessfulResponseOnce({path:'/rest/v1/cadre_submissions',realFetch});
 await expectUncertainOutcome(()=>fault.fetch('http://127.0.0.1:54321/rest/v1/cadre_submissions',{method:'POST'}),'模拟考勤');
 assert.equal(fault.lostCount,1);
 assert.equal(commits,1);
 const reply=await fault.fetch('http://127.0.0.1:54321/rest/v1/cadre_submissions',{method:'POST'});
 assert.equal(reply.status,201);
 assert.equal(commits,2);
});
test('fault never intercepts the wrong method or endpoint',async()=>{
 const fault=simulateLostSuccessfulResponseOnce({
  path:'/rest/v1/rpc/v7_review_attendance',
  realFetch:async()=>new Response('{}',{status:200})
 });
 await fault.fetch('http://127.0.0.1:54321/rest/v1/cadre_submissions',{method:'POST'});
 await fault.fetch('http://127.0.0.1:54321/rest/v1/rpc/v7_review_attendance',{method:'GET'});
 assert.equal(fault.lostCount,0);
});
test('failed HTTP calls remain visible as errors, not an invented successful commit',async()=>{
 const fault=simulateLostSuccessfulResponseOnce({
  path:'/rest/v1/cadre_submissions',
  realFetch:async()=>new Response('{}',{status:401})
 });
 const res=await fault.fetch('http://127.0.0.1:54321/rest/v1/cadre_submissions',{method:'POST'});
 assert.equal(res.status,401);
 assert.equal(fault.lostCount,0);
});
test('transport fault rejects missing path and does not claim a received response was lost',async()=>{
 assert.throws(()=>simulateLostSuccessfulResponseOnce({path:'https://project.supabase.co'}));
 await assert.rejects(expectUncertainOutcome(async()=>({ok:true}),'正常请求'));
});
