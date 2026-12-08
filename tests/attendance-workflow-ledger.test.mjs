import test from 'node:test';
import assert from 'node:assert/strict';
import {createSafeWorkflow} from '../src/lib/safe-workflow.mjs';
import {uncertainWriteOutcome} from '../src/lib/domain.mjs';
import {beginWriteIntent,finishKnownWrite,hasConfirmedAttendance} from '../src/lib/write-intent-guard.mjs';
import {pendingMarkerKey} from '../src/lib/pending-write-marker.mjs';

// In-memory isolated ledger is a deterministic unit/integration model,
// NOT evidence that a real Supabase Auth/JWT/RLS/transaction has been tested.
const CLASS='11111111-1111-4111-8111-111111111111';
const STUDENT='22222222-2222-4222-8222-222222222222';
const USERS={owner:'33333333-3333-4333-8333-333333333333',
 cadre:'44444444-4444-4444-8444-444444444444',
 outsider:'55555555-5555-4555-8555-555555555555'};
const req={classId:CLASS,studentId:STUDENT,entryType:'考勤',
 date:'2026-11-28',status:'迟到',note:'虚构测试说明'};
function store(){
 const state={submissions:[],attendance:[],insertAttempts:0,reviewAttempts:0,
  grant:true,loseSubmitAck:false,loseReviewAck:false,hideAttendance:false,wrongAttendanceStatus:false,attendanceReadFails:false,next:1};
 const err=code=>({data:null,error:{code,message:'synthetic server rejection'}});
 function client(role){
  const account=USERS[role];
  return {
   auth:{getUser:async()=>({data:{user:{id:account}},error:null})},
   rpc:async(name,args)=>{
    if(name==='v7_cadre_roster'){
     if(args.p_class_id!==CLASS||role==='outsider'||(role==='cadre'&&!state.grant))
      return err('42501');
     return {data:[{student_id:STUDENT,student_no:'01',student_name:'虚构学生'}],error:null};
    }
    if(name!=='v7_review_attendance')return err('42883');
    state.reviewAttempts++;
    if(role!=='owner')return err('42501');
    const row=state.submissions.find(x=>x.id===args.p_submission_id);
    if(!row)return err('P0002');
    if(row.status!=='待审核')return err('23505');
    if(args.p_action==='approve'){
     if(state.attendance.some(x=>x.student_id===row.student_id&&x.on_date===row.occurred_on))
      return err('23505');
     state.attendance.push({student_id:row.student_id,on_date:row.occurred_on,status:row.details.status});
     row.status='已通过';
    }else if(args.p_action==='reject'){
     if(!args.p_note?.trim())return err('22023');
     row.status='已驳回';
    }else return err('22023');
    row.reviewed_at='2026-11-28T06:00:00Z';row.reviewed_by=account;
    const reply={id:row.id,status:row.status,posted:row.status==='已通过'};
    if(reply.posted)reply.attendance_status=row.details.status;
    return {data:state.loseReviewAck?null:reply,error:null};
   },
   from:table=>({
    insert:payload=>({select:()=>({single:async()=>{
     state.insertAttempts++;
     if(table!=='cadre_submissions'||role!=='cadre'||!state.grant)return err('42501');
     if(payload.class_id!==CLASS||payload.student_id!==STUDENT)return err('23514');
     if(state.submissions.some(row=>row.student_id===payload.student_id&&
       row.occurred_on===payload.occurred_on&&row.status==='待审核'))return err('23505');
     const id=String(state.next++).padStart(8,'0')+'-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
     const row={...payload,id,created_at:'2026-11-28T05:00:00Z'};
     state.submissions.push(row);
     return {data:state.loseSubmitAck?null:{
      id,class_id:row.class_id,student_id:row.student_id,status:row.status,
      created_at:row.created_at},error:null};
    }})}),
    select:()=> {
     const tests=[];
     const rows=()=>table==='attendance'?(state.hideAttendance?[]:state.attendance.map(x=>({
      ...x,status:state.wrongAttendanceStatus?'缺勤':x.status
     }))):state.submissions;
     const q={
      eq:(field,value)=>{tests.push(x=>x[field]===value);return q},
      order:()=>q,
      limit:async()=>({data:rows().filter(x=>tests.every(f=>f(x))).slice(0,20),error:null}),
      maybeSingle:async()=>state.attendanceReadFails&&table==='attendance'
       ?err('503'):{data:rows().find(x=>tests.every(f=>f(x)))??null,error:null}
     };
     return q;
    }
   })
  };
 }
 return {state,owner:createSafeWorkflow(client('owner')),
  cadre:createSafeWorkflow(client('cadre')),
  outsider:createSafeWorkflow(client('outsider'))};
}
test('synthetic end-to-end: only approved attendance posts a row, duplicate review fails',async()=>{
 const h=store();
 const pending=await h.cadre.submit(req);
 assert.equal(pending.status,'待审核');
 assert.equal(h.state.attendance.length,0);
 const approved=await h.owner.review(pending.id,'approve','核实');
 assert.deepEqual([approved.status,approved.posted,approved.attendance_status],['已通过',true,'迟到']);
 assert.equal(h.state.attendance.length,1);
 assert.equal((await h.owner.verifyReview({classId:CLASS,submissionId:pending.id})).status,'已通过');
 await assert.rejects(()=>h.owner.review(pending.id,'approve','重复审核'),e=>e.code==='23505');
 assert.equal(h.state.attendance.length,1);
});
test('same student/day cannot be submitted twice, even after approval',async()=>{
 const h=store();
 const result=await h.cadre.submit(req);
 await assert.rejects(()=>h.cadre.submit(req),e=>e.code==='V7_ALREADY_SUBMITTED');
 assert.equal(h.state.insertAttempts,1);
 await h.owner.review(result.id,'approve','核实');
 await assert.rejects(()=>h.cadre.submit(req),e=>e.code==='V7_ALREADY_SUBMITTED');
 assert.equal(h.state.insertAttempts,1);
});
test('reject keeps official attendance empty, corrected submission is allowed',async()=>{
 const h=store();
 const first=await h.cadre.submit(req);
 const denied=await h.owner.review(first.id,'reject','现场记录有误');
 assert.equal(denied.posted,false);
 assert.equal(h.state.attendance.length,0);
 const second=await h.cadre.submit({...req,status:'病假',note:'更正后的虚构说明'});
 assert.notEqual(second.id,first.id);
 assert.equal(second.status,'待审核');
 assert.equal(h.state.attendance.length,0);
});
test('unauthorized reviewer cannot approve or create official attendance',async()=>{
 const h=store();
 const first=await h.cadre.submit(req);
 await assert.rejects(()=>h.outsider.review(first.id,'approve','试图越权'),e=>e.code==='42501');
 assert.equal(h.state.attendance.length,0);
 assert.equal(h.state.submissions[0].status,'待审核');
});
test('lost insert ACK is UNKNOWN: server history can reconcile without another insert',async()=>{
 const h=store();h.state.loseSubmitAck=true;
 await assert.rejects(()=>h.cadre.submit(req),e=>e.code==='V7_OUTCOME_UNKNOWN'&&uncertainWriteOutcome(e));
 assert.equal(h.state.submissions.length,1);
 const history=await h.cadre.verifySubmission({classId:CLASS,studentId:STUDENT,date:req.date});
 assert.equal(history.length,1);
 await assert.rejects(()=>h.cadre.submit(req),e=>e.code==='V7_ALREADY_SUBMITTED');
 assert.equal(h.state.insertAttempts,1);
});
test('lost approval ACK is UNKNOWN, server verified status prevents reapproval',async()=>{
 const h=store();
 const pending=await h.cadre.submit(req);
 h.state.loseReviewAck=true;
 await assert.rejects(()=>h.owner.review(pending.id,'approve','核实'),
  e=>e.code==='V7_OUTCOME_UNKNOWN'&&uncertainWriteOutcome(e));
 assert.equal((await h.owner.verifyReview({classId:CLASS,submissionId:pending.id})).status,'已通过');
 assert.equal(h.state.attendance.length,1);
 await assert.rejects(()=>h.owner.review(pending.id,'approve','重试'),e=>e.code==='23505');
 assert.equal(h.state.attendance.length,1);
});
test('revoked cadre fails server roster authorization before INSERT',async()=>{
 const h=store();h.state.grant=false;
 await assert.rejects(()=>h.cadre.submit(req),e=>e.code==='V7_PREFLIGHT_FAILED');
 assert.equal(h.state.insertAttempts,0);
 assert.equal(h.state.attendance.length,0);
});

