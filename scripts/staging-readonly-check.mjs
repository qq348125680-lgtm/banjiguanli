import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {validateStagingReadOnlyTarget} from '../src/lib/staging-target-guard.mjs';
import {createReadOnlyBridge} from '../src/lib/supabase-readonly-adapter.mjs';
import {createSafeWorkflow} from '../src/lib/safe-workflow.mjs';
import {assertRestrictedRead,assertOwnedSubmissionRows,requireForeignSyntheticFixture,assertNoForeignRows,assertOwnerActiveStudents,assertRestrictedExactCount,assertPositiveBusinessFixtures} from '../src/lib/staging-access-assertions.mjs';
import {CLASS_RECORDS,CLASS_RECORD_KINDS} from '../src/lib/class-records.mjs';
import {schoolToday,addSchoolDays} from '../src/lib/case-deadline-model.mjs';
import {verifySemesterBusinessCounts,SEMESTER_BUSINESS_KINDS} from '../src/lib/class-semester-business-summary.mjs';

// Deliberately no INSERT, UPDATE, DELETE, UPSERT or audit writes.
// Never log account credentials, tokens, student names or private rows.
const env=process.env;
const config=validateStagingReadOnlyTarget({
 mode:env.V7_STAGING_MODE,
 url:env.V7_STAGING_URL,
 expectedRef:env.V7_STAGING_EXPECTED_REF,
 excludedRefs:env.V7_STAGING_EXCLUDED_REFS,
 publishableKey:env.V7_STAGING_PUBLISHABLE_KEY,
 classId:env.V7_STAGING_CLASS_ID,
 otherClassId:env.V7_STAGING_OTHER_CLASS_ID
});
const authAccounts=[
 ['owner',env.V7_STAGING_OWNER_EMAIL,env.V7_STAGING_OWNER_PASSWORD],
 ['cadre',env.V7_STAGING_CADRE_EMAIL,env.V7_STAGING_CADRE_PASSWORD],
 ['outsider',env.V7_STAGING_OUTSIDER_EMAIL,env.V7_STAGING_OUTSIDER_PASSWORD],
 ['revoked',env.V7_STAGING_REVOKED_EMAIL,env.V7_STAGING_REVOKED_PASSWORD]
];
for(const [role,email,password] of authAccounts){
 if(typeof email!=='string'||!email.includes('@')||typeof password!=='string'||password.length<8)
  throw Error('缺少 '+role+' 对应的独立测试账号，测试已停止');
}
const openClient=()=>createClient(config.url,env.V7_STAGING_PUBLISHABLE_KEY,{
 auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
const owner=openClient(),cadre=openClient(),outsider=openClient(),revoked=openClient(),anon=openClient();
const clients=[owner,cadre,outsider,revoked];
try{
 const ids=[];
 for(let i=0;i<authAccounts.length;i++){
  const [role,email,password]=authAccounts[i];
  const {data,error}=await clients[i].auth.signInWithPassword({email,password});
  if(error||!data?.user?.id)throw Error('独立测试账号 '+role+' 登录失败，停止验收');
  ids.push(data.user.id);
 }
 assert.equal(new Set(ids).size,4,'四个测试账号必须相互独立');
 const ownerReader=createReadOnlyBridge(owner),cadreReader=createReadOnlyBridge(cadre),outsiderReader=createReadOnlyBridge(outsider),revokedReader=createReadOnlyBridge(revoked);
 const ownerClasses=await ownerReader.authorizedClasses();
 assert.ok(ownerClasses.owned.some(c=>c.id===config.classId),'测试班主任未拥有指定 A 班');
 const cadreClasses=await cadreReader.authorizedClasses();
 assert.ok(cadreClasses.delegated.some(c=>c.class_id===config.classId),'测试班干部未被启用授权到指定 A 班');
 assert.ok(!cadreClasses.owned.some(c=>c.id===config.classId),'班干部账号不应兼有目标班班主任身份');
 assert.ok(!cadreClasses.delegated.some(c=>c.class_id===config.otherClassId),'班干部不应得到指定 B 班授权');
 assert.ok(!ownerClasses.owned.some(c=>c.id===config.otherClassId),'A 班班主任不能兼任 B 班班主任；需保持跨班正反对照');
 const outsiderClasses=await outsiderReader.authorizedClasses();
 assert.ok(!outsiderClasses.owned.some(c=>c.id===config.classId)&&!outsiderClasses.delegated.some(c=>c.class_id===config.classId),'B 班账号意外拥有 A 班权限');
 assert.ok(outsiderClasses.owned.some(c=>c.id===config.otherClassId),'B 班必须由第三名独立测试账号管理，确保跨班负例不是空班');
 // The fourth account is a *previously granted* A-class cadre fixture. It
 // must have a real disabled delegate row, not merely lack a delegation.
 // This is a static post-revocation check: no grant/revoke mutation is performed.
 const disabledRows=await owner.from('class_delegates')
  .select('id,class_id,user_id,enabled')
  .eq('class_id',config.classId).eq('user_id',ids[3]).limit(10);
 if(disabledRows.error||!Array.isArray(disabledRows.data)||disabledRows.data.length!==1||
    disabledRows.data[0].class_id!==config.classId||disabledRows.data[0].user_id!==ids[3]||
    disabledRows.data[0].enabled!==false)
  throw Error('A 班停用账号必须在隔离库保留一条真实 enabled=false 的授权记录');
 const revokedClasses=await revokedReader.authorizedClasses();
 assert.ok(revokedClasses.owned.every(c=>c.id!==config.classId&&c.id!==config.otherClassId),
  '停用测试干部不能同时拥有 A/B 班的班主任身份');
 assert.ok(!revokedClasses.delegated.some(c=>c.class_id===config.classId||c.class_id===config.otherClassId),
  '已停用班干部仍被列入已启用授权，阻断正式版');
 const blockedRoster=await revoked.rpc('v7_cadre_roster',{p_class_id:config.classId});
 assert.equal(String(blockedRoster.error?.code),'42501',
  '已停用班干部必须被数据库花名册 RPC 以权限错误拒绝');
 const revokedDirectStudents=await revoked.from('students')
  .select('id,class_id').eq('class_id',config.classId).limit(100);
 assertRestrictedRead(revokedDirectStudents,'已停用干部直接读取 A 班学生');
 console.log('PASS: 四个账号身份各异，A 班停用干部存在真实禁用授权行且无法再读取花名册');

 const ownerRoster=await createSafeWorkflow(owner).roster(config.classId);
 const cadreRoster=await createSafeWorkflow(cadre).roster(config.classId);
 assert.ok(Array.isArray(ownerRoster)&&Array.isArray(cadreRoster),'RPC 返回了不合法的测试花名册');
 assert.ok(ownerRoster.length>=2 && ownerRoster.length<=300,'测试班至少应有两名、最多300名虚构学生');
 assert.deepEqual(new Set(cadreRoster.map(r=>r.student_id)),new Set(ownerRoster.map(r=>r.student_id)),'班干部花名册与班主任不一致');
 const allowed=new Set(['student_id','student_no','student_name']);
 for(const row of [...ownerRoster,...cadreRoster]){
  assert.ok(row.student_id&&typeof row.student_name==='string','测试花名册缺少必要字段');
  assert.ok(Object.keys(row).every(k=>allowed.has(k)),'花名册 RPC 泄漏了超出允许范围的字段');
 }
 console.log('PASS: A 班花名册仅含学号、姓名、学生 UUID；不同账号结果一致');
 // Positive control: RPC runs as SECURITY DEFINER; verify that the real
 // class owner ALSO has expected direct students SELECT RLS privileges.
 const ownerDirectStudents=await owner.from('students')
  .select('id,class_id,archived_at')
  .eq('class_id',config.classId).is('archived_at',null).limit(100);
 assertOwnerActiveStudents(ownerDirectStudents,config.classId);
 console.log('PASS: A 班班主任可直接读到至少两名虚构在读学生（非仅靠高权限 RPC）');
 // B class must have its own positive fixture to make cross-class denial meaningful.
 const bDirect=await outsider.from('students').select('id,class_id,archived_at')
  .eq('class_id',config.otherClassId).is('archived_at',null).limit(100);
 assertOwnerActiveStudents(bDirect,config.otherClassId);
 const ownerToB=await owner.from('students').select('id,class_id')
  .eq('class_id',config.otherClassId).limit(100);
 assertRestrictedRead(ownerToB,'A 班班主任读取 B 班学生');
 console.log('PASS: B 班确实存在至少两名虚构在读学生，而 A 班班主任无法越权读取');
 const prohibited=[
  ['跨班',await cadre.rpc('v7_cadre_roster',{p_class_id:config.otherClassId})],
  ['无关账号',await outsider.rpc('v7_cadre_roster',{p_class_id:config.classId})],
  ['未登录账号',await anon.rpc('v7_cadre_roster',{p_class_id:config.classId})]
 ];
 for(const [label,result] of prohibited)assert.ok(result.error,'未阻止 '+label+' 调用花名册 RPC');
 console.log('PASS: 跨班、无关账号及未登录账号均被服务端拒绝');
 const ownRecords=await ownerReader.submissionsForOwner(config.classId,{page:1,pageSize:5});
 const cadreRecords=await cadreReader.mySubmissions(config.classId,{page:1,pageSize:5});
 assert.ok(Array.isArray(ownRecords.items)&&Array.isArray(cadreRecords.items),'业务记录读取失败');
 assert.ok(cadreRecords.items.every(r=>r.class_id===config.classId),'干部记录越过了班级范围');
 console.log('PASS: 班主任与班干部可在授权范围安全读取申请记录');
 // Negative checks must query exposed tables directly, not only client helpers
 // that add their own filters. Otherwise a missing RLS policy would go unseen.
 const negativeReads=await Promise.all([
  cadre.from('students').select('id,class_id').eq('class_id',config.classId).limit(100),
  cadre.from('students').select('id,class_id').eq('class_id',config.otherClassId).limit(100),
  outsider.from('students').select('id,class_id').eq('class_id',config.classId).limit(100),
  anon.from('students').select('id,class_id').eq('class_id',config.classId).limit(100),
  cadre.from('class_delegates').select('id,class_id').eq('class_id',config.otherClassId).limit(100),
  outsider.from('cadre_submissions').select('id,class_id').eq('class_id',config.classId).limit(100),
  anon.from('cadre_submissions').select('id,class_id').eq('class_id',config.classId).limit(100)
 ]);
 const negativeLabels=['干部直接读取A班学生','干部读取B班学生','无关账号读取A班学生','匿名读取A班学生','干部读取B班干部','无关账号读取A班申请','匿名读取A班申请'];
 negativeReads.forEach((result,index)=>assertRestrictedRead(result,negativeLabels[index]));
 console.log('PASS: 直接对七条高风险 RLS 路径执行反向查询，未发现不应访问的记录');
 // A nonempty foreign submission is mandatory: testing only an empty table
 // cannot prove owner/delegate row isolation.
 const [ownerDirect,cadreDirect]=await Promise.all([
  owner.from('cadre_submissions').select('id,class_id,submitted_by').eq('class_id',config.classId).limit(100),
  cadre.from('cadre_submissions').select('id,class_id,submitted_by').eq('class_id',config.classId).limit(100)
 ]);
 if(ownerDirect.error||!Array.isArray(ownerDirect.data))throw Error('班主任无法读取隔离测试申请样本');
 const foreignIds=requireForeignSyntheticFixture(ownerDirect.data,ids[1],config.classId);
 if(!ownerDirect.data.some(row=>row.submitted_by===ids[1]))throw Error('测试班缺少由当前干部提交的虚构申请，无法验证干部正向读取权限');
 if(assertOwnedSubmissionRows(cadreDirect,ids[1],config.classId)<1)throw Error('班干部无法读取自己的虚构申请，不能据此宣称权限功能正常');
 
 assertNoForeignRows(cadreDirect.data,foreignIds);
 console.log('PASS: 利用另一测试账号的虚构申请，证明班干部无法越权读取他人的记录');
 // Read-only smoke: all six existing business categories are queryable by the
 // correctly authorized teacher, with an explicit date window and exact counts.
 const through=schoolToday(),startOn=addSchoolDays(through,-30);
 const scope={start:startOn,through};
 for(const [who,reader,cid] of [['A',ownerReader,config.classId],['B',outsiderReader,config.otherClassId]]){
  const raw=await reader.classSemesterCountsForOwner(cid,startOn,through);
  const checked=verifySemesterBusinessCounts(raw,scope);
  assert.ok(checked.currentRosterCount>=2,'测试'+who+'班在读人数不足，不能确认六类统计范围');
  assert.deepEqual(Object.keys(checked.counts),[...SEMESTER_BUSINESS_KINDS],'六类学期统计缺项');
  assertPositiveBusinessFixtures(checked,who+'班',SEMESTER_BUSINESS_KINDS);
 }
 // Direct business-table queries bypass the UI guards and verify RLS itself.
 // Each queried class has one or more positive synthetic rows in EVERY category.
 const directNegative=[
  ['A 班班主任读取 B 班',owner,bDirect.data,config.otherClassId],
  ['A 班班干部读取 B 班',cadre,bDirect.data,config.otherClassId],
  ['B 班班主任读取 A 班',outsider,ownerDirectStudents.data,config.classId],
  ['匿名账号读取 A 班',anon,ownerDirectStudents.data,config.classId],
  ['已停用干部读取 A 班',revoked,ownerDirectStudents.data,config.classId]
 ];
 for(const [label,client,students,cid] of directNegative){
  const memberIds=students.map(row=>row.id);
  for(const kind of CLASS_RECORD_KINDS){
   const def=CLASS_RECORDS[kind];
   let q=client.from(def.table).select('id',{head:true,count:'exact'})
    .in('student_id',memberIds).gte(def.date,startOn).lte(def.date,through);
   if(def.classScoped)q=q.eq('class_id',cid);
   assertRestrictedExactCount(await q,label+' / '+kind);
  }
 }
 console.log('PASS: A/B 班六类业务均有正向虚构样本；30 条跨班、匿名与停用干部直接 HEAD 精确计数均受 RLS 限制');
 await assert.rejects(()=>cadreReader.classSemesterCountsForOwner(config.classId,startOn,through),'干部不能查看班主任的全班学期报表');
 await assert.rejects(()=>ownerReader.classSemesterCountsForOwner(config.otherClassId,startOn,through),'A 班班主任不能查看 B 班综合报表');
 await assert.rejects(()=>outsiderReader.classSemesterCountsForOwner(config.classId,startOn,through),'B 班班主任不能查看 A 班综合报表');
 await assert.rejects(()=>revokedReader.classSemesterCountsForOwner(config.classId,startOn,through),'已停用干部不能查看 A 班综合报表');
 console.log('PASS: 两个独立虚构班的六类业务精确计数查询可用，跨角色/跨班报表被拒绝');
 console.log('STAGING READ-ONLY PARTIAL ACCEPTANCE PASS. NO WRITES. Static disabled delegation checked; live revoke transition, transactions, and device tests remain release blockers.');
}finally{
 await Promise.allSettled(clients.map(c=>c.auth.signOut()));
}
