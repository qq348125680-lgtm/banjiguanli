/** V7 RC - disposable local REAL Supabase Auth/RLS + attendance transaction.
 * Runs only under a NEW temporary local Supabase CLI project.
 * This file is NOT part of the Vite client bundle. It never contacts any cloud API.
 */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {isLoopbackSupabaseUrl} from './local-pilot-preflight.mjs';
import {validateLocalReadOnlyConfig,runLocalReadOnlyAcceptance} from './local-pilot-readonly-check.mjs';
import {createSafeWorkflow} from '../src/lib/safe-workflow.mjs';
import {simulateLostSuccessfulResponseOnce,expectUncertainOutcome} from './local-rc-transport-faults.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const root=join(here,'..');
const CLASS_A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CLASS_B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const A_STUDENTS=['aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000002'];
const B_STUDENTS=['bbbbbbbb-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000002'];
const roles=['OWNER','CADRE','OUTSIDER','REVOKED'];
const clientOptions={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};

export function parseLocalStatus(stdout){
 const entries={};
 for(const line of String(stdout).split(/\r?\n/)){
  const match=/^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
  if(match)entries[match[1]]=match[2].trim().replace(/^["']|["']$/g,'');
 }
 return entries;
}
export function checkLocalStatus(status){
 const url=status?.API_URL;
 const key=status?.PUBLISHABLE_KEY||status?.ANON_KEY;
 const adminKey=status?.SECRET_KEY||status?.SERVICE_ROLE_KEY;
 if(!isLoopbackSupabaseUrl(url)||!key||!adminKey)throw Error('CLI 本地服务地址或密钥不完整，拒绝任何初始化');
 if(key===adminKey)throw Error('浏览器密钥和管理员密钥不能相同');
 const u=new URL(url);
 if(!['http:','https:'].includes(u.protocol))throw Error('拒绝非本地 Supabase API');
 // The admin key is intentionally used ONLY to make fake users and rows in
 // this loopback stack; it is never placed into VITE_ variables or an artifact.
 return {url,key,adminKey};
}
function runCLI(cwd,args,timeout=120000){
 try{
  return execFileSync('supabase',args,{cwd,encoding:'utf8',
   timeout,maxBuffer:4*1024*1024,env:{...process.env,SUPABASE_YES:'1'},
   stdio:['ignore','pipe','pipe']});
 }catch(e){
  // CLI output may include secrets; do not echo stdout/stderr.
  throw Error('本地 Supabase CLI 命令 '+args.slice(0,2).join(' ')+' 失败；确认 Docker、CLI 与端口可用');
 }
}
function readOwnFile(name){return readFileSync(join(root,name),'utf8');}
function ephemeralMigratedFolder(){
 const cwd=mkdtempSync(join(tmpdir(),'v7-rc-synthetic-'));
 try{
  runCLI(cwd,['init']);
  const migrationDir=join(cwd,'supabase','migrations');
  // One CLI-generated migration avoids timestamp version collisions.
  const label='v7_rc_disposable_schema';
  runCLI(cwd,['migration','new',label]);
  const candidates=readdirSync(migrationDir).filter(f=>f.endsWith('_'+label+'.sql'));
  if(candidates.length!==1)throw Error('CLI 生成的本地迁移文件不唯一');
  writeFileSync(join(migrationDir,candidates[0]),[
    readOwnFile('tests/local-supabase/real-auth-schema.sql'),
    readOwnFile('sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql')
  ].join('\n\n'),'utf8');
  return cwd;
 }catch(e){rmSync(cwd,{recursive:true,force:true});throw e;}
}
function ensureSuccess(result,where){
 if(result?.error)throw Error(where+' 失败，拒绝继续验收');
 if(result?.data==null)throw Error(where+' 未返回确认结果');
 return result.data;
}
async function seedFakeAccountsAndRows(status){
 const admin=createClient(status.url,status.adminKey,clientOptions);
 const accounts={};
 for(const role of roles){
  const email='v7-'+role.toLowerCase()+'@example.invalid';
  const password='LOCAL-synthetic-'+randomBytes(22).toString('hex');
  const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(error||!data?.user?.id)throw Error('本地虚构 '+role+' Auth 账号创建失败');
  accounts[role]={email,password,id:data.user.id};
 }
 // A fifth unique AUTH user is used exclusively for cross-cadre concurrency.
 // The four mandatory acceptance identities above remain unchanged.
 const peerEmail='v7-peer@example.invalid';
 const peerPassword='LOCAL-synthetic-'+randomBytes(22).toString('hex');
 const peerCreated=await admin.auth.admin.createUser({
   email:peerEmail,password:peerPassword,email_confirm:true
 });
 if(peerCreated.error||!peerCreated.data?.user?.id)throw Error('第二名虚构干部 Auth 创建失败');
 accounts.PEER={email:peerEmail,password:peerPassword,id:peerCreated.data.user.id};
 const values=await admin.from('classes').insert([
  {id:CLASS_A,owner_id:accounts.OWNER.id,name:'A-虚构测试班'},
  {id:CLASS_B,owner_id:accounts.OUTSIDER.id,name:'B-虚构测试班'}
 ]).select('id');
 if(ensureSuccess(values,'创建两班').length!==2)throw Error('班级数异常');
 const rows=[
  ...A_STUDENTS.map((id,i)=>({id,class_id:CLASS_A,student_no:String(i+1).padStart(2,'0'),name:'A班虚构学生'+(i+1)})),
  ...B_STUDENTS.map((id,i)=>({id,class_id:CLASS_B,student_no:String(i+1).padStart(2,'0'),name:'B班虚构学生'+(i+1)}))
 ];
 if(ensureSuccess(await admin.from('students').insert(rows).select('id'),'创建四位虚构学生').length!==4)
  throw Error('测试学生数量异常');
 if(ensureSuccess(await admin.from('class_delegates').insert([
  {class_id:CLASS_A,user_id:accounts.CADRE.id,student_id:A_STUDENTS[0],duty:'班长',enabled:true},
  {class_id:CLASS_A,user_id:accounts.REVOKED.id,student_id:A_STUDENTS[1],duty:'已停用干部',enabled:false},
  {class_id:CLASS_A,user_id:accounts.PEER.id,student_id:A_STUDENTS[1],duty:'协作干部',enabled:true}
 ]).select('id'),'创建启用和停用干部').length!==3)throw Error('干部样本数异常');
 if(ensureSuccess(await admin.from('cadre_submissions').insert([
  {class_id:CLASS_A,student_id:A_STUDENTS[0],submitted_by:accounts.CADRE.id,
   entry_type:'考勤',occurred_on:'2026-11-27',details:{status:'迟到'},status:'待审核'},
  {class_id:CLASS_A,student_id:A_STUDENTS[1],submitted_by:accounts.REVOKED.id,
   entry_type:'考勤',occurred_on:'2026-11-28',details:{status:'缺勤'},status:'待审核'}
 ]).select('id'),'创建历史虚构考勤申请').length!==2)throw Error('历史申请数异常');
 return accounts;
}
function makeReadOnlyEnv(status,accounts){
 return {
  VITE_SUPABASE_URL:status.url,
  VITE_V7_CORE_PILOT:'true',
  VITE_ENABLE_WORKFLOW_WRITES:'false',
  VITE_V7_WRITE_GATE_ACKNOWLEDGED:'false',
  VITE_V7_ENABLE_CASE_WRITES:'false',
  VITE_V7_ENABLE_GUARDIAN_WRITES:'false',
  V7_LOCAL_MODE:'SYNTHETIC_READ_ONLY',
  V7_LOCAL_PUBLISHABLE_KEY:status.key,
  V7_LOCAL_CLASS_A_ID:CLASS_A,
  V7_LOCAL_CLASS_B_ID:CLASS_B,
  ...Object.fromEntries(roles.flatMap(role=>[
   ['V7_LOCAL_'+role+'_EMAIL',accounts[role].email],
   ['V7_LOCAL_'+role+'_PASSWORD',accounts[role].password]
  ]))
 };
}
async function businessTransactionSmoke(status,accounts){
 const open=()=>createClient(status.url,status.key,clientOptions);
 const owner=open(),cadre=open(),outsider=open(),revoked=open(),peer=open();
 const clients=[owner,cadre,outsider,revoked,peer];
 try{
  for(let i=0;i<roles.length;i++){
   const role=roles[i],a=accounts[role];
   const result=await clients[i].auth.signInWithPassword({email:a.email,password:a.password});
   if(result.error||result.data?.user?.id!==a.id)throw Error('事务阶段 '+role+' 登录失败');
  }
  const peerSignIn=await peer.auth.signInWithPassword({
   email:accounts.PEER.email,password:accounts.PEER.password
  });
  if(peerSignIn.error||peerSignIn.data?.user?.id!==accounts.PEER.id)
   throw Error('并发协作干部登录失败');
  const ownerFlow=createSafeWorkflow(owner),cadreFlow=createSafeWorkflow(cadre),peerFlow=createSafeWorkflow(peer);
  const before=await cadreFlow.verifySubmission({classId:CLASS_A,studentId:A_STUDENTS[0],date:'2026-12-02'});
  assert.equal(before.length,0,'虚构测试开始前不能有当日正式申请');
  const submitted=await cadreFlow.submit({classId:CLASS_A,studentId:A_STUDENTS[0],
    entryType:'考勤',date:'2026-12-02',status:'迟到',note:'本地虚构测试'});
  assert.equal(submitted.status,'待审核');
  const seen=await cadreFlow.verifySubmission({classId:CLASS_A,studentId:A_STUDENTS[0],date:'2026-12-02'});
  assert.equal(seen.length,1,'真实 Auth 用户未能核对已提交申请');
  const outsiderResult=await outsider.rpc('v7_review_attendance',{
   p_submission_id:submitted.id,p_action:'approve',p_note:'越权测试'});
  assert.equal(String(outsiderResult.error?.code),'42501','跨班班主任不应拥有审核权');
  const approved=await ownerFlow.review(submitted.id,'approve','确认虚构考勤');
  assert.equal(approved.posted,true);
  const reconciled=await ownerFlow.verifyReview({classId:CLASS_A,submissionId:submitted.id});
  assert.equal(reconciled.status,'已通过');
  const att=await owner.from('attendance').select('id',{count:'exact',head:true})
    .eq('student_id',A_STUDENTS[0]).eq('on_date','2026-12-02');
  if(att.error||att.count!==1)throw Error('批准后正式考勤没有恰好一条');
  let duplicateRejected=false;
  try{await cadreFlow.submit({classId:CLASS_A,studentId:A_STUDENTS[0],
    entryType:'考勤',date:'2026-12-02',status:'迟到'});}
  catch(e){duplicateRejected=e.code==='V7_ALREADY_SUBMITTED';}
  assert.equal(duplicateRejected,true,'重复提交没有被阻断');
  const reReview=await owner.rpc('v7_review_attendance',{
   p_submission_id:submitted.id,p_action:'approve',p_note:'重复审批测试'});
  assert.equal(String(reReview.error?.code),'23505','重复审批应被 SQLSTATE 23505 拒绝');

  const next=await cadreFlow.submit({classId:CLASS_A,studentId:A_STUDENTS[1],
   entryType:'考勤',date:'2026-12-03',status:'缺勤'});
  const rejected=await ownerFlow.review(next.id,'reject','测试驳回原因');
  assert.equal(rejected.posted,false);
  const checked=await ownerFlow.verifyReview({classId:CLASS_A,submissionId:next.id});
  assert.equal(checked.status,'已驳回');
  const absent=await owner.from('attendance').select('id',{count:'exact',head:true})
    .eq('student_id',A_STUDENTS[1]).eq('on_date','2026-12-03');
  if(absent.error||absent.count!==0)throw Error('驳回申请错误地生成正式考勤');
  // Simulate MOBILE RESPONSE LOSS only AFTER server commits the INSERT.
  // A second authenticated read must recover the row. Never retry the write.
  const lostSubmit=simulateLostSuccessfulResponseOnce({
   path:'/rest/v1/cadre_submissions'
  });
  const lostCadre=createClient(status.url,status.key,{
   ...clientOptions,global:{fetch:lostSubmit.fetch}
  });
  clients.push(lostCadre);
  const lostCadreLogin=await lostCadre.auth.signInWithPassword({
   email:accounts.CADRE.email,password:accounts.CADRE.password
  });
  if(lostCadreLogin.error)throw Error('模拟断网干部登录失败');
  await expectUncertainOutcome(()=>createSafeWorkflow(lostCadre).submit({
   classId:CLASS_A,studentId:A_STUDENTS[0],entryType:'考勤',
   date:'2026-12-06',status:'迟到'
  }),'考勤写入成功但回执丢失');
  assert.equal(lostSubmit.lostCount,1,'未模拟到成功写入后的回执丢失');
  const recoveredSubmit=await cadreFlow.verifySubmission({
   classId:CLASS_A,studentId:A_STUDENTS[0],date:'2026-12-06'
  });
  assert.equal(recoveredSubmit.length,1,'断网回执丢失后必须核对到恰好一条服务器申请');
  let noBlindRepeat=false;
  try{await cadreFlow.submit({
   classId:CLASS_A,studentId:A_STUDENTS[0],entryType:'考勤',
   date:'2026-12-06',status:'迟到'
  });}catch(e){noBlindRepeat=e.code==='V7_ALREADY_SUBMITTED';}
  assert.equal(noBlindRepeat,true,'断网后盲目重试未被历史申请检查阻断');

  // Same failure at the TEACHER approval RPC: response lost after the DB
  // transaction commits. Validate both approval and official attendance.
  const reviewTarget=await cadreFlow.submit({
   classId:CLASS_A,studentId:A_STUDENTS[1],entryType:'考勤',
   date:'2026-12-07',status:'病假'
  });
  const lostReview=simulateLostSuccessfulResponseOnce({
   path:'/rest/v1/rpc/v7_review_attendance'
  });
  const lostOwner=createClient(status.url,status.key,{
   ...clientOptions,global:{fetch:lostReview.fetch}
  });
  clients.push(lostOwner);
  const lostOwnerLogin=await lostOwner.auth.signInWithPassword({
   email:accounts.OWNER.email,password:accounts.OWNER.password
  });
  if(lostOwnerLogin.error)throw Error('模拟断网班主任登录失败');
  await expectUncertainOutcome(()=>createSafeWorkflow(lostOwner)
   .review(reviewTarget.id,'approve','虚构断网核对'),'审核已入账但回执丢失');
  assert.equal(lostReview.lostCount,1,'未模拟到成功审批后的回执丢失');
  const reviewRecovered=await ownerFlow.verifyReview({
   classId:CLASS_A,submissionId:reviewTarget.id
  });
  assert.equal(reviewRecovered.status,'已通过','审批断网后无法确认正式入账');
  const reviewOfficial=await owner.from('attendance').select('id',{count:'exact',head:true})
   .eq('student_id',A_STUDENTS[1]).eq('on_date','2026-12-07');
  if(reviewOfficial.error||reviewOfficial.count!==1)
   throw Error('审批结果未知时正式考勤必须是恰好一条');
  const reviewAgain=await owner.rpc('v7_review_attendance',{
   p_submission_id:reviewTarget.id,p_action:'approve',p_note:'不得重复审批'
  });
  assert.equal(String(reviewAgain.error?.code),'23505','审批回执丢失后的再次操作未被数据库阻断');
  console.log('PASS 服务器成功但手机丢失回执：考勤和审批均靠独立读取恢复，防止重复写入');

  // REAL concurrent requests from TWO DISTINCT authenticated delegates.
  // The unique pending attendance index must permit only one winner.
  const simultaneous=await Promise.allSettled([
   cadreFlow.submit({classId:CLASS_A,studentId:A_STUDENTS[1],
    entryType:'考勤',date:'2026-12-08',status:'迟到'}),
   peerFlow.submit({classId:CLASS_A,studentId:A_STUDENTS[1],
    entryType:'考勤',date:'2026-12-08',status:'迟到'})
  ]);
  const wins=simultaneous.filter(x=>x.status==='fulfilled');
  const losses=simultaneous.filter(x=>x.status==='rejected');
  assert.equal(wins.length,1,'两名不同干部并发应当只有一条提交成功');
  assert.equal(losses.length,1,'两名不同干部并发应当拒绝第二次提交');
  assert.equal(String(losses[0].reason?.code),'23505','并发失败原因必须是唯一约束，不可冒充网络成功');
  const pending=await owner.from('cadre_submissions')
   .select('id',{count:'exact',head:true})
   .eq('class_id',CLASS_A).eq('student_id',A_STUDENTS[1])
   .eq('entry_type','考勤').eq('occurred_on','2026-12-08')
   .eq('status','待审核');
  if(pending.error||pending.count!==1)throw Error('两干部并发后待审核记录不是恰好一条');
  await ownerFlow.review(wins[0].value.id,'approve','虚构双干部并发审核');
  const official=await owner.from('attendance').select('id',{count:'exact',head:true})
   .eq('student_id',A_STUDENTS[1]).eq('on_date','2026-12-08');
  if(official.error||official.count!==1)throw Error('两干部并发审批后正式考勤数量错误');

  // Two simultaneously signed-in owner sessions must not approve twice.
  const peerPending=await peerFlow.submit({
   classId:CLASS_A,studentId:A_STUDENTS[0],entryType:'考勤',
   date:'2026-12-09',status:'出勤'
  });
  const secondOwner=open();
  clients.push(secondOwner);
  const secondOwnerLogin=await secondOwner.auth.signInWithPassword({
   email:accounts.OWNER.email,password:accounts.OWNER.password
  });
  if(secondOwnerLogin.error)throw Error('第二浏览器班主任会话登录失败');
  const ownerPair=await Promise.allSettled([
   ownerFlow.review(peerPending.id,'approve','第一个审核会话'),
   createSafeWorkflow(secondOwner).review(peerPending.id,'approve','第二个审核会话')
  ]);
  const approvalWinners=ownerPair.filter(x=>x.status==='fulfilled');
  const approvalLosers=ownerPair.filter(x=>x.status==='rejected');
  assert.equal(approvalWinners.length,1,'双会话审核只能成功一次');
  assert.equal(approvalLosers.length,1,'双会话审核必须阻断第二次');
  assert.equal(String(approvalLosers[0].reason?.code),'23505','重复审核必须被数据库拒绝');
  const ownerPairPosted=await owner.from('attendance').select('id',{count:'exact',head:true})
   .eq('student_id',A_STUDENTS[0]).eq('on_date','2026-12-09');
  if(ownerPairPosted.error||ownerPairPosted.count!==1)throw Error('双会话审批后正式考勤数量错误');
  console.log('PASS 两个真实干部账号并发、两个班主任会话并发均只能生成一条正式考勤');
  const forbidden=await revoked.rpc('v7_cadre_roster',{p_class_id:CLASS_A});
  assert.equal(String(forbidden.error?.code),'42501','停用干部仍可读取花名册');

  // LIVE revocation with the ORIGINAL signed-in CADRE session: authorization
  // must consult enabled=false in DB, rather than cached JWT/UI state.
  const admin=createClient(status.url,status.adminKey,clientOptions);
  const disabled=await admin.from('class_delegates').update({enabled:false})
    .eq('class_id',CLASS_A).eq('user_id',accounts.CADRE.id).select('id,enabled');
  if(disabled.error||disabled.data?.length!==1||disabled.data[0].enabled!==false)
   throw Error('本地干部实时停用状态修改未生效');
  const session=await cadre.auth.getUser();
  assert.equal(session.data?.user?.id,accounts.CADRE.id,'验收必须使用停用前仍然有效的原会话');
  const afterRoster=await cadre.rpc('v7_cadre_roster',{p_class_id:CLASS_A});
  assert.equal(String(afterRoster.error?.code),'42501','停用后的旧 JWT 仍能调用花名册 RPC');
  const ownAfter=await cadre.from('cadre_submissions').select('id')
    .eq('class_id',CLASS_A).limit(20);
  if(ownAfter.error||ownAfter.data?.length!==0)
   throw Error('停用后旧会话仍能读取自身历史申请，RLS 已失效');
  const afterInsert=await cadre.from('cadre_submissions').insert({
    class_id:CLASS_A,student_id:A_STUDENTS[0],submitted_by:accounts.CADRE.id,
    entry_type:'考勤',occurred_on:'2026-12-04',details:{status:'迟到'},status:'待审核'
  }).select('id');
  assert.equal(String(afterInsert.error?.code),'42501','停用后旧会话仍能写入申请');
  const ownerHistory=await owner.from('cadre_submissions').select('id')
    .eq('id',submitted.id);
  if(ownerHistory.error||ownerHistory.data?.length!==1)
   throw Error('停用后班主任应继续保留已审核业务历史');
  console.log('PASS 原登录会话下实时停用干部：RPC、历史申请读取、再次写入均被数据库拒绝');
  console.log('PASS 本地真实 Auth 考勤提交→审批→正式记录、越权拒绝、重复阻断与驳回不入账');
 }finally{
  await Promise.allSettled(clients.map(c=>c.auth.signOut({scope:'local'})));
 }
}
export async function runEphemeralLocalE2e(){
 let folder=null;
 let stackInitialized=false;
 try{
  // Never request login, link, list, db dump/push/pull, or create remote project.
  folder=ephemeralMigratedFolder();
  stackInitialized=true; // stop ONLY our temporary, uniquely initialized project.
  runCLI(folder,['start'],600000);
  const status=checkLocalStatus(parseLocalStatus(runCLI(folder,['status','-o','env'])));
  const accounts=await seedFakeAccountsAndRows(status);
  const config=validateLocalReadOnlyConfig(makeReadOnlyEnv(status,accounts));
  await runLocalReadOnlyAcceptance(config);
  await businessTransactionSmoke(status,accounts);
  console.log('PASS V7 本地真实 Auth/RLS + 单条考勤事务已通过；云端与设备验收仍未执行');
 }finally{
  if(folder){
   if(stackInitialized) {
    try{runCLI(folder,['stop','--no-backup'],120000);}
    catch{console.error('本地测试容器清理未确认，请检查个人 Docker 列表');}
   }
   rmSync(folder,{recursive:true,force:true});
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await runEphemeralLocalE2e();}
 catch(e){console.error('V7 临时本地联调失败：'+e.message);process.exitCode=1;}
}
