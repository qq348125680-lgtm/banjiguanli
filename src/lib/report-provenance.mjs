/** Shared, privacy-conscious provenance for teacher-only generated reports. */
import {schoolToday,validateSchoolDate} from './case-deadline-model.mjs';

export function reportProvenance({type,scope,generatedOn=schoolToday(),sources,limitations}){
 if(!['student-growth','semester-cases','closed-archive'].includes(type))throw Error('未知报告类别');
 validateSchoolDate(generatedOn);
 if(typeof scope!=='string'||!scope.trim())throw Error('报告统计范围缺失');
 if(!Array.isArray(sources)||sources.length===0||sources.some(s=>typeof s!=='string'||!s.trim()))throw Error('报告数据来源缺失');
 if(typeof limitations!=='string'||!limitations.trim())throw Error('报告统计口径说明缺失');
 return Object.freeze({
  type,scope:scope.trim(),generatedOn,
  sources:Object.freeze([...sources]),limitations:limitations.trim()
 });
}
export function provenanceText(value){
 if(!value?.scope||!value.generatedOn||!Array.isArray(value.sources))throw Error('报告元数据不完整');
 return [
  '生成日期：'+value.generatedOn+'（学校时间）',
  '统计范围：'+value.scope,
  '数据来源：'+value.sources.join('、'),
  '口径说明：'+value.limitations
 ].join(String.fromCharCode(10));
}
