import {schoolToday,validateSchoolDate,addSchoolDays} from './case-deadline-model.mjs';

export function familyFollowupWindows(today=schoolToday()){
 validateSchoolDate(today);
 return [
  {id:'late',title:'回访已逾期',type:'lt',date:today},
  {id:'week',title:'未来七天待回访',type:'window',from:today,to:addSchoolDays(today,7)},
  {id:'unscheduled',title:'尚未安排回访日期',type:'none'}
 ];
}
export function verifyFamilyFollowupGroup(reply,group,classId){
 if(reply?.error||!Array.isArray(reply?.data)||!Number.isSafeInteger(reply?.count)||reply.count<0)
  throw Error('家校回访任务未完整读取，不能将未知视为零');
 if(reply.data.length>reply.count)throw Error('家校回访分页数量与数据库总数不一致');
 const items=reply.data.map(row=>{
  if(row.class_id!==classId||row.kind!=='家校沟通'||row.status==='已结案'
    ||typeof row.student_id!=='string'||typeof row.title!=='string')throw Error('家校回访记录超出当前班级或任务范围');
  const due=row.due_on;
  if(group.type==='none'&&due!==null)throw Error('未安排回访的记录带有日期');
  if(group.type==='lt'&&(typeof due!=='string'||due>=group.date))throw Error('逾期回访日期不正确');
  if(group.type==='window'&&(typeof due!=='string'||due<group.from||due>group.to))throw Error('七天回访日期不在指定范围');
  return {id:row.id,studentId:row.student_id,title:row.title,status:row.status,dueOn:due};
 });
 return {id:group.id,title:group.title,count:reply.count,items};
}
