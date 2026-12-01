import test from 'node:test';
import assert from 'node:assert/strict';
import {assertReviewIdentity,assertApprovedAttendancePosted} from '../src/lib/attendance-review-reconciliation.mjs';

const cid='11111111-1111-4111-8111-111111111111';
const sid='22222222-2222-4222-8222-222222222222';
const rid='33333333-3333-4333-8333-333333333333';
const owner='44444444-4444-4444-8444-444444444444';
const approved={id:rid,class_id:cid,student_id:sid,entry_type:'考勤',
 occurred_on:'2026-11-28',details:{status:'迟到'},status:'已通过',
 reviewed_by:owner,reviewed_at:'2026-11-28T03:04:05Z'};
const official={student_id:sid,on_date:'2026-11-28',status:'迟到'};
const scope={classId:cid,submissionId:rid};
function blocked(work){
 assert.throws(work,e=>{
  assert.equal(e.code,'V7_REVIEW_RECONCILIATION_UNKNOWN');
  assert.match(e.message,/保留操作锁/);
  return true;
 });
}
test('approved recovery requires identical approved application + actual attendance row',()=>{
 assert.equal(assertReviewIdentity(approved,scope),approved);
 assert.equal(assertApprovedAttendancePosted(approved,official),approved);
});
test('approval cannot be reconciled from status only, wrong class/date/student or missing audit details',()=>{
 for(const bad of [null,{},[],{...approved,id:cid},
   {...approved,class_id:sid},{...approved,student_id:'bad'},
   {...approved,occurred_on:'2026-02-30'},{...approved,entry_type:'违纪'},
   {...approved,reviewed_by:undefined},{...approved,reviewed_at:null},
   {...approved,details:{status:'不存在'}},{...approved,status:'无效'}]){
  blocked(()=>assertReviewIdentity(bad,scope));
 }
});
test('missing, mismatched or ambiguous official attendance never releases review lock',()=>{
 for(const bad of [null,{},[],{...official,on_date:'2026-11-29'},
  {...official,student_id:cid},{...official,status:'出勤'},
  {...official,status:undefined}]){
  blocked(()=>assertApprovedAttendancePosted(approved,bad));
 }
});
test('pending/rejected review does not pretend absence of independent attendance',()=>{
 const pending={...approved,status:'待审核',reviewed_by:null,reviewed_at:null};
 const rejected={...approved,status:'已驳回'};
 assert.equal(assertReviewIdentity(pending,scope),pending);
 assert.equal(assertReviewIdentity(rejected,scope),rejected);
 blocked(()=>assertApprovedAttendancePosted(rejected,official));
});
