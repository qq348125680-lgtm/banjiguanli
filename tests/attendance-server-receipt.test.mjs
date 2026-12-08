import test from 'node:test';
import assert from 'node:assert/strict';
import {assertSubmittedAttendance,assertReviewedAttendance} from '../src/lib/attendance-server-receipt.mjs';
import {uncertainWriteOutcome} from '../src/lib/domain.mjs';
const classId='11111111-1111-4111-8111-111111111111';
const studentId='22222222-2222-4222-8222-222222222222';
const submissionId='33333333-3333-4333-8333-333333333333';
const submitted={id:submissionId,class_id:classId,student_id:studentId,status:'待审核'};
const approved={id:submissionId,status:'已通过',posted:true,attendance_status:'迟到'};
const rejected={id:submissionId,status:'已驳回',posted:false};
function unknown(fn){
 assert.throws(fn,error=>{
  assert.equal(error.code,'V7_OUTCOME_UNKNOWN');
  assert.equal(uncertainWriteOutcome(error),true);
  assert.match(error.message,/切勿重复/);
  return true;
 });
}
test('verified submission ACK must match exact class/student and pending status',()=>{
 assert.deepEqual(assertSubmittedAttendance(submitted,{classId,studentId}),submitted);
 for(const bad of [null,{},[],{...submitted,id:''},{...submitted,id:'bad'},
   {...submitted,class_id:'44444444-4444-4444-8444-444444444444'},
   {...submitted,student_id:classId},{...submitted,status:'已通过'}]){
  unknown(()=>assertSubmittedAttendance(bad,{classId,studentId}));
 }
});
test('approval ACK must confirm server-side posting, exact ID and allowed attendance',()=>{
 assert.deepEqual(assertReviewedAttendance(approved,{submissionId,action:'approve'}),approved);
 for(const bad of [null,{},[],{...approved,id:studentId},{...approved,posted:false},
   {...approved,posted:null},{...approved,status:'待审核'},
   {...approved,attendance_status:'未知'},{...approved,attendance_status:undefined}]){
  unknown(()=>assertReviewedAttendance(bad,{submissionId,action:'approve'}));
 }
});
test('rejection ACK must be rejected and MUST NOT claim attendance posted',()=>{
 assert.deepEqual(assertReviewedAttendance(rejected,{submissionId,action:'reject'}),rejected);
 for(const bad of [{...rejected,status:'已通过'},{...rejected,posted:true},
   {...rejected,posted:undefined},{...rejected,id:classId}]){
  unknown(()=>assertReviewedAttendance(bad,{submissionId,action:'reject'}));
 }
 unknown(()=>assertReviewedAttendance(approved,{submissionId,action:'unknown'}));
});
