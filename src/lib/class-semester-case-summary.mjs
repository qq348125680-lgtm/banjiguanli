/** Adjustable six-month school period from six verified monthly aggregates. */
import {schoolToday} from './case-deadline-model.mjs';
import {schoolMonth,monthDates,shiftMonth} from './class-monthly-case-report.mjs';
import {WEEKLY_ACTIONS} from './class-weekly-case-report.mjs';
import {verifyMonthlyRows} from './class-monthly-case-report.mjs';
import {CASE_KINDS} from './event-case-api.mjs';

export function defaultSemesterStart(now=schoolMonth()){
 monthDates(now);
 const [y,m]=now.split('-').map(Number);
 if(m>=8)return y+'-08';
 if(m>=2)return y+'-02';
 return y-1+'-08';
}
export function semesterPeriod(startMonth,asOf=schoolToday()){
 monthDates(startMonth);
 const nowMonth=schoolMonth(asOf);
 if(startMonth>nowMonth)throw Error('不能为尚未开始的学期生成总结');
 const months=Array.from({length:6},(_,i)=>shiftMonth(startMonth,i));
 const scheduledEnd=monthDates(months[5]).end;
 const activeMonths=months.filter(m=>m<=nowMonth);
 const through=asOf<=scheduledEnd?asOf:scheduledEnd;
 return {start:monthDates(startMonth).start,end:scheduledEnd,
  through,complete:asOf>scheduledEnd,months,activeMonths,
  startMonth,monthsReported:activeMonths.length};
}
export function summarizeSemester(period,monthRows){
 if(!period||!Array.isArray(period.activeMonths)||!Array.isArray(monthRows)||
  monthRows.length!==period.activeMonths.length)throw Error('学期月报有遗漏，不能生成总结');
 const received=new Map();
 for(const entry of monthRows){
  if(!entry||!period.activeMonths.includes(entry.month)||received.has(entry.month))
   throw Error('学期月报月份重复或越界');
  received.set(entry.month,verifyMonthlyRows(entry.rows));
 }
 const created=Object.fromEntries(CASE_KINDS.map(k=>[k,0]));
 const closed=Object.fromEntries(CASE_KINDS.map(k=>[k,0]));
 const actions=Object.fromEntries(WEEKLY_ACTIONS.map(k=>[k,0]));
 const monthly=[];
 for(const month of period.activeMonths){
  const v=received.get(month);
  if(!v)throw Error('学期有月份统计未能成功读取');
  for(const k of CASE_KINDS){created[k]+=v.created[k];closed[k]+=v.closed[k]}
  for(const a of WEEKLY_ACTIONS)actions[a]+=v.actions[a];
  monthly.push({month,newCases:v.createdTotal,closeActions:v.closedTotal,familyNew:v.familyCreated});
 }
 return {created,closed,actions,monthly,totalNew:actions['创建'],
  totalClose:actions['结案'],totalReply:actions['反馈'],totalNudge:actions['催办'],
  totalReopen:actions['退回'],familyNew:created['家校沟通'],familyClose:closed['家校沟通']};
}
export function semesterReportText(className,period,stats){
 if(typeof className!=='string'||!className.trim()||!stats||!period)
  throw Error('学期总结内容不完整');
 const lines=[
  className.trim()+'｜班级学期综合工作总结 · 工单部分',
  '设定学期：'+period.start+' 至 '+period.end,
  '统计截至：'+period.through+'（学校时间）',
  '数据完成情况：已核对 '+period.monthsReported+' / 6 个月'+(period.complete?'（设定周期结束）':'（当前学期尚未结束）'),
  '',
  '一、工作工单与处理情况',
  '新建工单：'+stats.totalNew+' 件',
  '结案操作：'+stats.totalClose+' 次',
  '处理反馈：'+stats.totalReply+' 次',
  '催办操作：'+stats.totalNudge+' 次',
  '退回补充：'+stats.totalReopen+' 次',
  '',
  '二、已统计月份各类新增工单',
  ...CASE_KINDS.map(k=>k+'：'+stats.created[k]+' 件'),
  '',
  '三、家校沟通工作跟进',
  '家校沟通工单新建：'+stats.familyNew+' 件',
  '家校沟通结案操作：'+stats.familyClose+' 次',
  '',
  '四、分月过程（已读取月份）',
  ...stats.monthly.map(v=>v.month+'：新增 '+v.newCases+' 件；结案操作 '+v.closeActions+' 次；家校跟进新增 '+v.familyNew+' 件'),
  '',
  '五、数据说明',
  '本节仅统计事件工单和对应处理历史，不能代表原始班务记录数量；六类班务按后续独立统计口径呈现。',
  '结案和催办均为操作次数，同一事件可能出现多次处理，不应直接计算完成率。',
  '本总结不含学生姓名、家长电话或沟通正文；学期未结束时，统计会随着业务发生继续变化。',
  '请班主任在正式提交前核对学校实际学期起止时间与原始业务台账。',
 ];
 return lines.join('\n');
}
