/** Teacher-authored semester notes remain in React memory, not database or storage.
 * They are clearly separated from server-verified figures in all exports.
 */
export const SEMESTER_NOTE_FIELDS=Object.freeze([
 Object.freeze({key:'calendar',label:'校历及统计范围补充说明',max:240}),
 Object.freeze({key:'highlights',label:'本学期主要工作与亮点',max:800}),
 Object.freeze({key:'challenges',label:'需要改进的问题',max:800}),
 Object.freeze({key:'nextSteps',label:'下学期工作计划',max:800})
]);
const LF=String.fromCharCode(10);
export function validateSemesterNotes(notes){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))throw Error('班主任补充说明无效');
 /** @type {Record<string,string>} */
 const entries={};
 for(const field of SEMESTER_NOTE_FIELDS){
  const value=notes[field.key]??'';
  if(typeof value!=='string'||value.length>field.max)throw Error(field.label+'字数超出限制');
  entries[field.key]=value.replace(/\r\n?/g,LF).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').trim();
 }
 return entries;
}
/** Preserve verified report text verbatim. Never turn manual notes into generated conclusions. */
export function composeSemesterReport(verifiedText,notes){
 if(typeof verifiedText!=='string'||!verifiedText.trim())throw Error('尚未核对学期统计，不能导出');
 const checked=validateSemesterNotes(notes);
 const supplied=SEMESTER_NOTE_FIELDS.filter(field=>checked[field.key]);
 if(!supplied.length)return verifiedText;
 return verifiedText+LF+LF+'八、班主任工作补充（人工填写，非系统自动评价）'+LF+
  supplied.map(field=>field.label+'：'+LF+checked[field.key]).join(LF+LF)+LF+
  '人工补充内容仅随本次导出/打印，不自动保存到学校业务数据库。';
}
/** Each bar is a documented month-level count; not a percentage or case close rate. */
export function semesterTrend(monthly){
 if(!Array.isArray(monthly)||monthly.length>12)throw Error('分月趋势范围不合法');
 const seen=new Set();
 const rows=monthly.map((row,i)=>{
  if(!row||typeof row.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.month)||
   seen.has(row.month)||!Number.isSafeInteger(row.newCases)||row.newCases<0||
   !Number.isSafeInteger(row.closeActions)||row.closeActions<0)throw Error('分月统计无法核对');
  if(i>0&&row.month<=monthly[i-1].month)throw Error('分月统计顺序不一致');
  seen.add(row.month);
  return {month:row.month,newCases:row.newCases,closeActions:row.closeActions};
 });
 const scale=Math.max(1,...rows.flatMap(r=>[r.newCases,r.closeActions]));
 return rows.map(row=>({...row,newPct:Math.round(row.newCases/scale*100),
  closePct:Math.round(row.closeActions/scale*100)}));
}
