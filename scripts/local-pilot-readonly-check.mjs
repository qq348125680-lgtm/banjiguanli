/** V7 RC | local Supabase Auth + PostgREST/RLS read-only acceptance.
 * Only 127.0.0.1/localhost/[::1] with an explicit port is allowed.
 * No data modification, admin API, service_role, or project creation.
 */
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {checkPilotEnvironment} from './local-pilot-preflight.mjs';
import {assertRestrictedRead, assertDisabledDelegationFixture, assertOwnedSubmissionRows, requireForeignSyntheticFixture, assertNoForeignRows, assertOwnerActiveStudents} from '../src/lib/staging-access-assertions.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES=['OWNER','CADRE','OUTSIDER','REVOKED'];
const onlyKeys=new Set(['student_id','student_no','student_name']);
function requiredUuid(value){return typeof value==='string'&&UUID.test(value);}
function safePublicKey(key){
 if(typeof key!=='string'||!key.trim()||/\s/.test(key)||/service_role|sb_secret_/i.test(key))return false;
 if(key.startsWith('sb_publishable_'))return key.length>15;
 if(key.split('.').length!==3)return false;
 try{
  const jwt=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString('utf8'));
  return jwt.role==='anon';
 }catch{return false;}
}
export function validateLocalReadOnlyConfig(env) {
 const flags=checkPilotEnvironment(env);
 const problems=[...flags.errors];
 if(env.V7_LOCAL_MODE!=='SYNTHETIC_READ_ONLY')
  problems.push('V7_LOCAL_MODE 必须为 SYNTHETIC_READ_ONLY');
 if(!safePublicKey(env.V7_LOCAL_PUBLISHABLE_KEY))
  problems.push('必须使用本地 anon/publishable key，拒绝任何 service_role/secret key');
 if(!requiredUuid(env.V7_LOCAL_CLASS_A_ID)||!requiredUuid(env.V7_LOCAL_CLASS_B_ID)
    ||env.V7_LOCAL_CLASS_A_ID===env.V7_LOCAL_CLASS_B_ID)
  problems.push('必须配置两个不同的虚构班级 UUID');
 const accounts=ROLES.map(role=>{
  const email=env['V7_LOCAL_'+role+'_EMAIL'];
  const password=env['V7_LOCAL_'+role+'_PASSWORD'];
  if(typeof email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||
    typeof password!=='string'||password.length<8)
   problems.push(role+' 测试账号缺失或格式无效');
  return {role,email,password};
 });
 const emails=accounts.map(a=>a.email?.toLowerCase());
 if(new Set(emails).size!==ROLES.length)problems.push('四个测试账号邮箱必须不同');
 if(problems.length)throw Error('V7 本地只读验收启动拒绝：\n'+problems.map(s=>' - '+s).join('\n'));
 return {url:env.VITE_SUPABASE_URL,key:env.V7_LOCAL_PUBLISHABLE_KEY,
  classA:env.V7_LOCAL_CLASS_A_ID,classB:env.V7_LOCAL_CLASS_B_ID,accounts};
}

async function dataRows(promise,label){
 const {data,error}=await promise;
 if(error||!Array.isArray(data))throw Error(label+'：服务器读取失败，不能误判验收通过');
 return data;
}
function restricted(response,label) {
 assertRestrictedRead(response,label);
}
function rpcDenied(response,label) {
 if(String(response?.error?.code)!=='42501')
  throw Error(label+'：必须明确返回 SQLSTATE 42501，而不能是成功或网络错误');
}
function inspectRoster(rows,label){
 if(!Array.isArray(rows)||rows.length<2||rows.length>300)throw Error(label+'：至少两名虚构在读学生');
 for(const row of rows){
  if(!row?.student_id||typeof row.student_name!=='string'||
   Object.keys(row).some(key=>!onlyKeys.has(key)))
   throw Error(label+'：返回缺字段或过量敏感字段');
 }
 return new Set(rows.map(r=>r.student_id));
}

