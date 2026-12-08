import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {LayoutDashboard,Users,ClipboardCheck,ClipboardList,ShieldCheck,Archive,LogOut,RefreshCw,Menu,X,BookOpen} from 'lucide-react';
import type {User} from '@supabase/supabase-js';
import {client,configured,writesEnabled} from './lib/client';
import {getBridges,type ClassItem,type DelegateItem,type Submission,type StudentItem,type AuditItem,type DossierPage} from './lib/bridge';
import {displayError,sanitizeList,dateToday,pendingLabel,canSubmitAsDelegate,canSubmitToRoster,canReviewSubmission,isValidDate,uncertainWriteOutcome} from './lib/domain.mjs';
import {Message,Button} from './components/Common';
import {StudentsPanel} from './components/StudentsPanel';
import {SafePreviewWorkspace} from './components/SafePreviewWorkspace';
import {DashboardOverview} from './components/DashboardOverview';
import {WorkspaceNavigation} from './components/WorkspaceNavigation';
import {WorkspaceActionFeedback} from './components/WorkspaceActionFeedback';
import {rcWriteScope} from './lib/rc-write-scope.mjs';
import {pilotRouteAllowed,pilotDashboardActionAllowed,pilotNav} from './lib/rc-core-pilot.mjs';
import {StudentDossierPanel} from './components/StudentDossierPanel';
import {BulkGrowthReportPanel} from './components/BulkGrowthReportPanel';
import {AuditPanel} from './components/AuditPanel';
import {ReportsPanel} from './components/ReportsPanel';
import {SessionCheckinSummaryPanel} from './components/SessionCheckinSummaryPanel';
import {ClassRecordsPanel} from './components/ClassRecordsPanel';
import {PointRulesPanel} from './components/PointRulesPanel';
import {ClassOrganizationPanel} from './components/ClassOrganizationPanel';
import {EventCenterPanel} from './components/EventCenterPanel';
import {EventCaseBoard} from './components/EventCaseBoard';
import {TaskInboxPanel} from './components/TaskInboxPanel';
import {CaseDueReminderPanel} from './components/CaseDueReminderPanel';
import {CaseNudgeInboxPanel} from './components/CaseNudgeInboxPanel';
import {ClassCaseOverviewPanel} from './components/ClassCaseOverviewPanel';
import {WeeklyCaseReportPanel} from './components/WeeklyCaseReportPanel';
import {MonthlyCaseReportPanel} from './components/MonthlyCaseReportPanel';
import {SemesterCaseSummaryPanel} from './components/SemesterCaseSummaryPanel';
import {FamilyFollowupPanel} from './components/FamilyFollowupPanel';
import {ClosedCaseArchivePanel} from './components/ClosedCaseArchivePanel';
import {GuardianLinksPanel} from './components/GuardianLinksPanel';
import {RelationshipCenterPanel} from './components/RelationshipCenterPanel';
import {buildDelegateEventFeed} from './lib/class-event-system.mjs';
import {AttendanceEntryPanel} from './components/AttendanceEntryPanel';
import {ReviewPanel} from './components/ReviewPanel';
import {markSubmissionConfirmed,nextOutstanding} from './lib/entry-progress.mjs';
import {loadScopedPanels} from './lib/scope-loader.mjs';
import {decideSnapshot,reconcileAuthorization,canReadAuthorizedScope,shouldRevalidateForeground} from './lib/snapshot-policy.mjs';
import {decideQuerySnapshot} from './lib/query-snapshot.mjs';
import {createAuthBootstrapGate} from './lib/auth-bootstrap.mjs';
import {invalidateSelectedClass} from './lib/authorization-race.mjs';
import {decideReadFailure} from './lib/read-failure-policy.mjs';
import {withReadDeadline} from './lib/read-deadline.mjs';
import {withUncertainWriteDeadline} from './lib/write-deadline.mjs';
import {browserDurablePendingStorage} from './lib/durable-pending-storage.mjs';
import {inspectPendingMarker,listAuthorizedPendingMarkers} from './lib/pending-marker-index.mjs';
import {RecoveryInbox} from './components/RecoveryInbox';
import {beginWriteIntent,finishKnownWrite,hasConfirmedAttendance} from './lib/write-intent-guard.mjs';
import {refreshAfterConfirmedWrite} from './lib/confirmed-write-refresh.mjs';

