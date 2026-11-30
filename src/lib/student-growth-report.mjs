/** Private teacher print summary built only from exact-count authorised reads.
 * This is a record overview, not a behavioural or academic evaluation.
 */
export const GROWTH_CATEGORIES=Object.freeze(['考勤','请假','违纪','积分','值日','家校沟通']);
export const GROWTH_CASE_STATUSES=Object.freeze(['待分派','处理中','待复核','已结案']);
function safeCount(n){
 if(!Number.isSafeInteger(n)||n<0)throw Error('存在未读取成功的学生记录数量，不能生成成长报告');
 return n;
}
export function verifyGrowthSnapshot(student,sections,caseSummary){
 if(!student||typeof student.id!=='string'||!student.name?.trim())
  throw Error('学生身份信息缺失');
 if(!Array.isArray(sections)||sections.length!==GROWTH_CATEGORIES.length)
  throw Error('六类成长数据不完整');
 /** @type {Record<string,number>} */
 const counts={};
 for(const result of sections){
  if(!result||!GROWTH_CATEGORIES.includes(result.section)||Object.hasOwn(counts,result.section))
   throw Error('学生档案分类有缺失或重复');
  counts[result.section]=safeCount(result.count);
 }
 for(const kind of GROWTH_CATEGORIES)if(!Object.hasOwn(counts,kind))
  throw Error('学生档案分类有缺失');
 if(!caseSummary||typeof caseSummary.counts!=='object')
  throw Error('事件工单统计尚未成功读取');
 /** @type {Record<string,number>} */
 const statuses={};
 for(const st of GROWTH_CASE_STATUSES)statuses[st]=safeCount(caseSummary.counts[st]);
 const total=Object.values(statuses).reduce((sum,n)=>sum+n,0);
 if(safeCount(caseSummary.total)!==total)
  throw Error('学生跟进工单状态数量不一致');
 return {studentId:student.id,name:student.name.trim(),studentNo:student.student_no??'',
  counts,recordTotal:Object.values(counts).reduce((sum,n)=>sum+n,0),
  cases:statuses,caseTotal:total};
}
export function growthReportText(className,snapshot,generatedOn){
 if(typeof className!=='string'||!className.trim())throw Error('班级名称缺失');
 if(!snapshot||!snapshot.studentId||!snapshot.name)throw Error('学生报告尚未核验');
 if(typeof generatedOn!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(generatedOn))
  throw Error('报告日期无效');
 return [
  '学生个人成长档案 · 业务记录概览',
  '班级：'+className.trim(),
  '学生：'+snapshot.name,
  '学号：'+(snapshot.studentNo||'未提供'),
  '生成日期：'+generatedOn+'（学校时间）',
  '',
  '一、六类业务记录',
  ...GROWTH_CATEGORIES.map(k=>k+'：'+snapshot.counts[k]+' 条'),
  '六类记录合计：'+snapshot.recordTotal+' 条（各类别数量相加，非独立事件数）',
  '',
  '二、跟进工单办理情况',
  ...GROWTH_CASE_STATUSES.map(k=>k+'：'+snapshot.cases[k]+' 件'),
  '工单合计：'+snapshot.caseTotal+' 件',
  '',
  '三、口径说明',
  '本报告根据当前已授权的六类业务记录和事件工单精确计数生成，不包含家庭谈话正文、家长电话或联系方式。',
  '工单可能跟进上述业务记录，禁止将工单数量与原业务记录数量相加作为独立事件数。',
  '记录统计不等于成绩、品行或成长水平评价；需要评价性结论时，应由班主任结合事实独立核实。',
  '本报告仅供班主任内部工作核对，生成后如记录发生变化，应重新读取生成。',
 ].join('\n');
}
