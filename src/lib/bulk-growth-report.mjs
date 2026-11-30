import {GROWTH_CATEGORIES,verifyGrowthSnapshot} from './student-growth-report.mjs';

/** Teacher-only, explicit small selection. Never silently omit a failed student. */
export const MAX_BULK_GROWTH=10;
export async function collectBulkGrowth(students,fetchPage,fetchSummary,{limit=MAX_BULK_GROWTH}={}){
 if(!Array.isArray(students)||!students.length||students.length>limit||limit>MAX_BULK_GROWTH||limit<1)
  throw Error('请先选择1至'+MAX_BULK_GROWTH+'名学生');
 if(typeof fetchPage!=='function'||typeof fetchSummary!=='function')throw Error('授权读取接口不可用');
 const seen=new Set();
 for(const student of students){
  if(!student?.id||seen.has(student.id))throw Error('学生名单存在重复或缺少身份标识');
  seen.add(student.id);
 }
 const output=[];
 for(const student of students){
  const sections=[];
  for(const section of GROWTH_CATEGORIES){
   const value=await fetchPage(student.id,section,1,5);
   if(value?.page!==1||value?.pageSize!==5||!Array.isArray(value.items)||
      value.items.length>5||!Number.isSafeInteger(value.count)||
      value.count<value.items.length)throw Error('学生档案分页核对失败，已停止整批导出');
   sections.push({section,count:value.count});
  }
  const summary=await fetchSummary(student.id);
  output.push(verifyGrowthSnapshot(student,sections,summary));
 }
 if(output.length!==students.length)throw Error('批量成长报告核对未完成');
 return output;
}
