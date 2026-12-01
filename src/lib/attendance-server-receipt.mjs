/** A successful HTTP response is not proof of an attendance write.
 * Validate the exact server acknowledgement BEFORE releasing a pending write
 * marker. Missing/mismatched acknowledgements are UNKNOWN, not rejections.
 * No automatic retries; callers must reconcile against server history.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const attendance=new Set(['出勤','迟到','缺勤','事假','病假']);
function unknownReceipt(){
 throw Object.assign(new Error('服务器回执不完整或与本次操作不一致，结果未知；请先核对服务器记录，切勿重复提交或审批'),{code:'V7_OUTCOME_UNKNOWN'});
}
export function assertSubmittedAttendance(reply,{classId,studentId}){
 if(!reply||typeof reply!=='object'||Array.isArray(reply)||
    typeof reply.id!=='string'||!UUID.test(reply.id)||
    reply.class_id!==classId||reply.student_id!==studentId||
    reply.status!=='待审核')unknownReceipt();
 return reply;
}
export function assertReviewedAttendance(reply,{submissionId,action}){
 if(!reply||typeof reply!=='object'||Array.isArray(reply)||
    typeof reply.id!=='string'||!UUID.test(reply.id)||reply.id!==submissionId||
    (action!=='approve'&&action!=='reject'))unknownReceipt();
 if(action==='approve'){
  if(reply.status!=='已通过'||reply.posted!==true||
     typeof reply.attendance_status!=='string'||!attendance.has(reply.attendance_status))unknownReceipt();
 }else if(reply.status!=='已驳回'||reply.posted!==false){
  unknownReceipt();
 }
 return reply;
}
