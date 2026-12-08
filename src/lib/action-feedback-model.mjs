/**
 * Presentation only: prioritizes an unresolved write over an old success.
 * @param {{problem?:string,feedback?:string,pendingKind?:'submit'|'review'|null}} [input]
 * @returns {{kind:'pending'|'error'|'success',title:string,message:string}|null}
 */
export function selectOperationFeedback({problem='',feedback='',pendingKind=null}={}){
 if(pendingKind==='submit'||pendingKind==='review')return {
  kind:'pending',
  title:'有待核对的操作',
  message:problem||(
   pendingKind==='submit'
    ?'有一笔考勤提交结果未确认，请先到原班级日期核对。'
    :'有一笔审核结果未确认，请先核对正式记录。'
  )
 };
 if(problem)return {kind:'error',title:'操作需要处理',message:problem};
 if(feedback)return {kind:'success',title:'操作反馈',message:feedback};
 return null;
}