/** Injectable client factory supports deterministic unit tests; no service role. */
export async function runLocalReadOnlyAcceptance(config,create=openClient){
 const clients=Array.from({length:5},()=>create(config.url,config.key));
 const [owner,cadre,outsider,revoked,anon]=clients;
 const [a,b]=[config.classA,config.classB];
 try{
  const ids={};
  for(let i=0;i<4;i++){
   const user=config.accounts[i],client=clients[i];
   const res=await client.auth.signInWithPassword({email:user.email,password:user.password});
   if(res.error||!res.data?.user?.id)throw Error(user.role+' 测试账号无法登录');
   const fresh=await client.auth.getUser();
   if(fresh.error||fresh.data?.user?.id!==res.data.user.id)
    throw Error(user.role+' Auth 身份复查失败');
   ids[user.role]=res.data.user.id;
  }
  assert.equal(new Set(Object.values(ids)).size,4,'需要四个真实且不同的 Auth UID');

  const ownedA=await dataRows(owner.from('classes').select('id,owner_id').eq('id',a).limit(2),'A 班所有权');
  const ownedB=await dataRows(outsider.from('classes').select('id,owner_id').eq('id',b).limit(2),'B 班所有权');
  assert.equal(ownedA.length,1,'A 班班主任没有 A 班所有权');
  assert.equal(ownedA[0].owner_id,ids.OWNER,'A 班班主任身份与所有权不符');
  assert.equal(ownedB.length,1,'B 班主任没有 B 班所有权');
  assert.equal(ownedB[0].owner_id,ids.OUTSIDER,'B 班主任身份与所有权不符');
  restricted(await owner.from('classes').select('id').eq('id',b),'A 班班主任查看 B 班');
  restricted(await outsider.from('classes').select('id').eq('id',a),'B 班班主任查看 A 班');

  const studentsA=await owner.from('students').select('id,class_id,archived_at')
    .eq('class_id',a).is('archived_at',null).limit(300);
  const studentsB=await outsider.from('students').select('id,class_id,archived_at')
    .eq('class_id',b).is('archived_at',null).limit(300);
  assertOwnerActiveStudents(studentsA,a);
  assertOwnerActiveStudents(studentsB,b);
  restricted(await owner.from('students').select('id,class_id').eq('class_id',b),'A 班班主任读取 B 班学生');
  restricted(await outsider.from('students').select('id,class_id').eq('class_id',a),'B 班班主任读取 A 班学生');
  restricted(await cadre.from('students').select('id,class_id').eq('class_id',a),'干部绕过受限花名册直接读取');
  restricted(await anon.from('students').select('id,class_id').eq('class_id',a),'匿名读取 A 班学生');

  const delegation=await dataRows(cadre.from('class_delegates')
    .select('id,class_id,user_id,enabled').eq('class_id',a).eq('user_id',ids.CADRE),
    'A 班有效干部授权');
  if(delegation.length!==1||delegation[0].enabled!==true)
   throw Error('A 班有效干部授权样本不正确');
  const revokedRows=await revoked.from('class_delegates')
    .select('id,class_id,user_id,enabled').eq('class_id',a).eq('user_id',ids.REVOKED);
  assertDisabledDelegationFixture(revokedRows,a,ids.REVOKED);
  restricted(await revoked.from('students').select('id,class_id').eq('class_id',a),'停用干部直接读取学生');

  const ownerRoster=await owner.rpc('v7_cadre_roster',{p_class_id:a});
  const cadreRoster=await cadre.rpc('v7_cadre_roster',{p_class_id:a});
  if(ownerRoster.error||cadreRoster.error)throw Error('有效用户花名册 RPC 失败');
  const ownerIds=inspectRoster(ownerRoster.data,'A 班班主任花名册');
  const cadreIds=inspectRoster(cadreRoster.data,'A 班干部花名册');
  assert.deepEqual(cadreIds,ownerIds,'干部花名册与班主任的虚构在读学生不一致');
  rpcDenied(await cadre.rpc('v7_cadre_roster',{p_class_id:b}),'干部跨班花名册 RPC');
  rpcDenied(await revoked.rpc('v7_cadre_roster',{p_class_id:a}),'已停用干部花名册 RPC');
  rpcDenied(await outsider.rpc('v7_cadre_roster',{p_class_id:a}),'无关班主任跨班花名册 RPC');
  rpcDenied(await anon.rpc('v7_cadre_roster',{p_class_id:a}),'匿名花名册 RPC');

  // Nonempty legitimate fixtures are required, so empty-table RLS cannot pass.
  const requestsA=await dataRows(owner.from('cadre_submissions')
    .select('id,class_id,submitted_by').eq('class_id',a).limit(150),'A 班申请正向对照');
  if(!requestsA.some(row=>row.submitted_by===ids.CADRE))
   throw Error('缺少有效干部提交的虚构申请');
  if(!requestsA.some(row=>row.submitted_by===ids.REVOKED))
   throw Error('缺少停用干部的虚构历史申请，无法验证撤权后的读取隔离');
  const otherIds=requireForeignSyntheticFixture(requestsA,ids.CADRE,a);
  const cadreRequests=await cadre.from('cadre_submissions')
    .select('id,class_id,submitted_by').eq('class_id',a).limit(150);
  if(cadreRequests.error)throw Error('班干部读取本人申请失败');
  if(assertOwnedSubmissionRows(cadreRequests,ids.CADRE,a)<1)
   throw Error('班干部本人虚构申请缺失，不能仅凭空表通过');
  assertNoForeignRows(cadreRequests.data,otherIds);
  restricted(await revoked.from('cadre_submissions').select('id,class_id')
    .eq('class_id',a),'已停用干部读取历史申请');
  restricted(await outsider.from('cadre_submissions').select('id,class_id')
    .eq('class_id',a),'B 班主任读取 A 班申请');
  restricted(await anon.from('cadre_submissions').select('id,class_id')
    .eq('class_id',a),'匿名读取 A 班申请');

  // Only verified identities / fixture counts are printed; never print rows, tokens, IDs.
  console.log('PASS 本机 Supabase Auth 四账号、双班在读学生、花名册 RPC、停用及跨班 RLS（只读）');
  return {ok:true,scope:'local_auth_rls_readonly',businessWriteVerified:false};
 }finally{
  await Promise.allSettled(clients.slice(0,4).map(client=>client.auth.signOut({scope:'local'})));
 }
}
function openClient(url,key){
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await runLocalReadOnlyAcceptance(validateLocalReadOnlyConfig(process.env));}
 catch(error){console.error('FAIL V7 本地 Auth/RLS 只读验收未通过：'+error.message);process.exitCode=1;}
}
