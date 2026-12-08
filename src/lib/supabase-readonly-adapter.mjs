import {validateRecordPage,validateRecordDates,CLASS_RECORD_KINDS,CLASS_RECORDS} from './class-records.mjs';
import {buildClassEventFeed} from './class-event-system.mjs';
import {buildClassRelationships} from './class-relationships.mjs';
import {batchNonemptyIds,summarizeClassSessionCheckins,MAX_CLASS_SESSIONS,SESSION_ID_BATCH,STUDENT_ID_BATCH} from './class-session-checkin-summary.mjs';
/** V7 Alpha8 safe read-only bridge. Never calls insert/update/delete/upsert/rpc. */
export const MAPPING=Object.freeze({
  submissions:'cadre_submissions',students:'students',classes:'classes',delegates:'class_delegates',
  status:{pending:'待审核',approved:'已通过',rejected:'已驳回'},
  entryTypes:['考勤','违纪','请假'],
  // Existing public.cadre_submissions CHECK does not accept '成长积分'.
});
export function assertUuid(value){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value)))throw new Error('无效的UUID');return value;}
export function createReadOnlyBridge(client){
 if(!client||typeof client.from!=='function'||!client.auth?.getUser)throw new Error('需要一个已初始化的 Supabase 客户端');
 async function user(){const {data,error}=await client.auth.getUser();if(error)throw error;if(!data?.user?.id)throw new Error('请先登录');return data.user;}
 async function query(build){const {data,error}=await build;if(error)throw error;return data??[];}
 async function ownedClasses(){const u=await user();return query(client.from('classes').select('id,name,school_year,room').eq('owner_id',u.id).order('name'));}
 async function authorizedClasses(){const u=await user();const own=await ownedClasses();const delegations=await query(client.from('class_delegates').select('class_id,duty,enabled,permissions').eq('user_id',u.id).eq('enabled',true));const known=new Set(own.map(c=>c.id));return {owned:own,delegated:delegations.filter(d=>!known.has(d.class_id)).map(d=>({class_id:d.class_id,duty:d.duty,permissions:d.permissions??[],name:null})),notice:'班干部暂不具有 classes/students 的 RLS 读取权限；不能以管理员密钥绕过。'};}
 async function verifyOwner(classId){assertUuid(classId);const list=await ownedClasses();if(!list.some(c=>c.id===classId))throw new Error('当前账号不是该班级的班主任或班级不可见');}
 async function studentsForOwner(classId){await verifyOwner(classId);return query(client.from('students').select('id,student_no,name,class_id,archived_at').eq('class_id',classId).is('archived_at',null).order('student_no'));}
 async function submissionsForOwner(classId,{page=1,pageSize=10,status=null}={}){
  await verifyOwner(classId);if(!Number.isInteger(page)||page<1||![5,10,20].includes(pageSize))throw new Error('分页参数不合法');
  let q=client.from('cadre_submissions').select('id,class_id,student_id,submitted_by,entry_type,occurred_on,details,status,review_note,reviewed_by,reviewed_at,created_at',{count:'exact'}).eq('class_id',classId);
  if(status){if(!Object.values(MAPPING.status).includes(status))throw new Error('审核状态不合法');q=q.eq('status',status);}
  const {data,error,count}=await q.order('created_at',{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
  if(error)throw error;return {items:data??[],count:count??null,page,pageSize};
 }
 async function mySubmissions(classId,{page=1,pageSize=10}={}){
  const u=await user();assertUuid(classId);if(!Number.isInteger(page)||page<1||![5,10,20].includes(pageSize))throw new Error('分页参数不合法');
  // Database RLS additionally limits delegate visibility to their own submissions.
  const {data,error,count}=await client.from('cadre_submissions').select('id,class_id,student_id,entry_type,occurred_on,details,status,review_note,reviewed_at,created_at',{count:'exact'}).eq('class_id',classId).eq('submitted_by',u.id).order('created_at',{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
  if(error)throw error;return {items:data??[],count:count??null,page,pageSize};
 }
 async function pendingCountForOwner(classId){
  await verifyOwner(classId);
  const {count,error}=await client.from('cadre_submissions').select('id',{count:'exact',head:true}).eq('class_id',classId).eq('status','待审核');
  if(error)throw error;return count??null;
 }
 async function auditForOwner(classId,{page=1,pageSize=10}={}){
  await verifyOwner(classId);if(!Number.isInteger(page)||page<1||![5,10,20].includes(pageSize))throw Error('分页参数不合法');
  // Do not infer actor names from email or expose old_data/new_data by default.
  const {data,error,count}=await client.from('operation_audit').select('id,table_name,row_id,action,actor_id,changed_at',{count:'exact'}).eq('class_id',classId).order('changed_at',{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
  if(error)throw error;return {items:data??[],count:count??null,page,pageSize};
 }

 /** Only a class owner may resolve a delegate's UID to their CURRENT class student name.
  * Never infer names from email or from a different class.
  */
 async function cadreDirectoryForOwner(classId){
  assertUuid(classId);await verifyOwner(classId);
  const roster=await studentsForOwner(classId);
  const byStudentId=new Map(roster.map(s=>[s.id,s.name]));
  const delegates=await query(client.from('class_delegates')
   .select('user_id,student_id,duty,enabled')
   .eq('class_id',classId).order('duty').limit(200));
  return delegates.map(d=>({
   uid:d.user_id,
   name:d.student_id?byStudentId.get(d.student_id)??null:null,
   duty:d.duty??'班干部',
   enabled:d.enabled===true
  }));
 }
 /** Read existing class points rules, preserving rule meanings and disabled flags. */
 async function pointRulesForOwner(classId){
  assertUuid(classId);await verifyOwner(classId);
  const {data,error}=await client.from('point_rules').select('id,code,label,dimension,unit_points,threshold,converted_points,enabled,source_note').eq('class_id',classId).order('label').limit(300);
  if(error)throw error;
  return data??[];
 }
 /** Return only the owner-authorized active class's paged business records; no writes. */
 async function classRecordsForOwner(classId,kind,{page=1,pageSize=10,studentId='',startOn='',endOn=''}={}){
  assertUuid(classId);
  const def=validateRecordPage(kind,page,pageSize);
  validateRecordDates(startOn,endOn);
  await verifyOwner(classId);
  const members=await studentsForOwner(classId);
  // Bound class membership locally and by server RLS; never query unrelated students.
  if(members.length>500)throw Error('班级学生数量超出当前安全查询上限，请使用旧版系统');
  if(members.length===0)return {items:[],count:0,page,pageSize,students:[]};
  if(studentId&&!members.some(s=>s.id===studentId))throw Error('指定学生不属于当前可见班级');
  const ids=studentId?[studentId]:members.map(x=>x.id);
  let q=client.from(def.table).select(def.fields,{count:'exact'});
  q=def.classScoped?q.eq('class_id',classId).in('student_id',ids):q.in('student_id',ids);
  if(startOn)q=q.gte(def.date,startOn);
  if(endOn)q=q.lte(def.date,endOn);
  const {data,error,count}=await q.order(def.date,{ascending:false}).order('id',{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
  if(error)throw error;
  return {items:data??[],count:count??null,page,pageSize,students:members};
 }

 /** Safe semester counts: owner-scoped, current students only, no private record fields.
  * PostgREST HEAD + exact count; any permission/connection error aborts the whole report.
  */
 async function classSemesterCountsForOwner(classId,startOn,endOn){
  assertUuid(classId);
  if(!startOn||!endOn)throw Error('请先选择完整学期日期');
  validateRecordDates(startOn,endOn);
  await verifyOwner(classId);
  const members=await studentsForOwner(classId);
  if(members.length>500)throw Error('班级人数超过报告安全查询上限');
  const currentRosterCount=members.length;
  if(!currentRosterCount)return {startOn,endOn,currentRosterCount,counts:Object.fromEntries(CLASS_RECORD_KINDS.map(k=>[k,0]))};
  const studentIds=members.map(s=>s.id);
  const rows=await Promise.all(CLASS_RECORD_KINDS.map(async kind=>{
   const def=CLASS_RECORDS[kind];
   let query=client.from(def.table).select('id',{count:'exact',head:true}).in('student_id',studentIds);
   if(def.classScoped)query=query.eq('class_id',classId);
   const {count,error}=await query.gte(def.date,startOn).lte(def.date,endOn);
   if(error)throw error;
   if(!Number.isSafeInteger(count)||count<0)throw Error(kind+'统计数量未返回或不可靠');
   return [kind,count];
  }));
  return {startOn,endOn,currentRosterCount,counts:Object.fromEntries(rows)};
 }
 /** Independent class-period check-in ledger; never mix with day attendance.
  * Scope by owner-authenticated class sessions AND current class students.
  * Only COUNT/HEAD for check-ins; no private status, note or student record rows.
  */
 async function classSessionCheckinSummaryForOwner(classId,startOn,endOn){
  assertUuid(classId);
  if(!startOn||!endOn)throw Error('请先选择课时统计起止日期');
  validateRecordDates(startOn,endOn);
  await verifyOwner(classId);
  const members=await studentsForOwner(classId);
  if(members.length>500)throw Error('当前在读人数超过查询安全上限');
  const {data:sessions,error:sessionError,count:sessionCount}=await client.from('class_sessions')
   .select('id,state',{count:'exact'}).eq('class_id',classId)
   .gte('session_date',startOn).lte('session_date',endOn)
   .order('session_date',{ascending:false}).limit(MAX_CLASS_SESSIONS+1);
  if(sessionError)throw sessionError;
  if(!Array.isArray(sessions)||!Number.isSafeInteger(sessionCount)||sessionCount<0||
     sessionCount!==sessions.length||sessions.length>MAX_CLASS_SESSIONS){
   throw Error('课次查询不完整或超过安全查询上限，请缩短日期范围');
  }
  // Never ask session_attendance without *both* narrow session_id and
  // verified current student_id whitelists.
  let checkins=0;
  if(sessions.length&&members.length){
   const sessionBatches=batchNonemptyIds(sessions.map(row=>row.id),SESSION_ID_BATCH);
   const studentBatches=batchNonemptyIds(members.map(row=>row.id),STUDENT_ID_BATCH);
   for(const sessionIds of sessionBatches){
    for(const studentIds of studentBatches){
     const {count,error}=await client.from('session_attendance')
      .select('id',{count:'exact',head:true})
      .in('session_id',sessionIds).in('student_id',studentIds);
     if(error)throw error;
     if(!Number.isSafeInteger(count)||count<0||
        count>sessionIds.length*studentIds.length)throw Error('课时签到计数缺失、重复或异常');
     checkins+=count;
     if(!Number.isSafeInteger(checkins))throw Error('课时签到统计数量超出可靠范围');
    }
   }
  }
  return summarizeClassSessionCheckins({
   startOn,endOn,currentRosterCount:members.length,sessions,checkins
  });
 }
 /** Read a class's current seats, dorms and cadre assignments with server RLS enforced. */
 async function classOrganizationForOwner(classId){
  assertUuid(classId);await verifyOwner(classId);
  const [studentRes,roomRes,delegateRes,seatRes]=await Promise.allSettled([
   query(client.from('students').select('id,name,student_no,seat_no,group_name').eq('class_id',classId).is('archived_at',null).order('student_no')),
   query(client.from('dorm_rooms').select('id,room_no').eq('class_id',classId).order('room_no')),
   query(client.from('class_delegates').select('student_id,duty,enabled,permissions').eq('class_id',classId)),
   client.from('class_seat_settings').select('seat_rows,seat_cols,ordering,start_corner,podium').eq('class_id',classId).maybeSingle()
  ]);
  const field=(r,fallback)=>r.status==='fulfilled'?{data:r.value,error:null}:{data:fallback,error:'本模块暂时无法读取'};
  const students=field(studentRes,[]);
  const rooms=field(roomRes,[]);
  const delegates=field(delegateRes,[]);
  const seat=seatRes.status==='fulfilled'&& !seatRes.value.error?{data:seatRes.value.data,error:null}:{data:null,error:'座位配置暂时无法读取'};
  let beds={data:[],error:null};
  if(rooms.error){beds={data:[],error:'宿舍房间不可用'}}
  else if(rooms.data.length>100){beds={data:[],error:'宿舍数量超过查询上限'}}
  else if(rooms.data.length){
   try{beds={data:await query(client.from('dorm_beds').select('room_id,bed_no,student_id').in('room_id',rooms.data.map(r=>r.id)).order('bed_no')),error:null}}
   catch{beds={data:[],error:'床位信息暂时无法读取'}}
  }
  return {students,rooms,beds,delegates,seat};
 }


 /** Owner-only recent event read model; current class students checked once.
  * At most 20 entries per category; family communication content is never fetched.
  * Missing categories are flagged rather than misrepresented as empty.
  */
 async function classEventsForOwner(classId){
  assertUuid(classId);
  await verifyOwner(classId);
  const members=await studentsForOwner(classId);
  if(members.length>500)throw Error('班级人数超出事件视图安全上限');
  const ids=members.map(s=>s.id);
  const defs=[
   ['考勤','attendance','id,student_id,on_date,status','on_date'],
   ['请假','leave_requests','id,student_id,start_on,category,status','start_on'],
   ['违纪','incidents','id,student_id,happened_on,category,points','happened_on'],
   ['积分','point_events','id,student_id,happened_on,rule_code,status','happened_on'],
   ['值日','duty_assignments','id,student_id,duty_date,area,status','duty_date'],
   ['家校沟通','family_contacts','id,student_id,contacted_on','contacted_on']
  ];
  if(!ids.length)return buildClassEventFeed(defs.map(([kind])=>({kind,records:[]})),members);
  const streams=await Promise.all(defs.map(async([kind,table,fields,date])=>{
   try{
    let q=client.from(table).select(fields).in('student_id',ids);
    if(kind==='值日')q=q.eq('class_id',classId);
    const {data,error}=await q.order(date,{ascending:false}).limit(20);
    if(error)throw error;
    return {kind,records:data??[]};
   }catch{return {kind,error:true,records:[]}}
  }));
  return buildClassEventFeed(streams,members);
 }
 /** Current, verified owner relationships only; no parent/guardian guessing.
  * Disabled干部 remain visible so the teacher can inspect historical binding.
  */
 async function classRelationshipsForOwner(classId,className){
  assertUuid(classId);
  const u=await user();
  await verifyOwner(classId);
  const members=await studentsForOwner(classId);
  const {data,error}=await client.from('class_delegates')
   .select('class_id,user_id,student_id,duty,enabled').eq('class_id',classId).limit(200);
  if(error)throw error;
  return buildClassRelationships({classId,className,ownerId:u.id,students:members,delegates:data??[]});
 }

 const DOSSIER_TABLES=Object.freeze({
  '考勤':{table:'attendance',fields:'id,on_date,status,note,created_at',order:'on_date'},
  '请假':{table:'leave_requests',fields:'id,start_on,end_on,category,status,reason,created_at',order:'start_on'},
  '违纪':{table:'incidents',fields:'id,happened_on,category,description,points,created_at',order:'happened_on'},
  '积分':{table:'point_events',fields:'id,happened_on,rule_code,detail,status,created_at',order:'happened_on'},
  '值日':{table:'duty_assignments',fields:'id,student_id,class_id',order:'id'},
  '家校沟通':{table:'family_contacts',fields:'id,contacted_on,method,created_at',order:'contacted_on'},
 });
 /** Exact-count server pagination: 5/10/20 rows, scoped to owned class and student. */
 async function dossierPageForOwner(classId,studentId,section,{page=1,pageSize=5}={}){
  assertUuid(classId);assertUuid(studentId);
  if(!Number.isSafeInteger(page)||page<1||![5,10,20].includes(pageSize)||(page-1)*pageSize>1000000)throw new Error('档案分页参数不合法');
  if(!Object.hasOwn(DOSSIER_TABLES,section))throw new Error('档案分类不合法');
  await verifyOwner(classId);
  const {data:student,error:studentError}=await client.from('students').select('id').eq('class_id',classId).eq('id',studentId).is('archived_at',null).maybeSingle();
  if(studentError)throw studentError;
  if(!student)throw new Error('学生不存在、已归档或无权查看');
  const def=DOSSIER_TABLES[section];
  // Server RLS remains authoritative; never fetch private identity or guardian columns.
  const start=(page-1)*pageSize;
  const q=client.from(def.table).select(def.fields,{count:'exact'}).eq('student_id',studentId).order(def.order,{ascending:false}).order('id',{ascending:false}).range(start,start+pageSize-1);
  const {data,error,count}=await q;
  if(error)throw error;
  return {items:data??[],count:count??null,page,pageSize};
 }
 async function dossierForOwner(classId,studentId){
  await verifyOwner(classId);assertUuid(studentId);
  // Both class and student ownership must be checked before accessing related rows.
  const {data:student,error:studentError}=await client.from('students').select('id,name,student_no').eq('class_id',classId).eq('id',studentId).is('archived_at',null).maybeSingle();
  if(studentError)throw studentError;if(!student)throw new Error('学生不存在、已归档或无权查看');
  const definitions=[
   ['考勤','attendance','id,on_date,status,note,created_at','on_date'],
   ['请假','leave_requests','id,start_on,end_on,category,status,reason,created_at','start_on'],
   ['违纪','incidents','id,happened_on,category,description,points,created_at','happened_on'],
   ['积分','point_events','id,happened_on,rule_code,detail,status,created_at','happened_on'],
   ['值日','duty_assignments','id,student_id,class_id','id']
  ];
  const results=await Promise.all(definitions.map(async([name,table,fields,order])=>{
   try {const {data,error}=await client.from(table).select(fields).eq('student_id',studentId).order(order,{ascending:false}).limit(20);if(error)throw error;return [name,{items:data??[],error:null}];}
   catch {return [name,{items:[],error:'本类记录暂时无法读取，请在旧版核对'}];}
  }));
  return {student,sections:Object.fromEntries(results)};
 }
 return Object.freeze({user,ownedClasses,authorizedClasses,studentsForOwner,submissionsForOwner,mySubmissions,pendingCountForOwner,auditForOwner,dossierForOwner,dossierPageForOwner,classRecordsForOwner,classSemesterCountsForOwner,classSessionCheckinSummaryForOwner,classOrganizationForOwner,classEventsForOwner,classRelationshipsForOwner,pointRulesForOwner,cadreDirectoryForOwner});
}
