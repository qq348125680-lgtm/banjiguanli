/** Fail closed when verifying RLS with actual Auth JWTs in a disposable
 * Supabase test project. Never log returned rows or user identifiers.
 */
export function assertRestrictedRead(result,label){
 if(result?.error){
  if(String(result.error.code)==='42501')return 'denied';
  throw Error(label+'：读取失败，不能把未知网络/会话错误当作权限拒绝');
 }
 if(!Array.isArray(result?.data))throw Error(label+'：响应缺少可核对的列表');
 if(result.data.length!==0)throw Error(label+'：发现不应可见的业务行，权限验收失败');
 return 'empty';
}
export function assertOwnedSubmissionRows(result,accountId,classId){
 if(result?.error||!Array.isArray(result?.data))throw Error('班干部记录读取失败，无法完成权限验收');
 if(!accountId||!classId)throw Error('班干部身份或班级不明确');
 for(const row of result.data){
  if(row?.submitted_by!==accountId||row?.class_id!==classId)throw Error('班干部可以读取非本人或其他班级的申请，阻断正式版');
 }
 return result.data.length;
}
export function requireForeignSyntheticFixture(ownerRows,cadreId,classId){
 if(!Array.isArray(ownerRows)||!cadreId||!classId)throw Error('缺少班主任完整测试记录');
 const external=ownerRows.filter(row=>row?.class_id===classId&&row?.submitted_by&&row.submitted_by!==cadreId);
 if(external.length===0)throw Error('测试班没有其他账号提交的虚构申请，不能证明 RLS 是否隔离不同干部；请先在隔离库造样本');
 return new Set(external.map(row=>row.id));
}
export function assertNoForeignRows(cadreRows,foreignIds){
 if(!Array.isArray(cadreRows)||!(foreignIds instanceof Set)||foreignIds.size===0)throw Error('RLS 反向测试样本不完整');
 if(cadreRows.some(row=>foreignIds.has(row?.id)))throw Error('检测到跨干部泄露了另一账号的申请记录');
 return true;
}

export function assertOwnerActiveStudents(result,classId){
 if(result?.error||!Array.isArray(result?.data))throw Error('测试班主任无法直接读取本班学生记录，学生模块尚不可用');
 if(result.data.length<2)throw Error('测试班应至少有两名可见的虚构在读学生，不能用空表通过权限验收');
 for(const row of result.data){
  if(row?.class_id!==classId||!row?.id||row.archived_at!==null)throw Error('班主任的在读学生读取结果超出预期班级或包含归档数据');
 }
 return result.data.length;
}


/** PostgREST HEAD exact counts return data:null, unlike row-SELECT RLS tests.
 * A null count is UNKNOWN, not zero. Unexpected HTTP errors are not a denial.
 */
export function assertRestrictedExactCount(result,label){
 if(result?.error){
  if(String(result.error.code)==='42501')return 'denied';
  throw Error(label+'：直接计数失败，不能把其他错误当作 RLS 拒绝');
 }
 if(!Number.isSafeInteger(result?.count)||result.count<0)
  throw Error(label+'：未返回精确统计数量，不能假定没有越权数据');
 if(result.count!==0)throw Error(label+'：读取到不属于当前账号的业务记录，阻断上线');
 return 'empty';
}
/** A negative RLS control is meaningful only if the legitimate owner sees
 * at least one synthetic row of every category in the SAME date window.
 */
export function assertPositiveBusinessFixtures(summary,label,kinds){
 if(!summary?.counts||!Array.isArray(kinds)||!kinds.length)
  throw Error(label+'：六类虚构样本不完整');
 for(const kind of kinds){
  if(!Number.isSafeInteger(summary.counts[kind])||summary.counts[kind]<1)
   throw Error(label+'：'+kind+'必须至少有一条最近日期的虚构记录，不能用空表通过 RLS 验收');
 }
 return true;
}

/** Require a *real disabled* delegation, not merely an absent row. Otherwise
 * the test can pass without proving that the same account was once a cadre.
 * Read-only inspection; this helper never creates or changes a delegation.
 */
export function assertDisabledDelegationFixture(result,classId,userId){
 if(!classId||!userId||result?.error||!Array.isArray(result?.data))
  throw Error('停用干部授权记录不可核对，禁止宣称已验证权限撤销');
 if(result.data.length!==1)throw Error('必须存在且只存在一条停用干部授权记录');
 const row=result.data[0];
 if(!row?.id||row.class_id!==classId||row.user_id!==userId||row.enabled!==false)
  throw Error('测试账号没有与本班匹配的 enabled=false 停用记录');
 return true;
}
