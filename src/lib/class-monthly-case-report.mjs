/** Teacher-only monthly report; counts from existing case/audit records.
 * Shanghai calendar month boundaries; never estimate from paginated UI rows.
 */
import {schoolToday,validateSchoolDate} from './case-deadline-model.mjs';
import {CASE_KINDS} from './event-case-api.mjs';
import {verifyWeeklyRows} from './class-weekly-case-report.mjs';

export function schoolMonth(now=schoolToday()){
 validateSchoolDate(now);
 return now.slice(0,7);
}
export function monthDates(month){
 if(typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('月份格式必须为YYYY-MM');
 const start=month+'-01';
 validateSchoolDate(start);
 const [y,m]=month.split('-').map(Number);
 const next=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
 return {start,end:last,endExclusive:next,month};
}
export function shiftMonth(month,delta){
 monthDates(month);
 if(!Number.isSafeInteger(delta)||Math.abs(delta)>120)throw Error('月份切换范围无效');
 const [y,m]=month.split('-').map(Number);
 return new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,7);
}
export const verifyMonthlyRows=verifyWeeklyRows;
export function buildMonthlyReportText(className,month,stats){
 const dates=monthDates(month);
 if(typeof className!=='string'||!className.trim()||className.trim().length>80)throw Error('缺少有效班级名称');
 if(!stats||!Number.isSafeInteger(stats.createdTotal)||!Number.isSafeInteger(stats.closedTotal))throw Error('月报统计尚未完成验证');
 return [
  className.trim()+'｜班级事件跟进月报',
  '月份：'+dates.start+' 至 '+dates.end+'（学校时间）',
  '',
  '一、本月工单流转',
  '新建工单：'+stats.createdTotal+' 件',
  '结案操作：'+stats.closedTotal+' 次',
  '提交反馈：'+stats.reviewCount+' 次',
  '退回重办：'+stats.reopenCount+' 次',
  '人工催办：'+stats.nudgeCount+' 次',
  '',
  '二、新建工单类别',
  ...CASE_KINDS.map(k=>k+'：'+stats.created[k]+' 件'),
  '',
  '三、家校沟通跟进',
  '本月新建家校沟通工单：'+stats.familyCreated+' 件',
  '本月家校沟通工单结案操作：'+stats.familyClosed+' 次',
  '',
  '四、统计口径与使用说明',
  '新建按工单创建时间统计；反馈、催办、结案和退回按处理流水动作发生时间统计。',
  '结案为操作次数，不等于本月新建工单的完成率；结案后退回可能再次产生结案操作。',
  '仅统计事件工单，不等于全班全部考勤、积分、值日或家校沟通原始记录。',
  '不含学生姓名、家长联系方式或谈话正文。正式上报前请结合相关班级台账核对。',
 ].join('\n');
}
