import {useState} from 'react';
import {LayoutDashboard,Users,ClipboardCheck,ClipboardList,BookOpen,CalendarCheck,Menu,X,ArrowLeft,ShieldCheck,Workflow,Network,ContactRound,BarChart3,Archive,KanbanSquare,NotebookPen} from 'lucide-react';
import {StudentsPanel} from './StudentsPanel';
import {ReportsPanel} from './ReportsPanel';
import {WorkspaceSectionHeading} from './WorkspaceSectionHeading';
import {WorkspaceModuleBanner} from './WorkspaceModuleBanner';
import {DashboardOverview} from './DashboardOverview';
import {WorkspaceNavigation} from './WorkspaceNavigation';
import {WorkflowHeading} from './WorkflowHeading';
import {EntryProgress} from './EntryProgress';
import {attendanceStatuses} from '../lib/domain.mjs';
import {EventRelationshipPreview} from './EventRelationshipPreview';
import {TaskInboxPreview} from './TaskInboxPreview';
import {CaseDeadlinePreview,CaseOverviewPreview} from './CaseDeadlinePreview';
import {CaseNudgeInboxPreview} from './CaseNudgeInboxPreview';
import {WeeklyCaseArchivePreview,StudentGrowthPreview} from './WeeklyCaseArchivePreview';