type View='dashboard'|'students'|'entry'|'review'|'records'|'reports'|'archive';
const nav:[View,string,typeof LayoutDashboard][]=[['dashboard','工作台',LayoutDashboard],['students','学生中心',Users],['entry','班级事务',ClipboardList],['review','审核中心',ClipboardCheck],['records','班务记录',BookOpen],['reports','数据分析',ShieldCheck],['archive','工作档案',Archive]];
const rcCorePilot=import.meta.env.VITE_V7_CORE_PILOT==='true';
const legacyNotice='V7 RC：真实本地 Supabase 已验证多账号权限、考勤事务和回执丢失恢复；独立云端、手机实机和正式发布验收仍未完成。未确认操作标记保存在本机浏览器，需核对后才能解除锁定。';
export default function App(){
 const bridges=useMemo(()=>client?getBridges(client):null,[]);
 const [user,setUser]=useState<User|null>(null),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[authBusy,setAuthBusy]=useState(false);
 const [classes,setClasses]=useState<ClassItem[]>([]),[delegated,setDelegated]=useState<DelegateItem[]>([]),[classId,setClassId]=useState('');
 const [view,setView]=useState<View>('dashboard'),[mobile,setMobile]=useState(false),[moreOpen,setMoreOpen]=useState(false),[loading,setLoading]=useState(false),[problem,setProblem]=useState('');
 const [previewLayout,setPreviewLayout]=useState(false);
 const [recoveryRevision,setRecoveryRevision]=useState(0);
 const [offline,setOffline]=useState(()=>typeof navigator!=='undefined'&&navigator.onLine===false);
 // Returning online is not proof that cached permissions or requests are fresh.
 const [networkNeedsRevalidation,setNetworkNeedsRevalidation]=useState(
  ()=>typeof navigator!=='undefined'&&navigator.onLine===false
 );
 // A stale verification from before a disconnect cannot unlock a later session.
 const networkRevisionRef=useRef(0);
 useEffect(()=>{
  if(typeof window==='undefined')return;
  const update=()=>{
   const disconnected=window.navigator.onLine===false;
   setOffline(disconnected);
   if(disconnected){networkRevisionRef.current++;setNetworkNeedsRevalidation(true);}
  };
  window.addEventListener('online',update);
  window.addEventListener('offline',update);
  document.addEventListener('visibilitychange',update);
  return ()=>{
   window.removeEventListener('online',update);
   window.removeEventListener('offline',update);
   document.removeEventListener('visibilitychange',update);
  };
 },[]);
 const [students,setStudents]=useState<StudentItem[]>([]),[roster,setRoster]=useState<StudentItem[]>([]),[rosterLoaded,setRosterLoaded]=useState(false),[items,setItems]=useState<Submission[]>([]),[total,setTotal]=useState<number|null>(null);
 const [page,setPage]=useState(1),[pageSize,setPageSize]=useState(10),[filter,setFilter]=useState('全部'),[search,setSearch]=useState('');
 const [selected,setSelected]=useState(''),[submittedSession,setSubmittedSession]=useState<string[]>([]),[day,setDay]=useState(dateToday()),[attendance,setAttendance]=useState('出勤'),[note,setNote]=useState('');
 const [pendingCount,setPendingCount]=useState<number|null>(null),[audits,setAudits]=useState<AuditItem[]>([]),[auditTotal,setAuditTotal]=useState<number|null>(null),[feedback,setFeedback]=useState('');
 const requestSeq=useRef(0);
 const loadedScopeRef=useRef('');
 const reviewQueryRef=useRef('');
 const auditQueryRef=useRef('');
 const authorizationSeq=useRef(0);
 const activeAccountId=useRef('');
 const operationLock=useRef(false);
 // A foreground return must re-check a previously granted class. Avoid duplicate focus/visibility events.
 const foregroundCheckRef=useRef({lastCheck:0,inFlight:false});
 const latestRefreshRef=useRef<()=>Promise<void>>(async()=>{});
 const scopeRef=useRef('');scopeRef.current=`${user?.id??''}:${classId}:${day}`;
 const [reviewNotes,setReviewNotes]=useState<Record<string,string>>({}),[busyId,setBusyId]=useState('');
 const [uncertainSubmit,setUncertainSubmit]=useState<{accountId:string;classId:string;day:string;studentId:string}|null>(null);
 const [uncertainReview,setUncertainReview]=useState<{accountId:string;classId:string;id:string}|null>(null);
 const [dossierId,setDossierId]=useState('');
 const [studentTab,setStudentTab]=useState<'roster'|'organization'|'relations'|'guardians'>('roster');
 const [recordTab,setRecordTab]=useState<'activity'|'rules'|'events'|'cases'>('activity');
 const [reportTab,setReportTab]=useState<'overview'|'week'|'month'|'semester'>('overview');
 const [archiveTab,setArchiveTab]=useState<'closed'|'audit'>('closed');
 const [recordFocusKind,setRecordFocusKind]=useState('考勤');
 const [caseDraft,setCaseDraft]=useState<{studentId:string;kind:string;title:string;sourceRecordId?:string}|null>(null);
 const [caseStudentId,setCaseStudentId]=useState(''),[caseFocusId,setCaseFocusId]=useState(''),[caseFilterStatus,setCaseFilterStatus]=useState('全部');
 const [linkedStudentId,setLinkedStudentId]=useState('');
 const [guardianFocusStudentId,setGuardianFocusStudentId]=useState('');
 const [cadreDirectory,setCadreDirectory]=useState<{uid:string;name:string|null;duty:string;enabled:boolean}[]>([]);
 const [authorizationChecking,setAuthorizationChecking]=useState(false);
 const [authorizationBlocked,setAuthorizationBlocked]=useState(false);
 const authorizedClassIds=useMemo(()=>[...classes.map(c=>c.id),...delegated.map(d=>d.class_id)],[classes,delegated]);
 const recoveryQueue=useMemo(()=>user?.id?listAuthorizedPendingMarkers(browserDurablePendingStorage(),user.id,authorizedClassIds):{items:[],unavailable:false,truncated:false},[user?.id,authorizedClassIds,recoveryRevision]);
 const recoveryClassNames=useMemo(()=>new Map<string,string>([
  ...classes.map(c=>[c.id,c.name] as [string,string]),
  ...delegated.map(d=>[d.class_id,`授权班级 · ${d.duty||'班干部'}`] as [string,string])
 ]),[classes,delegated]);
 const isAuthorizedClass=Boolean(classId)&&authorizedClassIds.includes(classId);
 const owned=classes.some(c=>c.id===classId);
 useEffect(()=>{
  setDossierId('');setStudentTab('roster');setRecordTab('activity');setCaseDraft(null);setCaseStudentId('');setCaseFocusId('');setCaseFilterStatus('全部');setLinkedStudentId('');setGuardianFocusStudentId('');setReviewNotes({});setBusyId('');setFeedback('');
  const marker=user?.id&&classId?inspectPendingMarker(browserDurablePendingStorage(),'review',{accountId:user.id,classId}):null;
  setUncertainReview(marker?.id&&user?{accountId:user.id,classId,id:marker.id}:null);
 },[classId,user?.id]);
 const bulkReadPage=useCallback(async(studentId:string,section:'考勤'|'请假'|'违纪'|'积分'|'值日'|'家校沟通',page:number,pageSize:number):Promise<DossierPage>=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking||
   !students.some(s=>s.id===studentId))throw Error('当前学生档案授权无效');
  return bridges.reader.dossierPageForOwner(classId,studentId,section,{page,pageSize});
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,students]);
 const bulkReadSummary=useCallback(async(studentId:string)=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking||
   !students.some(s=>s.id===studentId))throw Error('当前学生工单授权无效');
  return bridges.cases.studentSummary(classId,studentId);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,students]);
 const fetchDossierPage=useCallback(async(section:'考勤'|'请假'|'违纪'|'积分'|'值日'|'家校沟通',targetPage:number,targetPageSize:number):Promise<DossierPage>=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking||!dossierId)throw new Error('当前无权读取档案');
  return bridges.reader.dossierPageForOwner(classId,dossierId,section,{page:targetPage,pageSize:targetPageSize});
 },[bridges,user,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,dossierId]);
 const fetchDossierCaseSummary=useCallback(async(targetStudentId:string)=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking||!dossierId||targetStudentId!==dossierId)
   throw new Error('当前无权查看此学生的工单统计');
  return bridges.cases.studentSummary(classId,targetStudentId);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,dossierId]);
 const fetchClassSemesterCounts=useCallback(async(startOn:string,endOn:string)=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('当前无权读取学期综合班务统计');
  return bridges.reader.classSemesterCountsForOwner(classId,startOn,endOn);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchClassSessionCheckins=useCallback(async(startOn:string,endOn:string)=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('当前无权查看课时签到历史');
  return bridges.reader.classSessionCheckinSummaryForOwner(classId,startOn,endOn);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchClassRecords=useCallback(async(kind:string,targetPage:number,targetPageSize:number,filters:{studentId?:string;startOn?:string;endOn?:string})=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)throw Error('当前无权读取班级业务记录');
  return bridges.reader.classRecordsForOwner(classId,kind,{page:targetPage,pageSize:targetPageSize,...filters});
 },[bridges,user,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchEventFeed=useCallback(async()=>{
  if(!bridges||!user||!classId||!isAuthorizedClass||authorizationBlocked||authorizationChecking)throw Error('当前无权读取班级事件');
  if(owned){
   const feed=await bridges.reader.classEventsForOwner(classId);
   try{
    const links=await bridges.cases.sourceLinks(classId,feed.events);
    const bySource=new Map(links.map(link=>[link.source_kind+':'+link.source_record_id+':'+link.student_id,link.case_id]));
    return {...feed,linksAvailable:true,events:feed.events.map(ev=>({
     ...ev,linkedCaseId:bySource.get(ev.kind+':'+ev.sourceId+':'+ev.studentId)??null
    }))};
   }catch{
    // Never pretend a source has no follow-up if mapping cannot be checked.
    return {...feed,linksAvailable:false};
   }
  }
  const result=await bridges.reader.mySubmissions(classId,{page:1,pageSize:20});
  return buildDelegateEventFeed(result.items,roster);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,roster]);
 const fetchTaskInbox=useCallback(async()=>{
  if(!bridges||!user||!classId||!isAuthorizedClass||authorizationBlocked||authorizationChecking)throw Error('当前无权读取工单待办');
  return bridges.cases.taskInbox(classId);
 },[bridges,user?.id,classId,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchDueDigest=useCallback(async()=>{
  if(!bridges||!user||!classId||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('当前无权查看工单期限提醒');
  return bridges.cases.dueDigest(classId);
 },[bridges,user?.id,classId,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchPendingNudges=useCallback(async()=>{
  if(!bridges||!user||!classId||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('当前无权查看催办待办');
  return bridges.cases.pendingNudges(classId);
 },[bridges,user?.id,classId,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchClassCaseOverview=useCallback(async()=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('仅班主任可以查看全班工单统计');
  const [overview,people]=await Promise.all([bridges.cases.classOverview(classId),bridges.cases.assignees(classId)]);
  return {...overview,people};
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchWeeklyCaseReport=useCallback(async(monday:string)=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('没有当前班级周报查看权限');
  return bridges.cases.weeklyReport(classId,monday);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchMonthlyCaseReport=useCallback(async(monthStart:string)=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('当前身份不能读取班级月报');
  return bridges.cases.monthlyReport(classId,monthStart);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchFamilyFollowups=useCallback(async()=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('只有本班班主任可查看家校回访提醒');
  return bridges.cases.familyFollowups(classId);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchClosedCaseArchive=useCallback(async(filters:{page:number;pageSize:number;kind:string;from:string;to:string})=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)
   throw Error('没有当前班级结案工单归档权限');
  return bridges.cases.closedArchive(classId,filters);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchRelationships=useCallback(async()=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)throw Error('当前身份不能查看用户关系');
  const className=classes.find(c=>c.id===classId)?.name??'当前班级';
  return bridges.reader.classRelationshipsForOwner(classId,className);
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,classes]);
 function openEventStudent(studentId:string){
  setStudentTab('roster');selectView('students');setDossierId(studentId);
 }
 function openEventRecord(kind:string){
  setRecordFocusKind(kind);setRecordTab('activity');selectView('records');
 }
 function openExactCase(caseId:string){
  setCaseFilterStatus('全部');setCaseDraft(null);setCaseStudentId('');setCaseFocusId(caseId);setRecordTab('cases');selectView('records');
 }
 function openCasesByStatus(status:string){
  setCaseDraft(null);setCaseStudentId('');setCaseFocusId('');setCaseFilterStatus(status);
  setRecordTab('cases');selectView('records');
 }
 function openStudentGuardians(studentId:string){
  if(!owned)return;
  setGuardianFocusStudentId(studentId);setStudentTab('guardians');selectView('students');
 }
 function openStudentCases(studentId:string){
  setCaseFilterStatus('全部');setCaseDraft(null);setCaseStudentId(studentId);setCaseFocusId('');setRecordTab('cases');selectView('records');
 }
 function openCaseFromEvent(studentId:string,kind:string,summary:string,sourceRecordId:string){
  if(!canWrite||!owned||!sourceRecordId)return;
  setCaseFilterStatus('全部');setCaseStudentId('');setCaseFocusId('');
  setCaseDraft({studentId,kind,title:(kind+' · '+summary).slice(0,80),sourceRecordId});
  setRecordTab('cases');selectView('records');
 }
 function openLinkedEvents(studentId:string){
  setLinkedStudentId(studentId);setRecordTab('events');selectView('records');
 }
 function openLinkedRelations(studentId:string){
  setLinkedStudentId(studentId);setStudentTab('relations');selectView('students');
 }
 const fetchPointRules=useCallback(async()=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)throw Error('当前无权读取班级积分规则');
  return bridges.reader.pointRulesForOwner(classId);
 },[bridges,user,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 const fetchClassOrganization=useCallback(async()=>{
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking)throw Error('当前无权查看班级组织信息');
  return bridges.reader.classOrganizationForOwner(classId);
 },[bridges,user,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking]);
 // Resolve delegate UID to name ONLY inside a verified owner class. A lost permission
 // immediately clears the directory; slow prior requests cannot repopulate it.
 useEffect(()=>{
  setCadreDirectory([]);
  if(!bridges||!user||!classId||!owned||!isAuthorizedClass||authorizationBlocked||authorizationChecking||view!=='review')return;
  let active=true;
  withReadDeadline(()=>bridges.reader.cadreDirectoryForOwner(classId))
   .then(rows=>{if(active)setCadreDirectory(rows)})
   .catch(()=>{if(active)setCadreDirectory([])});
  return ()=>{active=false};
 },[bridges,user?.id,classId,owned,isAuthorizedClass,authorizationBlocked,authorizationChecking,view]);
 const canWrite=writesEnabled&&!offline&&!networkNeedsRevalidation&&Boolean(bridges)&&Boolean(user)&&isAuthorizedClass&&!loading&&!authorizationChecking&&!authorizationBlocked;
 const moduleWrites=rcWriteScope({
  baseWriteAllowed:canWrite,
  caseOptIn:import.meta.env.VITE_V7_ENABLE_CASE_WRITES==='true',
  guardianOptIn:import.meta.env.VITE_V7_ENABLE_GUARDIAN_WRITES==='true'
 });
 const canSubmit=moduleWrites.attendance&&canSubmitAsDelegate({owned,delegated,classId,writesEnabled});
 useEffect(()=>{
  if(!client)return;
  const gate=createAuthBootstrapGate();
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
    if(!gate.isActive())return;
    gate.onAuthEvent();
    setUser(session?.user??null);
  });
  void client.auth.getUser().then(({data})=>{
    if(gate.canApplyBootstrap())setUser(data.user??null);
  }).catch(()=>{
    if(gate.canApplyBootstrap())setUser(null);
  });
  return ()=>{gate.dispose();subscription.unsubscribe()};
 },[]);
 const loadClasses=useCallback(async()=>{if(!bridges||!user)return;const sequence=++authorizationSeq.current;setLoading(true);setProblem('');try{const data=await withReadDeadline(()=>bridges.reader.authorizedClasses());if(sequence!==authorizationSeq.current)return;setClasses(data.owned);setDelegated(data.delegated);setAuthorizationBlocked(false);setClassId(prev=>[...data.owned.map((x:ClassItem)=>x.id),...data.delegated.map((x:DelegateItem)=>x.class_id)].includes(prev)?prev:(data.owned[0]?.id??data.delegated[0]?.class_id??''));}catch(e){if(sequence===authorizationSeq.current){setAuthorizationBlocked(true);requestSeq.current++;loadedScopeRef.current='';setClasses([]);setDelegated([]);setClassId('');setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setTotal(null);setAudits([]);setAuditTotal(null);setPendingCount(null);setDossierId('');setReviewNotes({});setSubmittedSession([]);setFeedback('');setProblem('读取班级授权失败，已清除先前显示的班级及业务数据，请重新验证：'+displayError(e));}}finally{if(sequence===authorizationSeq.current)setLoading(false)}},[bridges,user]);
 useEffect(()=>{
  const nextAccountId=user?.id??'';
  if(activeAccountId.current!==nextAccountId){
   // An auth boundary invalidates ALL previous data, even if an old request later resolves.
   activeAccountId.current=nextAccountId;
   foregroundCheckRef.current.lastCheck=0;
   requestSeq.current++;authorizationSeq.current++;loadedScopeRef.current='';
   setAuthorizationBlocked(false);setClasses([]);setDelegated([]);setClassId('');setStudents([]);setRoster([]);setRosterLoaded(false);
   setItems([]);setTotal(null);setAudits([]);setAuditTotal(null);setPendingCount(null);
   setDossierId('');setReviewNotes({});setSubmittedSession([]);setSelected('');setUncertainSubmit(null);setUncertainReview(null);
   setFeedback('');setProblem('');setPage(1);setLoading(false);
  }
  if(user){void loadClasses()}
 },[user?.id,loadClasses]);
 const loadData=useCallback(async(freshAuthorizedClassIds?:string[])=>{
   const verifiedOverride=Boolean(freshAuthorizedClassIds?.includes(classId));
   if(authorizationChecking&&!verifiedOverride)return false;
   if(!user||!bridges)return false;
   const sequence=++requestSeq.current;
   if(!canReadAuthorizedScope({hasBridge:Boolean(bridges),hasUser:Boolean(user),classId,authorizedClassIds:freshAuthorizedClassIds??authorizedClassIds,authorizationBlocked,verifiedOverride})){setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setPendingCount(null);setAudits([]);setAuditTotal(null);setTotal(null);return false;}
   setLoading(true);setProblem('');
   // A new page/filter must not display the previous page's rows or total, even if the query fails.
   const reviewSnapshot=decideQuerySnapshot(reviewQueryRef.current,[user.id,classId,owned?'owner':'delegate',page,pageSize,owned?filter:'全部']);
   const auditSnapshot=decideQuerySnapshot(auditQueryRef.current,[user.id,classId,view,page,pageSize]);
   reviewQueryRef.current=reviewSnapshot.key;
   auditQueryRef.current=auditSnapshot.key;
   if(reviewSnapshot.clear){setItems([]);setTotal(null);}
   if(auditSnapshot.clear){setAudits([]);setAuditTotal(null);}
   // Refresh within the same authorization scope preserves the last successful snapshot.
   // A different account/class must never inherit any previous snapshot.
   const snapshot=decideSnapshot(loadedScopeRef.current,user.id,classId);
   if(snapshot.clear){
     loadedScopeRef.current=snapshot.scope;
     setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setAudits([]);setTotal(null);setAuditTotal(null);setPendingCount(null);
   }
   try {
     const result=await withReadDeadline(()=>loadScopedPanels({owned,view,reader:bridges.reader,writer:bridges.writer,classId,page,pageSize,filter,sanitizeList}));
     if(sequence!==requestSeq.current)return false;
     const recovery=decideReadFailure(result,{owned,view});
     if(recovery.blockClass){
       // RLS revocation or a failed roster refresh must unmount private child snapshots.
       loadedScopeRef.current='';setAuthorizationBlocked(true);
       setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setTotal(null);
       setPendingCount(null);setAudits([]);setAuditTotal(null);setDossierId('');
       setSubmittedSession([]);setReviewNotes({});setSelected('');setFeedback('');
       setProblem('学生名单读取失败；已隐藏班级数据并暂停业务操作，请重新验证班级授权。');
       return false;
     }
     if(result.roster.ok){setStudents(result.roster.value);setRoster(result.roster.value);setRosterLoaded(true)}
     if(recovery.clearReviews){setItems([]);setTotal(null)}
     else if(result.reviews.ok){setItems(result.reviews.value.items);setTotal(result.reviews.value.count)}
     if(recovery.clearPending)setPendingCount(null);
     else if(result.pending.ok)setPendingCount(result.pending.value);
     if(recovery.clearAudit){setAudits([]);setAuditTotal(null)}
     else if(result.audit.ok){setAudits(result.audit.value?.items??[]);setAuditTotal(result.audit.value?.count??null)}
     if(recovery.failedNames.length){setProblem(recovery.failedNames.join('、')+'读取失败；已清除失败模块的上次结果，请重新验证权限或稍后重试。');return false;}
     return true;
   }catch(e){
     if(sequence===requestSeq.current){
       loadedScopeRef.current='';setAuthorizationBlocked(true);
       setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setTotal(null);
       setPendingCount(null);setAudits([]);setAuditTotal(null);setDossierId('');
       setSubmittedSession([]);setReviewNotes({});setSelected('');setFeedback('');
       setProblem('数据读取异常，已清除旧班级信息并暂停操作，请重新验证授权：'+displayError(e));
     }
     return false;
   }
   finally{if(sequence===requestSeq.current)setLoading(false)}
 },[bridges,user,classId,owned,page,pageSize,filter,view,authorizationBlocked,authorizationChecking,authorizedClassIds]);
 useEffect(()=>{void loadData()},[loadData]);
 // A manual refresh must revalidate class authorization before reusing a cached roster.
 async function verifiedRefresh(){
  if(offline||(typeof navigator!=='undefined'&&navigator.onLine===false)){
   setProblem('当前设备离线，不能核验班级授权；恢复网络后再点击重新核验。');return;
  }
  if(!bridges||!user)return;
  const connectionRevision=networkRevisionRef.current;
  const requestedUser=user.id;
  const sequence=++authorizationSeq.current;
  ++requestSeq.current;
  setAuthorizationChecking(true);setProblem('');
  try{
   const data=await withReadDeadline(()=>bridges.reader.authorizedClasses());
   if(sequence!==authorizationSeq.current||activeAccountId.current!==requestedUser)return;
   setAuthorizationBlocked(false);
   const decision=reconcileAuthorization(data,classId);
   setClasses(data.owned);setDelegated(data.delegated);
   if(!decision.authorized){
    // Never retain a revoked class's roster, audits or approval notes.
    loadedScopeRef.current='';setStudents([]);setRoster([]);setRosterLoaded(false);
    setItems([]);setTotal(null);setPendingCount(null);setAudits([]);setAuditTotal(null);
    setDossierId('');setReviewNotes({});setSubmittedSession([]);setSelected('');setFeedback('');
    setClassId(decision.nextClassId);setPage(1);
    // A first-time empty selection is not a revoked grant.
    // A previously selected class that disappeared remains blocked until verified again.
    const wasRevoked=Boolean(classId);
    setAuthorizationBlocked(wasRevoked);
    setProblem(wasRevoked?'班级授权已经变化，原有数据已清除；请重新验证新班级授权。':(decision.nextClassId?'已找到可访问的班级，正在读取其数据。':'当前账号没有可访问的班级。'));
   }else{
    const loaded=await loadData([...data.owned.map((c:ClassItem)=>c.id),...data.delegated.map((d:DelegateItem)=>d.class_id)]);
    if(loaded&&window.navigator.onLine!==false&&connectionRevision===networkRevisionRef.current)setNetworkNeedsRevalidation(false);
   }
  }catch(e){
   if(sequence===authorizationSeq.current&&activeAccountId.current===requestedUser){
    // Failed authorization validation is not a successful permission check.
    setAuthorizationBlocked(true);
    // Treat an unverifiable grant as unavailable, not as a network-only stale snapshot.
    // The prior data may belong to a class whose grant was just revoked.
    loadedScopeRef.current='';
    ++requestSeq.current;
    setStudents([]);setRoster([]);setRosterLoaded(false);
    setItems([]);setTotal(null);setPendingCount(null);
    setAudits([]);setAuditTotal(null);
    setDossierId('');setReviewNotes({});setSubmittedSession([]);setSelected('');setFeedback('');
    setProblem('班级授权复核失败，已清除先前显示的学生及业务数据，并暂停写入。请检查网络后重新验证：'+displayError(e));
   }
  }finally{if(sequence===authorizationSeq.current)setAuthorizationChecking(false)}
 }
 // Keep the registered listener stable while always using the latest auth/refresh closure.
 latestRefreshRef.current=verifiedRefresh;
 useEffect(()=>{
   if(!user?.id)return;
   const onForeground=()=>{
     const now=Date.now();
     if(!shouldRevalidateForeground({visible:document.visibilityState==='visible',activeUserId:activeAccountId.current,renderedUserId:user.id,inFlight:foregroundCheckRef.current.inFlight,lastCheck:foregroundCheckRef.current.lastCheck,now}))return;
     foregroundCheckRef.current.lastCheck=now;
     foregroundCheckRef.current.inFlight=true;
     void latestRefreshRef.current().finally(()=>{foregroundCheckRef.current.inFlight=false});
   };
   window.addEventListener('focus',onForeground);
   document.addEventListener('visibilitychange',onForeground);
   return()=>{window.removeEventListener('focus',onForeground);document.removeEventListener('visibilitychange',onForeground)};
 },[user?.id]);
 async function login(){if(!client)return;setAuthBusy(true);setProblem('');try{const {error}=await client.auth.signInWithPassword({email:email.trim(),password});if(error)throw error;setPassword('')}catch(e){setProblem(displayError(e))}finally{setAuthBusy(false)}}
 async function logout(){await client?.auth.signOut()}
 async function submit(){
  if(offline||(typeof navigator!=='undefined'&&navigator.onLine===false)){
   setProblem('设备当前离线：已阻止本次考勤请求。恢复网络后先核对服务器记录，不要连续点击提交。');return;
  }
  if(!bridges||!canSubmit||!canSubmitToRoster({roster,studentId:selected,classId,owned})||!isValidDate(day)||submittedSession.includes(selected)||operationLock.current)return;
  if(uncertainSubmit&&uncertainSubmit.accountId===user?.id&&uncertainSubmit.classId===classId&&uncertainSubmit.day===day){
   setProblem('本班本日尚有未核实的考勤提交；请先点击「核对提交结果」，避免覆盖未确认记录。');return;
  }
  const operationScope=scopeRef.current, submittedStudent=selected, submittedDay=day, submittedClass=classId, submittedAccount=user!.id;
  const intentScope={accountId:submittedAccount,classId:submittedClass,day:submittedDay};
  const intent=beginWriteIntent(browserDurablePendingStorage(),'submit',intentScope,submittedStudent);
  if(!intent.ok){
   setRecoveryRevision(v=>v+1);
   setProblem(intent.reason==='storage'?'当前浏览器不能安全保存未确认操作标记，已阻止本次提交；请检查隐私模式或浏览器存储设置。':intent.reason==='invalid'?'发现损坏或过期的未确认考勤标记。为避免重复写入，已保留该标记并停止本次提交；请先在旧版核对记录。':'本班本日还有尚未确认的提交，请先核对服务器结果。');
   return;
  }
  operationLock.current=true;
  setRecoveryRevision(v=>v+1);
  setBusyId('submit');setProblem('');setFeedback('');
  try{
   await withUncertainWriteDeadline(()=>bridges.writer.submit({classId:submittedClass,studentId:submittedStudent,entryType:'考勤',date:submittedDay,status:attendance,note}));
   const markerCleared=finishKnownWrite(browserDurablePendingStorage(),'submit',intentScope,submittedStudent);
   setRecoveryRevision(v=>v+1);
   if(!markerCleared){
    if(scopeRef.current===operationScope){
     setUncertainSubmit({accountId:submittedAccount,classId:submittedClass,day:submittedDay,studentId:submittedStudent});
     setProblem('服务器已确认考勤申请提交成功，但本机操作标记没有安全清除；继续锁定重复提交，请重新核对后再操作。');
    }
    return;
   }
   if(scopeRef.current===operationScope){
    setUncertainSubmit(null);setNote('');setAttendance('出勤');setPage(1);
    setSubmittedSession(prev=>markSubmissionConfirmed(prev,submittedStudent));
    setSelected(nextOutstanding(roster,[...submittedSession,submittedStudent],submittedStudent));
    const refreshed=await refreshAfterConfirmedWrite(()=>loadData());
    if(scopeRef.current===operationScope){
     if(refreshed.ok)setFeedback('申请已提交待审核，尚未计入正式考勤。');
     else setProblem('服务器已确认提交成功，但页面数据尚未刷新完成，请手动重新核对班级权限和记录，切勿重复提交。'+(refreshed.error?' '+displayError(refreshed.error):''));
    }
   }
  }catch(e){
   const unknown=uncertainWriteOutcome(e);
   if(!unknown){finishKnownWrite(browserDurablePendingStorage(),'submit',intentScope,submittedStudent);setRecoveryRevision(v=>v+1)}
   if(scopeRef.current===operationScope){
    if(unknown){
     setUncertainSubmit({accountId:submittedAccount,classId:submittedClass,day:submittedDay,studentId:submittedStudent});
     setProblem('提交结果暂时无法确认：服务器可能已保存申请。已暂停本班本日后续考勤提交，请先核对「我的提交记录」。');
    }else setProblem(displayError(e));
   }
  }finally{operationLock.current=false;setBusyId('')}
 }
 async function reconcileUncertainSubmission(){
  if(offline||(typeof navigator!=='undefined'&&navigator.onLine===false)){
   setProblem('网络仍未恢复，无法执行只读核对。未确认操作标记会继续保留。');return;
  }
  if(!uncertainSubmit||!bridges||!user||operationLock.current||authorizationBlocked||authorizationChecking)return;
  const pending=uncertainSubmit;
  if(pending.accountId!==user.id||pending.classId!==classId||pending.day!==day)return;
  operationLock.current=true;setBusyId('verify');setProblem('');setFeedback('');
  try{
   const records=await withReadDeadline(()=>bridges.writer.verifySubmission({classId:pending.classId,studentId:pending.studentId,date:pending.day}));
   if(scopeRef.current!==`${pending.accountId}:${pending.classId}:${pending.day}`)return;
   if(hasConfirmedAttendance(records)){
    setSubmittedSession(prev=>markSubmissionConfirmed(prev,pending.studentId));
    const cleared=finishKnownWrite(browserDurablePendingStorage(),'submit',{accountId:pending.accountId,classId:pending.classId,day:pending.day},pending.studentId);
    setRecoveryRevision(v=>v+1);
    if(!cleared){
     setProblem('服务器已确认存在本次考勤申请，但本机未确认操作标记清除失败；继续锁定重复提交。请检查浏览器存储后重新核对。');
     return;
    }
    setUncertainSubmit(null);
    const refreshed=await refreshAfterConfirmedWrite(()=>loadData());
    if(refreshed.ok)setFeedback('已在服务器查询到该学生本日的考勤申请；请到「我的提交记录」核对状态，不要再次提交。');
    else setProblem('服务器已经查到本次考勤申请，未确认标记已安全核销，但列表刷新失败；请手动重新读取记录，不要再次提交。');
   }else setProblem(records.length?'仅查到历史驳回或状态无法确认的考勤申请，不能证明本次提交已完成；继续锁定，请在旧版核实。':'未查到可见申请，但仍无法证明之前的写入未发生。为避免重复，当前页面继续锁定本次提交，请从旧版核实后再操作。');
  }catch(e){
   if(scopeRef.current===`${pending.accountId}:${pending.classId}:${pending.day}`)
    setProblem('核对失败，继续禁止重复提交。请检查网络或使用旧版核实：'+displayError(e));
  }finally{operationLock.current=false;setBusyId('')}
 }
 async function review(id:string,action:'approve'|'reject'){
  if(offline||(typeof navigator!=='undefined'&&navigator.onLine===false)){
   setProblem('设备当前离线：已阻止审批请求。恢复网络并重新核对申请后再操作。');return;
  }
  if(!bridges||!canWrite||!owned||!canReviewSubmission(items,id,action)||operationLock.current)return;
  if(uncertainReview&&uncertainReview.accountId===user?.id&&uncertainReview.classId===classId){
   setProblem('本班尚有未确认的审核结果，请先核对服务器状态，避免覆盖未确认记录。');return;
  }
  const account=user!.id, submittedClass=classId,operationScope=scopeRef.current;
  const intentScope={accountId:account,classId:submittedClass};
  const intent=beginWriteIntent(browserDurablePendingStorage(),'review',intentScope,id);
  if(!intent.ok){
   setRecoveryRevision(v=>v+1);
   setProblem(intent.reason==='storage'?'当前浏览器不能安全保存未确认审核标记，已阻止本次审核；请检查浏览器存储设置。':intent.reason==='invalid'?'发现损坏或过期的未确认审核标记。已保留标记并暂停本班审核；请先在旧版核对原申请状态。':'本班有上一笔审核结果尚未确认，请先核对服务器状态。');
   return;
  }
  operationLock.current=true;
  setRecoveryRevision(v=>v+1);
  setBusyId(id);setProblem('');setFeedback('');
  try{
   await withUncertainWriteDeadline(()=>bridges.writer.review(id,action,reviewNotes[id]??''));
   const markerCleared=finishKnownWrite(browserDurablePendingStorage(),'review',intentScope,id);
   setRecoveryRevision(v=>v+1);
   if(!markerCleared){
    if(activeAccountId.current===account&&scopeRef.current.startsWith(`${account}:${submittedClass}:`)){
     setUncertainReview({accountId:account,classId:submittedClass,id});
     setProblem('服务器已确认审核成功，但本机操作标记未能安全清除；保留重复审批锁，请重新核对。');
    }
    return;
   }
   if(activeAccountId.current===account&&scopeRef.current.startsWith(`${account}:${submittedClass}:`))setUncertainReview(null);
   if(scopeRef.current===operationScope){
    const refreshed=await refreshAfterConfirmedWrite(()=>loadData());
    if(scopeRef.current===operationScope){
     if(refreshed.ok)setFeedback(action==='approve'?'审核已通过，服务端事务已返回结果。':'已驳回，并保留审核原因。');
     else setProblem('服务器已确认审核处理完成，但刷新页面记录失败。不要再次审批；请重新校验授权后查看审核结果。'+(refreshed.error?' '+displayError(refreshed.error):''));
    }
   }
  }catch(e){
   const unknown=uncertainWriteOutcome(e);
   if(!unknown){finishKnownWrite(browserDurablePendingStorage(),'review',intentScope,id);setRecoveryRevision(v=>v+1)}
   if(activeAccountId.current===account&&scopeRef.current.startsWith(`${account}:${submittedClass}:`)){
    if(unknown){
     setUncertainReview({accountId:account,classId:submittedClass,id});
     setProblem('审核结果未知：可能已经完成数据库事务。已暂停本班后续审核，请先核对服务器状态。');
    }else setProblem(displayError(e));
   }
  }finally{operationLock.current=false;setBusyId('')}
 }
 async function reconcileUncertainReview(){
  if(offline||(typeof navigator!=='undefined'&&navigator.onLine===false)){
   setProblem('网络仍未恢复，无法核对审核入账；操作锁会继续保留。');return;
  }
  if(!bridges||!user||!uncertainReview||operationLock.current||authorizationBlocked||authorizationChecking)return;
  const pending=uncertainReview;
  if(pending.accountId!==user.id||pending.classId!==classId)return;
  operationLock.current=true;setBusyId('verify-review');setProblem('');setFeedback('');
  try{
   const record=await withReadDeadline(()=>bridges.writer.verifyReview({classId:pending.classId,submissionId:pending.id}));
   if(activeAccountId.current!==pending.accountId||classId!==pending.classId)return;
   if(record.status==='已通过'||record.status==='已驳回'){
    // verifyReview has independently checked the official attendance row
    // for "已通过". The record alone is not proof of posting.
    const cleared=finishKnownWrite(browserDurablePendingStorage(),'review',{accountId:pending.accountId,classId:pending.classId},pending.id);
    setRecoveryRevision(v=>v+1);
    if(!cleared){
     setProblem('审核记录已核实，但本机未确认审核标记无法安全清除；继续锁定，切勿重复审批。');
     return;
    }
    setUncertainReview(null);
    const refreshed=await refreshAfterConfirmedWrite(()=>loadData());
    if(refreshed.ok)setFeedback('服务器已确认此申请状态：'+record.status+'。请核对实际记录，不要再次批准。');
    else setProblem('服务器已核实审核状态为「'+record.status+'」，未确认标记已核销，但刷新列表失败；请重新读取，不要再次审批。');
   }else{
    setProblem('服务器目前仍显示待审核，可能存在未完成请求。为避免重复，暂不解锁此申请；请通过正式系统核实。');
   }
  }catch(e){
   if(activeAccountId.current===pending.accountId&&classId===pending.classId)setProblem('审核结果核对失败，继续锁定重复审批：'+displayError(e));
  }finally{operationLock.current=false;setBusyId('')}
 }
 const names=useMemo(()=>new Map(roster.map(s=>[s.id,s.name])),[roster]);

 // Page count is now owned by ReviewPanel.
 useEffect(()=>{
  setSubmittedSession([]);setSelected('');setAttendance('出勤');setNote('');
  const marker=user?.id&&classId&&isValidDate(day)?inspectPendingMarker(browserDurablePendingStorage(),'submit',{accountId:user.id,classId,day}):null;
  setUncertainSubmit(marker?.id&&user?{accountId:user.id,classId,day,studentId:marker.id}:null);
 },[classId,day,user?.id]);
 function selectView(next:View){if(!pilotRouteAllowed(next,rcCorePilot))return;requestSeq.current++;setDossierId('');setView(next);setMoreOpen(nav.slice(4).some(([key])=>key===next));setPage(1);setMobile(false);setFeedback('')}
 function locateRecovery(item:{kind:string;classId:string;day:string|null;id:string|null}){
  if(!user||!item.id||!authorizedClassIds.includes(item.classId)||authorizationBlocked||authorizationChecking)return;
  if(item.kind==='submit'&&(!item.day||!isValidDate(item.day)))return;
  if(item.kind!=='submit'&&item.kind!=='review')return;
  if(item.kind==='review'&&!classes.some(c=>c.id===item.classId)){
   setProblem('本账号当前不是该班班主任，不能直接核对审核结果。请从原系统联系有权限的班主任。');return;
  }
  if(item.classId!==classId){
   invalidateSelectedClass(authorizationSeq,requestSeq);
   loadedScopeRef.current='';
   setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setTotal(null);setAudits([]);setAuditTotal(null);setPendingCount(null);
   setClassId(item.classId);setSubmittedSession([]);setSelected('');
  }
  if(item.kind==='submit')setDay(item.day!);
  selectView(item.kind==='submit'?'entry':'review');
 }
 // The mobile feedback action must only expose a currently authorized,
 // account- and class-matching marker. It ONLY navigates to the existing
 // read-only reconciliation UI and never repeats the original write.
 const activePendingReview=Boolean(user&&isAuthorizedClass&&owned&&uncertainReview
  &&uncertainReview.accountId===user.id&&uncertainReview.classId===classId);
 const activePendingSubmit=Boolean(user&&isAuthorizedClass&&uncertainSubmit
  &&uncertainSubmit.accountId===user.id&&uncertainSubmit.classId===classId&&uncertainSubmit.day===day);
 const pendingFeedbackKind=activePendingReview?'review':activePendingSubmit?'submit':null;
 const accountSnapshotPending=activeAccountId.current!==(user?.id??'');
 if(accountSnapshotPending)return <div className="auth-shell"><section className="auth-card"><h1>正在切换登录身份</h1><p>旧账号数据已暂时隐藏，正在重新确认当前账号的班级授权。</p></section></div>;
 // During a permission revalidation, do not render an old class roster or audit snapshot.
 // Preserve the in-memory snapshot for success, but hide all sensitive UI until verified.
 if(user && classId && authorizationChecking)return <div className="auth-shell" role="status" aria-live="polite"><section className="auth-card"><div className="brand-icon">✦</div><h1>正在重新验证班级权限</h1><p>验证期间已临时隐藏学生名单、审核记录和操作日志。</p><p className="muted">确认授权后会自动恢复当前页面；如权限已失效，将清除旧数据并停止操作。</p></section></div>;
 // Fail closed: child panels contain their own scoped snapshots and must be unmounted
 // after revocation or a class mismatch; clearing only parent arrays is insufficient.
 if(user&&(authorizationBlocked||(classId&&!isAuthorizedClass)))return <div className="auth-shell" role="alert"><section className="auth-card"><div className="brand-icon">✦</div><h1>班级授权需要重新确认</h1><p>当前已隐藏所有学生、宿舍、值日、家校沟通、积分和审核页面，防止显示旧授权的数据。</p><p className="muted">复核失败不代表原有数据丢失。请检查网络或班级授权后重新验证。</p><Button secondary onClick={()=>void verifiedRefresh()}>重新验证授权</Button></section></div>;
 if(!configured)return previewLayout?<SafePreviewWorkspace onExit={()=>setPreviewLayout(false)}/>:<div className="auth-shell"><section className="auth-card"><div className="brand-icon">✦</div><h1>智慧班级工作台</h1><p>V7.0 Alpha 47 · 安全技术预览</p><Message kind="info" message={import.meta.env.PROD?"公网部署已成功。本页面是无数据库连接的安全技术预览：暂不能登录、读取学生信息或登记考勤。正式业务请继续使用原有系统。":"本地尚未配置 Supabase 公共连接参数。请根据 .env.example 创建 .env.local，填写公共 URL 和 publishable key；不得填写管理员密钥。"} /><button type="button" className="button full" onClick={()=>setPreviewLayout(true)}>查看各模块界面布局（无数据）</button><p className="muted">当前预览不连接真实数据库，不显示或伪造真实学生资料，亦不启用业务写入。</p></section></div>;
 if(!user)return <div className="auth-shell"><form className="auth-card" onSubmit={e=>{e.preventDefault();void login()}}><div className="brand-icon">✦</div><h1>智慧班级工作台</h1><p>欢迎回来 · 请使用现有 Supabase 账号</p><label>登录邮箱<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label><label>密码<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><button className="button full" disabled={authBusy}>{authBusy?'正在登录…':'登录工作台'}</button>{problem&&<Message kind="error" message={problem}/>}<p className="muted">无演示账号，无默认密码。所有数据遵循现有数据库授权。</p></form></div>;
 return <div className="shell"><aside className={`sidebar ${mobile?'shown':''}`}><div className="brand"><div className="brand-icon">✦</div><div><strong>智慧班务</strong><small>SMART CLASS · ALPHA 47</small></div><button className="icon-btn close-nav" onClick={()=>setMobile(false)} aria-label="关闭菜单"><X size={20}/></button></div><WorkspaceNavigation items={pilotNav(nav,owned,rcCorePilot)} current={view} onNavigate={selectView} expanded={moreOpen} onExpand={setMoreOpen} extraLabel="管理与分析"/><div className="side-foot"><div className="sidebar-hint">新旧并行 · 正式业务仍保留旧版</div><button className="nav-link" onClick={()=>void logout()}><LogOut size={19}/>退出登录</button></div></aside>{mobile&&<button className="scrim" aria-label="关闭侧边栏" onClick={()=>setMobile(false)}/>}
 <div className="main"><header className="topbar"><button className="icon-btn hamburger" onClick={()=>setMobile(true)} aria-label="打开菜单"><Menu size={22}/></button><span>智慧班务 / <strong>{nav.find(x=>x[0]===view)?.[1]}</strong></span><div className="top-right"><span className="version">V7.0 · Alpha 47</span><button className="icon-btn" onClick={()=>void verifiedRefresh()} title="重新校验授权并刷新" aria-label="刷新数据"><RefreshCw size={18}/></button></div></header><main className="content"><div className="top-heading"><div><div className="eyebrow">CLASS WORKSPACE / 安全并行改造</div><h1>{nav.find(x=>x[0]===view)?.[1]}</h1><p>常用事项集中操作，数据按登录身份和班级权限展示。</p></div><label className="class-picker">当前班级<select value={classId} onChange={e=>{invalidateSelectedClass(authorizationSeq,requestSeq);setAuthorizationChecking(false);setLoading(false);setProblem('');loadedScopeRef.current='';setStudents([]);setRoster([]);setRosterLoaded(false);setItems([]);setTotal(null);setAudits([]);setAuditTotal(null);setPendingCount(null);setClassId(e.target.value);setPage(1);setSelected('');setSubmittedSession([])}}><option value="">请选择班级</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}{delegated.map(c=><option key={c.class_id} value={c.class_id}>授权班级 · {c.duty||c.class_id.slice(0,8)}</option>)}</select></label></div>
 <div className="notice">当前为 Alpha 47 开发版本。{writesEnabled?'写入开关已开启：仍需先完成隔离环境的权限与事务验收。':'默认只读：正式提交和审批已锁定。'} {legacyNotice}</div>
 <RecoveryInbox items={recoveryQueue.items} unavailable={recoveryQueue.unavailable} truncated={recoveryQueue.truncated} classNames={recoveryClassNames} onLocate={locateRecovery}/>
 <WorkspaceActionFeedback offline={offline} recheckRequired={networkNeedsRevalidation} problem={problem} feedback={feedback}
  pendingKind={pendingFeedbackKind}
  refreshing={loading||authorizationChecking}
  onRefreshAuthorized={()=>void verifiedRefresh()}
  onLocatePending={()=>{
   if(activePendingReview&&uncertainReview)locateRecovery({
    kind:'review',classId:uncertainReview.classId,day:null,id:uncertainReview.id
   });
   else if(activePendingSubmit&&uncertainSubmit)locateRecovery({
    kind:'submit',classId:uncertainSubmit.classId,day:uncertainSubmit.day,id:uncertainSubmit.studentId
   });
  }}/>
 {loading&&<div className="muted loading" role="status">正在读取数据…</div>}
 {!classId?<div className="panel"><h2>暂无可访问班级</h2><p className="muted">请确认班主任所有权或班干部授权状态；不要通过浏览器密钥绕过。</p><Button onClick={()=>void verifiedRefresh()} secondary>重新验证班级授权</Button></div>:<>
 {view==='dashboard'&&<><DashboardOverview coreOnly={rcCorePilot}
  className={classes.find(c=>c.id===classId)?.name??'授权班级'}
  studentCount={rosterLoaded?String(owned?students.length:roster.length):'—'}
  pendingCount={owned?pendingLabel(pendingCount):'—'}
  role={owned?'班主任':'班干部'}
  countNote={rosterLoaded?'当前授权班级在读名单':'名单未核实，不按 0 显示'}
  pendingNote={owned?'全班精确待审核计数；失败显示 —':'班干部不查看全班审核数量'}
  onNavigate={action=>{
   if(!pilotDashboardActionAllowed(action,rcCorePilot))return;
   if(action==='students'){selectView('students');return}
   if(action==='entry'){selectView('entry');return}
   if(action==='review'){selectView('review');return}
   if(action==='events'){setLinkedStudentId('');setRecordTab('events');selectView('records');return}
   if(action==='cases'){setCaseDraft(null);setCaseStudentId('');setCaseFocusId('');setRecordTab('cases');selectView('records');return}
   if(action==='relations'){setLinkedStudentId('');setStudentTab('relations');selectView('students');return}
   if(action==='reports'){selectView('reports');return}
   if(action==='archive'){selectView('archive')}
  }}/>{!rcCorePilot&&!authorizationChecking&&!authorizationBlocked&&isAuthorizedClass&&<><TaskInboxPanel key={`${user.id}:${classId}:inbox`} load={fetchTaskInbox} roster={roster} onOpen={openExactCase}/><CaseDueReminderPanel key={`${user.id}:${classId}:due`} load={fetchDueDigest} roster={roster} onOpen={openExactCase}/><CaseNudgeInboxPanel key={`${user.id}:${classId}:nudges`} load={fetchPendingNudges} onOpen={openExactCase}/>{owned&&<FamilyFollowupPanel key={`${user.id}:${classId}:family-followups`} load={fetchFamilyFollowups} roster={roster} onOpen={openExactCase}/>}</>}</>}
 {view==='students'&&<>
   {owned&&!rcCorePilot&&<div className="student-center-tabs" role="group" aria-label="学生中心子模块"><button type="button" aria-pressed={studentTab==='roster'} className={studentTab==='roster'?'active':''} onClick={()=>setStudentTab('roster')}>花名册与档案</button><button type="button" aria-pressed={studentTab==='organization'} className={studentTab==='organization'?'active':''} onClick={()=>setStudentTab('organization')}>座位 · 宿舍 · 班干部</button><button type="button" aria-pressed={studentTab==='relations'} className={studentTab==='relations'?'active':''} onClick={()=>{setLinkedStudentId('');setStudentTab('relations')}}>用户关系</button><button type="button" aria-pressed={studentTab==='guardians'} className={studentTab==='guardians'?'active':''} onClick={()=>{setGuardianFocusStudentId('');setStudentTab('guardians')}}>家庭联系人</button></div>}
   {(rcCorePilot||!owned||studentTab==='roster')&&<><StudentsPanel students={owned?students:roster} search={search} onSearch={setSearch} loading={loading} onSelect={owned&&!rcCorePilot?setDossierId:undefined} selectedId={dossierId}/>{owned&&!rcCorePilot&&!loading&&students.length>0&&<BulkGrowthReportPanel key={user.id+':'+classId} students={students} className={classes.find(c=>c.id===classId)?.name??'当前班级'} readPage={bulkReadPage} readSummary={bulkReadSummary}/>}
   {owned&&!rcCorePilot&&dossierId&&<StudentDossierPanel student={students.find(st=>st.id===dossierId)} fetchPage={fetchDossierPage} fetchCaseSummary={fetchDossierCaseSummary} className={classes.find(c=>c.id===classId)?.name??'当前班级'} onOpenCases={openStudentCases} onOpenGuardians={openStudentGuardians} onClose={()=>setDossierId('')}/>}</>}
   {owned&&!rcCorePilot&&studentTab==='organization'&&<ClassOrganizationPanel key={`${user.id}:${classId}`} load={fetchClassOrganization}/>}
   {owned&&!rcCorePilot&&studentTab==='relations'&&<RelationshipCenterPanel key={`${user.id}:${classId}:relations`} load={fetchRelationships} onStudent={openEventStudent} onEvents={openLinkedEvents} focusStudentId={linkedStudentId} onClearFocus={()=>setLinkedStudentId('')}/>}
   {owned&&!rcCorePilot&&studentTab==='guardians'&&<GuardianLinksPanel key={`${user.id}:${classId}:guardians:${guardianFocusStudentId}`} api={bridges!.guardians} classId={classId} students={roster} canWrite={moduleWrites.guardians} initialStudentId={guardianFocusStudentId} onStudent={openEventStudent}/>}  
  </>}
 {view==='entry'&&<AttendanceEntryPanel offline={offline} recheckRequired={networkNeedsRevalidation} roster={roster} completed={submittedSession} uncertainStudentId={uncertainSubmit?.accountId===user.id&&uncertainSubmit?.classId===classId&&uncertainSubmit?.day===day?uncertainSubmit.studentId:null} verifyUncertain={()=>void reconcileUncertainSubmission()} selected={selected} setSelected={setSelected} loading={loading} busy={Boolean(busyId)} day={day} setDay={setDay} attendance={attendance} setAttendance={setAttendance} note={note} setNote={setNote} classId={classId} owned={owned} canSubmit={canSubmit&&!Boolean(uncertainSubmit?.accountId===user.id&&uncertainSubmit?.classId===classId&&uncertainSubmit?.day===day)} submit={()=>void submit()}/> }
 {view==='review'&&<ReviewPanel offline={offline} recheckRequired={networkNeedsRevalidation} owned={owned} items={items} names={names} total={total} page={page} pageSize={pageSize} filter={filter} loading={loading} busy={Boolean(busyId)} cadreDirectory={cadreDirectory} uncertainReviewId={uncertainReview?.accountId===user.id&&uncertainReview?.classId===classId?uncertainReview.id:null} verifyReview={()=>void reconcileUncertainReview()} canWrite={canWrite&&!Boolean(uncertainReview?.accountId===user.id&&uncertainReview?.classId===classId)} notes={reviewNotes} setNotes={setReviewNotes} setFilter={setFilter} setPage={setPage} setPageSize={setPageSize} review={(id,action)=>void review(id,action)}/> }
 {view==='records'&&rcCorePilot&&(owned?
   <ClassRecordsPanel key={`${user.id}:${classId}:${recordFocusKind}:core`} load={fetchClassRecords} initialKind={recordFocusKind}/>
   :<section className="panel" aria-label="试运行本人提交记录"><h2>我的提交记录</h2><p className="muted">核心试运行中，班干部请在“审核中心”查看本人申请进度。完整事件模块尚未开放。</p><Button secondary onClick={()=>selectView('review')}>查看本人申请</Button></section>)}
 {view==='records'&&!rcCorePilot&&(!owned?<><div className="student-center-tabs" role="group" aria-label="班干部事件子模块"><button type="button" aria-pressed={recordTab!=='cases'} className={recordTab!=='cases'?'active':''} onClick={()=>setRecordTab('events')}>我的事件</button><button type="button" aria-pressed={recordTab==='cases'} className={recordTab==='cases'?'active':''} onClick={()=>{setCaseStudentId('');setCaseFocusId('');setRecordTab('cases')}}>协作工单</button></div>
   {recordTab!=='cases'&&<EventCenterPanel key={`${user.id}:${classId}:own-events`} load={fetchEventFeed} owned={false} onStudent={openEventStudent} onRecord={openEventRecord} focusStudentId={linkedStudentId} onClearFocus={()=>setLinkedStudentId('')}/>}
   {recordTab==='cases'&&<EventCaseBoard key={`${user.id}:${classId}:cases`} api={bridges!.cases} classId={classId} userId={user.id} owned={false} canWrite={moduleWrites.cases} students={roster} onStudent={openEventStudent} initialStudentId={caseStudentId} initialCaseId={caseFocusId} initialStatus={caseFilterStatus}/>}</>:<><div className="student-center-tabs" role="group" aria-label="班务记录子模块">
   <button type="button" className={recordTab==='activity'?'active':''} aria-pressed={recordTab==='activity'} onClick={()=>setRecordTab('activity')}>业务记录</button>
   <button type="button" className={recordTab==='rules'?'active':''} aria-pressed={recordTab==='rules'} onClick={()=>setRecordTab('rules')}>积分与违纪规则</button><button type="button" className={recordTab==='events'?'active':''} aria-pressed={recordTab==='events'} onClick={()=>{setLinkedStudentId('');setRecordTab('events')}}>事件中心</button><button type="button" className={recordTab==='cases'?'active':''} aria-pressed={recordTab==='cases'} onClick={()=>{setCaseDraft(null);setCaseStudentId('');setCaseFocusId('');setRecordTab('cases')}}>事件工单</button></div>
   {recordTab==='activity'&&<ClassRecordsPanel key={`${user.id}:${classId}:${recordFocusKind}`} load={fetchClassRecords} initialKind={recordFocusKind}/>}
   {recordTab==='events'&&<EventCenterPanel key={`${user.id}:${classId}:events`} load={fetchEventFeed} owned={owned} onStudent={openEventStudent} onRecord={openEventRecord} onCreateCase={moduleWrites.cases?openCaseFromEvent:undefined} onOpenCase={openExactCase} onRelations={openLinkedRelations} focusStudentId={linkedStudentId} onClearFocus={()=>setLinkedStudentId('')}/>} 
   {recordTab==='rules'&&<PointRulesPanel key={`${user.id}:${classId}`} load={fetchPointRules}/>}
   {recordTab==='cases'&&<EventCaseBoard key={`${user.id}:${classId}:cases`} api={bridges!.cases} classId={classId} userId={user.id} owned={true} canWrite={moduleWrites.cases} students={roster} onStudent={openEventStudent} initialDraft={caseDraft} initialStudentId={caseStudentId} initialCaseId={caseFocusId} initialStatus={caseFilterStatus}/>}</>)}
  {view==='archive'&&!rcCorePilot&&owned&&<>
   <div className="v7-module-tabs" role="group" aria-label="资料归档二级导航">
    <button type="button" aria-pressed={archiveTab==='closed'} className={archiveTab==='closed'?'active':''} onClick={()=>setArchiveTab('closed')}>结案工单档案</button>
    <button type="button" aria-pressed={archiveTab==='audit'} className={archiveTab==='audit'?'active':''} onClick={()=>setArchiveTab('audit')}>操作审计记录</button>
   </div>
   {archiveTab==='closed'&&<ClosedCaseArchivePanel key={`${user.id}:${classId}:closed-cases`} load={fetchClosedCaseArchive} roster={roster} onOpen={openExactCase} className={classes.find(c=>c.id===classId)?.name??'当前班级'}/>}
   {archiveTab==='audit'&&<AuditPanel audits={audits} total={auditTotal} page={page} pageSize={pageSize} loading={loading} setPage={setPage} setPageSize={setPageSize}/>}
  </>}
  {view==='reports'&&<>
   <div className="v7-module-tabs" role="group" aria-label="班级报告二级导航">
    <button type="button" aria-pressed={reportTab==='overview'} className={reportTab==='overview'?'active':''} onClick={()=>setReportTab('overview')}>数据概览</button>
    {owned&&!rcCorePilot&&<button type="button" aria-pressed={reportTab==='week'} className={reportTab==='week'?'active':''} onClick={()=>setReportTab('week')}>周报</button>}
    {owned&&!rcCorePilot&&<button type="button" aria-pressed={reportTab==='month'} className={reportTab==='month'?'active':''} onClick={()=>setReportTab('month')}>月报</button>}
    {owned&&!rcCorePilot&&<button type="button" aria-pressed={reportTab==='semester'} className={reportTab==='semester'?'active':''} onClick={()=>setReportTab('semester')}>学期总结</button>}
   </div>
   {(!owned||reportTab==='overview')&&<ReportsPanel items={items} rosterCount={owned?students.length:roster.length} rosterLoaded={rosterLoaded} pendingCount={pendingCount} owned={owned} total={total} loading={loading} onReview={()=>selectView('review')}/>}
   {owned&&reportTab==='overview'&&<SessionCheckinSummaryPanel key={user.id+':'+classId+':period-checkins'} load={fetchClassSessionCheckins}/>}
   {owned&&!rcCorePilot&&reportTab==='overview'&&<ClassCaseOverviewPanel key={`${user.id}:${classId}:case-overview`} load={fetchClassCaseOverview} roster={roster} onStatus={openCasesByStatus} onOpenCases={()=>openCasesByStatus('全部')}/>}
   {owned&&!rcCorePilot&&reportTab==='week'&&<WeeklyCaseReportPanel key={`${user.id}:${classId}:weekly-report`} load={fetchWeeklyCaseReport} className={classes.find(c=>c.id===classId)?.name??'当前班级'}/>}
   {owned&&!rcCorePilot&&reportTab==='month'&&<MonthlyCaseReportPanel key={`${user.id}:${classId}:monthly-report`} load={fetchMonthlyCaseReport} className={classes.find(c=>c.id===classId)?.name??'当前班级'}/>}
   {owned&&!rcCorePilot&&reportTab==='semester'&&<SemesterCaseSummaryPanel key={`${user.id}:${classId}:semester-summary`} load={fetchMonthlyCaseReport} loadBusiness={fetchClassSemesterCounts} classId={classId} className={classes.find(c=>c.id===classId)?.name??'当前班级'}/>}
  </>}
  {view==='archive'&&!rcCorePilot&&!owned&&<section className="panel placeholder"><div className="placeholder-icon">✧</div><h2>工作档案</h2><p>当前身份无法读取全班操作记录。正式归档功能仍使用旧版系统。</p><Button onClick={()=>selectView('dashboard')} secondary>返回工作台</Button></section>}
 </>}</main><nav className="bottom-nav">{nav.slice(0,4).map(([key,label,Icon])=><button key={key} className={view===key?'active':''} onClick={()=>selectView(key)}><Icon size={20}/><small>{label}</small></button>)}</nav></div></div>
}
