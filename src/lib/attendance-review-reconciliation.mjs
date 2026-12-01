/** Read-only recovery verification for an uncertain attendance review.
 * Never infer posting from "已通过" alone: a separately fetched attendance
 * row must match student, school date and status. This is an observation,
 * NOT a cross-table transaction snapshot or proof of a particular INSERT.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES=new Set(['出勤','迟到','缺勤','事假','病假']);
function unknown(message){
 throw Object.assign(Error('审核结果核对未完成：'+message+'。已保留操作锁，请核对原始记录，不要重复审批'),{code:'V7_REVIEW_RECONCILIATION_UNKNOWN'});
}
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
 !Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function assertReviewIdentity(review,{classId,submissionId}){
 if(!review||Array.isArray(review)||typeof review!=='object'||
    review.id!==submissionId||review.class_id!==classId||
    review.entry_type!=='考勤'||!UUID.test(String(review.student_id??''))||
    !validDay(review.occurred_on))unknown('关联申请编号、班级、学生或日期不一致');
 if(!['待审核','已通过','已驳回'].includes(review.status))unknown('审核状态不明确');
 if(review.status!=='待审核'){
  if(!UUID.test(String(review.reviewed_by??''))||
    typeof review.reviewed_at!=='string'||!Number.isFinite(Date.parse(review.reviewed_at)))
   unknown('最终审核人或审核时间未核实');
 }
 if(review.status==='已通过'&&!STATUSES.has(review.details?.status))
  unknown('申请中的原始考勤状态无效');
 return review;
}
export function assertApprovedAttendancePosted(review,attendance){
 if(review?.status!=='已通过')unknown('当前申请并非已批准考勤');
 if(!attendance||Array.isArray(attendance)||typeof attendance!=='object'||
    attendance.student_id!==review.student_id||
    attendance.on_date!==review.occurred_on||
    attendance.status!==review.details?.status)
  unknown('正式考勤记录缺失，或学生、日期、状态与已批准申请不一致');
 return review;
}
