import {CalendarCheck2,ClipboardCheck,ShieldCheck} from 'lucide-react';

type WorkflowHeadingProps={
 mode:'entry'|'review';
 title:string;
 description:string;
 preview?:boolean;
};
const copy={
 entry:{tag:'ATTENDANCE / 考勤管理',steps:['核对学生','选择考勤','提交待审']},
 review:{tag:'REVIEW / 审核工作区',steps:['查看申请','核对内容','确认处理']}
} as const;
export function WorkflowHeading({mode,title,description,preview=false}:WorkflowHeadingProps){
 const detail=copy[mode],Icon=mode==='entry'?CalendarCheck2:ClipboardCheck;
 return <div className={'v7-workflow-heading v7-workflow-'+mode}>
  <div className="v7-workflow-heading-main">
   <span className="v7-workflow-badge"><Icon size={20}/></span>
   <div className="v7-workflow-heading-copy">
    <span className="v7-workflow-overline">{detail.tag}</span>
    <h2>{title}</h2>
    <p>{description}</p>
   </div>
  </div>
  <div className="v7-workflow-stepper" role="list" aria-label="操作流程提示">
   {detail.steps.map((label,index)=><span key={label} role="listitem"><small>{index+1}</small>{label}</span>)}
  </div>
  <div className="v7-workflow-trust"><ShieldCheck size={15}/>{preview?'无数据预览 · 操作禁用':'尊重原有权限和审批流程'}</div>
 </div>;
}