test('write-ahead marker survives lost submission ACK until positive read-only reconciliation',async()=>{
 const h=store(),values=new Map();
 const memory={getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const scope={accountId:USERS.cadre,classId:CLASS,day:req.date};
 const intent=beginWriteIntent(memory,'submit',scope,STUDENT);
 assert.equal(intent.ok,true);
 h.state.loseSubmitAck=true;
 await assert.rejects(()=>h.cadre.submit(req),e=>e.code==='V7_OUTCOME_UNKNOWN');
 assert.ok(memory.getItem(pendingMarkerKey('submit',scope)),'unknown outcome must NOT erase marker');
 const verified=await h.cadre.verifySubmission({classId:CLASS,studentId:STUDENT,date:req.date});
 assert.equal(hasConfirmedAttendance(verified),true);
 assert.equal(finishKnownWrite(memory,'submit',scope,STUDENT),true);
 assert.equal(memory.getItem(pendingMarkerKey('submit',scope)),null);
 assert.equal(h.state.insertAttempts,1);
});
test('write-ahead review marker stays when RPC commits but receipt is unknown',async()=>{
 const h=store(),values=new Map();
 const memory={getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const pending=await h.cadre.submit(req),scope={accountId:USERS.owner,classId:CLASS};
 assert.equal(beginWriteIntent(memory,'review',scope,pending.id).ok,true);
 h.state.loseReviewAck=true;
 await assert.rejects(()=>h.owner.review(pending.id,'approve','核实'),e=>e.code==='V7_OUTCOME_UNKNOWN');
 assert.ok(memory.getItem(pendingMarkerKey('review',scope)));
 assert.equal((await h.owner.verifyReview({classId:CLASS,submissionId:pending.id})).status,'已通过');
 assert.equal(finishKnownWrite(memory,'review',scope,pending.id),true);
 assert.equal(h.state.attendance.length,1);
 assert.equal(h.state.reviewAttempts,1);
});

test('approved status without official attendance row cannot settle uncertain review',async()=>{
 const h=store(),pending=await h.cadre.submit(req);
 await h.owner.review(pending.id,'approve','核实');
 h.state.hideAttendance=true;
 await assert.rejects(()=>h.owner.verifyReview({classId:CLASS,submissionId:pending.id}),
  e=>e.code==='V7_REVIEW_RECONCILIATION_UNKNOWN');
 assert.equal(h.state.reviewAttempts,1,'read-only verification must not re-run approval');
});
test('different official attendance status blocks review reconciliation',async()=>{
 const h=store(),pending=await h.cadre.submit(req);
 await h.owner.review(pending.id,'approve','核实');
 h.state.wrongAttendanceStatus=true;
 await assert.rejects(()=>h.owner.verifyReview({classId:CLASS,submissionId:pending.id}),
  e=>e.code==='V7_REVIEW_RECONCILIATION_UNKNOWN');
 assert.equal(h.state.attendance.length,1);
});
test('official attendance read outage cannot be mistaken for successful review reconciliation',async()=>{
 const h=store(),pending=await h.cadre.submit(req);
 await h.owner.review(pending.id,'approve','核实');
 h.state.attendanceReadFails=true;
 await assert.rejects(()=>h.owner.verifyReview({classId:CLASS,submissionId:pending.id}),
  e=>e.code==='503');
 assert.equal(h.state.reviewAttempts,1);
});
test('rejected review can be reconciled without claiming there is no independent attendance',async()=>{
 const h=store(),pending=await h.cadre.submit(req);
 await h.owner.review(pending.id,'reject','虚构材料不一致');
 h.state.attendanceReadFails=true;
 assert.equal((await h.owner.verifyReview({classId:CLASS,submissionId:pending.id})).status,'已驳回');
});