/** Public, browser-only layout sample. Contains no accounts, rows, fake students, keys or writes. */
const TABS=[
 ['overview','工作台',LayoutDashboard],
 ['students','学生中心',Users],
 ['attendance','考勤登记',ClipboardCheck],
 ['review','审核中心',ClipboardList],
 ['records','班务记录',BookOpen],
 ['reports','数据分析',BarChart3],
 ['duty','值日管理',CalendarCheck],
 ['events','事件中心',Workflow],
 ['relations','用户关系',Network],
 ['guardians','家庭联系人',ContactRound],
 ['cases','事件工单',KanbanSquare],
 ['semester','学期总结',NotebookPen],
 ['archive','资料归档',Archive]
] as const;
type Tab=typeof TABS[number][0];
export function SafePreviewWorkspace({onExit}:{onExit:()=>void}){
 const [tab,setTab]=useState<Tab>('overview'),[mobile,setMobile]=useState(false),[moreOpen,setMoreOpen]=useState(false),[search,setSearch]=useState(''),[kind,setKind]=useState('考勤');
 const change=(next:Tab)=>{setTab(next);setMoreOpen(TABS.slice(4).some(([key])=>key===next));setMobile(false)};
 const headline=TABS.find(x=>x[0]===tab)?.[1]??'工作台';
 return <div className="shell safe-workspace" aria-label="不连接数据库的界面布局预览">
  <aside className={`sidebar ${mobile?'shown':''}`}><div className="brand"><div className="brand-icon">✦</div><div><strong>智慧班务</strong><small>LAYOUT PREVIEW · NO DATA</small></div><button type="button" className="icon-btn close-nav" onClick={()=>setMobile(false)} aria-label="关闭预览菜单"><X size={20}/></button></div>
   <WorkspaceNavigation items={TABS} current={tab} onNavigate={change} expanded={moreOpen} onExpand={setMoreOpen} extraLabel="更多布局预览"/>
   <div className="side-foot"><div className="sidebar-hint">仅用于核对布局和交互。没有账号、学生资料、数据库请求或正式审批。</div><button type="button" className="nav-link" onClick={onExit}><ArrowLeft size={18}/>退出界面预览</button></div>
  </aside>
  {mobile&&<button type="button" className="scrim" aria-label="关闭预览菜单" onClick={()=>setMobile(false)}/>}
  <div className="main"><header className="topbar"><button type="button" className="icon-btn hamburger" onClick={()=>setMobile(true)} aria-label="打开预览菜单"><Menu size={22}/></button><span>智慧班务 / <strong>{headline}</strong></span><div className="top-right"><span className="version">Alpha 47 · 无数据界面预览</span><button type="button" className="icon-btn" onClick={onExit} title="退出预览" aria-label="退出预览"><X size={19}/></button></div></header>
   <main className="content"><div className="top-heading"><div><div className="eyebrow">CLASS WORKSPACE / 界面布局体验</div><h1>{headline}</h1><p>可体验页面切换及手机布局，无法读取或更改真实班级数据。</p></div><div className="preview-class-label">当前班级<strong>未连接</strong></div></div>
    <div className="notice safe-preview-banner"><ShieldCheck size={17}/><span>安全界面预览：以下为无数据的真实布局与纯本地事件流程模板，<strong>不含模拟学生和虚构业务记录</strong>；数据库访问、身份认证及业务写入均不可用。</span></div>
    {tab==='overview'&&<><DashboardOverview preview className="尚未连接班级" studentCount="—" pendingCount="—" role="仅预览"
      countNote="尚未连接学生名单" pendingNote="无法读取不显示为零"
      onNavigate={action=>{
       if(action==='entry'){change('attendance');return}
       if(action==='review'){change('review');return}
       if(action==='students'){change('students');return}
       if(action==='events'){change('events');return}
       if(action==='cases'){change('cases');return}
       if(action==='relations'){change('relations');return}
       if(action==='reports'){change('reports');return}
       if(action==='archive'){change('archive')}
      }}/>
      <details className="bento-secondary-preview"><summary>展开其他班级事务布局预览</summary>
       <TaskInboxPreview/><CaseDeadlinePreview/><CaseNudgeInboxPreview/>
      </details></>}
    {tab==='students'&&<><StudentsPanel students={[]} preview search={search} onSearch={setSearch} loading={false}/><StudentGrowthPreview/></>}
    {tab==='attendance'&&<section className="panel v7-workflow-panel"><WorkflowHeading mode="entry" preview title="考勤连续登记" description="可展开学生搜索布局，下一位登记与正式提交需要真实授权名单。"/><EntryProgress preview roster={[]} completed={[]} selected="" onSelect={()=>{}} loading={false}/>
     <div className="fields v7-entry-fields" aria-label="考勤字段安全布局预览">
      <label>选择学生<select disabled value=""><option value="">未连接授权名单</option></select></label>
      <label>日期<input type="date" disabled value="" readOnly/></label>
      <label className="wide">情况备注<textarea disabled rows={2} placeholder="登录授权后填写实际情况"/></label>
     </div>
     <div className="attendance-mobile-status" role="group" aria-label="考勤状态布局预览">{attendanceStatuses.map((v:string)=><button type="button" key={v} disabled>{v}</button>)}</div>
     <div className="v7-entry-readiness" role="status"><span className="v7-readiness-dot"/>尚未连接已授权学生名单。不能登记、核对或提交任何考勤。</div>
     <button type="button" disabled className="button">提交考勤（不可用）</button></section>}
    {tab==='review'&&<section className="panel v7-workflow-panel"><WorkflowHeading mode="review" preview title="审核与班干部协作" description="审核积压、重复申请及按提交人核对，示例页不生成虚构待办。"/><div className="v7-review-count"><span>当前筛选</span><strong>数量未知</strong></div><div className="preview-empty">暂无已授权的审核记录。这里不会生成虚构的待办或审核结果。</div><div className="v7-review-confirm" role="note"><strong>操作保护：正式审批需再次核对</strong><p>真实系统会显示学生、日期和考勤状态的二次确认，明确批准后才提交服务器；无数据预览不能触发审批。</p><button disabled type="button" className="button">确认入账（不可用）</button></div></section>}
    {tab==='records'&&<section className="panel class-records v7-records-center"><WorkspaceSectionHeading area="records" preview title="班务记录中心" description="六类业务分类查看、筛选和分页；此页只体验布局，不读取或导出记录。" meta="记录总数未知"/><div className="v7-records-caption"><strong>业务分类</strong><span>选择分类以预览页面结构</span></div><div className="record-tabs" role="group" aria-label="预览班务分类">{['考勤','请假','违纪','积分','值日','家校沟通'].map(x=><button key={x} type="button" aria-pressed={kind===x} className={kind===x?'active':''} onClick={()=>setKind(x)}>{x}</button>)}</div><div className="preview-empty">“{kind}”当前无可用数据。正式业务操作和导出均已禁用。</div></section>}
    {tab==='reports'&&<ReportsPanel preview items={[]} rosterCount={0} rosterLoaded={false} pendingCount={null} owned={false} total={null} loading={false} onReview={()=>change('review')}/>}
    {tab==='events'&&<><EventRelationshipPreview key="flow" mode="events"/><CaseOverviewPreview/><WeeklyCaseArchivePreview/></>}
    {tab==='relations'&&<EventRelationshipPreview key="links" mode="relations"/>}
    {tab==='guardians'&&<section className="panel guardian-center v7-module-panel"><WorkspaceModuleBanner module="family" preview title="家庭联系人关系" description="登记、核实与状态维护；尚未建立任何身份对应关系。" meta="联系人数量未知"/><div className="preview-empty">尚未连接授权班级或家庭联系人。本模块不会猜测家长身份、展示真实电话或生成虚构的联系人关系。</div><button className="button" type="button" disabled>登记联系人（预览不可用）</button></section>}
    {tab==='duty'&&<section className="panel v7-module-panel"><WorkspaceModuleBanner module="duty" preview title="九人值日分工" description="扫地、拖地、综合整理与排桌任务分工，建议排班不自动写入。" meta="任务人数已确认 · 学生未连接"/><p className="muted">仅展示已确认的任务数量；不安排具体学生，也不自动写入排班。</p><div className="preview-duty-grid">{[['扫地','4人'],['拖地','3人'],['综合整理','1人'],['排桌','1人']].map(([name,n])=><div className="preview-duty-tile" key={name}><strong>{name}</strong><span>{n}</span></div>)}</div><div className="preview-empty">正式版在已授权名单内做轮换、缺席替补与公平统计。</div></section>}
    {tab==='cases'&&<section className="panel v7-module-panel"><WorkspaceModuleBanner module="cases" preview title="事件工单 · 协作闭环" description="从事件创建、任务分派到反馈复核和结案，每个环节保留原始处理流水。" meta="工单数量未知"/><div className="v7-preview-workflow"><span>创建待分派</span><span>分派负责人</span><span>处理与复核</span><span>结案归档</span></div><div className="preview-empty">没有登录账号，不会读取或创建任何工单，也不会伪造负责人、截止时间和处理记录。</div><button type="button" className="button" disabled>创建工单（预览不可用）</button></section>}
    {tab==='semester'&&<section className="panel semester-case-summary v7-module-panel"><WorkspaceModuleBanner module="semester" preview title="班级学期综合工作总结" description="综合六类业务精确计数和事件工单操作流水，人工内容独立于统计。" meta="学期数据尚未核验"/><div className="weekly-metrics">{['六类业务记录','新建工单','结案操作','家校跟进'].map(k=><div className="weekly-metric" key={k}><strong>—</strong><span>{k}</span><small>未连接服务器</small></div>)}</div><div className="preview-empty">统计需要真实班主任授权与每个月完整数据，不能在预览中生成虚构的学期总结。</div><button type="button" className="button secondary" disabled>打印学期总结（预览不可用）</button></section>}
    {tab==='archive'&&<section className="panel closed-case-archive v7-module-panel"><WorkspaceModuleBanner module="archive" preview title="已结案事件档案" description="按类别和结案时间核对原工单和历史流水，整批打印前需要二次核对。" meta="档案数量未知"/><div className="v7-module-toolbar"><span>归档检索和打印</span><span className="v7-module-meta">只读版式</span></div><div className="preview-empty">未登录班主任，不能读取档案或操作审计记录；所有真实打印和导出按钮已禁用。</div><button type="button" className="button secondary" disabled>核对并打印全部（预览不可用）</button></section>}
   </main>
   <nav className="bottom-nav">{TABS.slice(0,4).map(([id,label,Icon])=><button type="button" key={id} className={tab===id?'active':''} onClick={()=>change(id)}><Icon size={20}/><small>{label}</small></button>)}</nav>
  </div>
 </div>;
}
