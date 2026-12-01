/** Teacher-only six-category semester totals; exact server counts, no case duplication. */
import {CLASS_RECORD_KINDS,validateRecordDates} from './class-records.mjs';

export const SEMESTER_BUSINESS_KINDS=Object.freeze([...CLASS_RECORD_KINDS]);

function validCount(count){
 return Number.isSafeInteger(count)&&count>=0;
}

/** Locks an already generated report to exactly its selected date range. */
export function semesterScopeKey(period){
 if(!period?.start||!period?.through)throw Error('学期范围缺失');
 validateRecordDates(period.start,period.through);
 return period.start+'|'+period.through;
}
/** The backend restricts queries to current, non-archived students only. */
export function verifySemesterBusinessCounts(raw,period){
 if(!period||typeof period.start!=='string'||typeof period.through!=='string')throw Error('学期统计范围缺失');
 validateRecordDates(period.start,period.through);
 if(!raw||raw.startOn!==period.start||raw.endOn!==period.through)
  throw Error('班务统计结果与选择的学期范围不一致');
 if(!validCount(raw.currentRosterCount))throw Error('在读学生数量未可靠取得');
 if(!raw.counts||typeof raw.counts!=='object'||Array.isArray(raw.counts))throw Error('六类班务统计数据缺失');
 const keys=Object.keys(raw.counts);
 if(keys.length!==SEMESTER_BUSINESS_KINDS.length||keys.some(k=>!SEMESTER_BUSINESS_KINDS.includes(k)))
  throw Error('六类班务统计分类缺失或出现额外分类');
 /** @type {Record<string,number>} */
 const counts={};
 for(const kind of SEMESTER_BUSINESS_KINDS){
  if(!Object.hasOwn(raw.counts,kind)||!validCount(raw.counts[kind]))
   throw Error('班务统计缺少可靠的'+kind+'精确计数');
  counts[kind]=raw.counts[kind];
 }
 const total=Object.values(counts).reduce((sum,n)=>sum+n,0);
 if(!Number.isSafeInteger(total))throw Error('班务记录总量超出安全整数范围');
 return {startOn:raw.startOn,endOn:raw.endOn,counts,
  currentRosterCount:raw.currentRosterCount,recordTotal:total};
}
export function semesterBusinessText(summary){
 if(!summary?.counts||!validCount(summary.recordTotal)||!validCount(summary.currentRosterCount))
  throw Error('综合班务统计未完成核对');
 if(SEMESTER_BUSINESS_KINDS.some(k=>!validCount(summary.counts[k]))||
    Object.keys(summary.counts).length!==SEMESTER_BUSINESS_KINDS.length)
  throw Error('六类班务统计不能含缺失或未知分类');
 const actualTotal=SEMESTER_BUSINESS_KINDS.reduce((sum,k)=>sum+summary.counts[k],0);
 if(actualTotal!==summary.recordTotal)throw Error('报告正文数量与核对总数不一致');
 validateRecordDates(summary.startOn,summary.endOn);
 return [
  '六类业务记录（按发生日期统计，当前在读学生）',
  ...SEMESTER_BUSINESS_KINDS.map(k=>k+'：'+summary.counts[k]+' 条'),
  '六类记录数量之和：'+summary.recordTotal+' 条',
  '当前在读学生：'+summary.currentRosterCount+' 人（并非学期内去重参与人数）',
  '统计口径：'+summary.startOn+' 至 '+summary.endOn+'。仅包含当前在读名单能关联的记录；已归档和离班学生历史未纳入。',
  '说明：请假按开始日期、值日按值日日期、家校沟通按联系日期计数。不同类别记录可能描述同一事项；不能相加为独立事件数。',
  '与事件工单统计分别呈现，不将工单数计入上述六类记录。'
 ].join(String.fromCharCode(10));
}
