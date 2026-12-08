import {
  ArrowRight,BookOpen,CalendarCheck2,CheckCircle2,ClipboardCheck,
  ClipboardList,FileArchive,GraduationCap,LayoutDashboard,
  ShieldCheck,Sparkles,Users,Workflow
} from 'lucide-react';

type Action='students'|'entry'|'review'|'events'|'cases'|'relations'|'reports'|'archive';
type Props={
  className:string;
  studentCount:string;
  pendingCount:string;
  role:string;
  countNote:string;
  pendingNote:string;
  preview?:boolean;
  coreOnly?:boolean;
  onNavigate:(action:Action)=>void;
};
const entries=[
  {id:'entry',name:'考勤登记',desc:'按名单快速登记',Icon:CalendarCheck2,tone:'blue'},
  {id:'review',name:'审核中心',desc:'核对待办与审批',Icon:ClipboardCheck,tone:'orange'},
  {id:'students',name:'学生中心',desc:'花名册与成长档案',Icon:Users,tone:'violet'},
  {id:'events',name:'事件中心',desc:'班务动态与记录',Icon:Workflow,tone:'teal'},
  {id:'cases',name:'事件工单',desc:'跟进与处理闭环',Icon:ClipboardList,tone:'pink'},
  {id:'relations',name:'用户关系',desc:'授权范围内查看',Icon:GraduationCap,tone:'indigo'}
] as const;

export function DashboardOverview(p:Props){
 return <div className="bento-dashboard" aria-label="班级工作台总览">
  <section className="bento-hero">
   <div className="bento-hero-copy">
    <div className="bento-hero-eyebrow"><Sparkles size={15}/> CLASS OPERATIONS / 班级工作台</div>
    <h2>让每一项班务，<br/><span>都有清晰的进度。</span></h2>
    <p>从日常考勤到学生成长，重要事项集中管理，数据始终以当前账号的真实授权为准。</p>
    <div className="bento-hero-actions">
     <button type="button" className="bento-primary" onClick={()=>p.onNavigate('entry')}>开始考勤 <ArrowRight size={16}/></button>
     <button type="button" className="bento-subtle" onClick={()=>p.onNavigate('review')}>查看审核</button>
    </div>
   </div>
   <div className="bento-hero-art" aria-hidden="true">
    <div className="bento-orb bento-orb-a"/><div className="bento-orb bento-orb-b"/>
    <div className="bento-floating bento-floating-main"><LayoutDashboard size={32}/><span/></div>
    <div className="bento-floating bento-floating-check"><CheckCircle2 size={27}/></div>
    <div className="bento-floating bento-floating-book"><BookOpen size={25}/></div>
    <div className="bento-art-dots"/>
   </div>
   <span className="bento-hero-corner">V7 / WORKSPACE</span>
  </section>

  <div className="bento-metrics" aria-label="授权范围内的班级指标">
   <div className="bento-metric bento-tone-blue">
    <div className="bento-metric-head"><span>班级学生</span><Users size={20}/></div>
    <strong>{p.studentCount}</strong>
    <small>{p.countNote}</small>
   </div>
   <div className="bento-metric bento-tone-orange">
    <div className="bento-metric-head"><span>待审核事项</span><ClipboardCheck size={20}/></div>
    <strong>{p.pendingCount}</strong>
    <small>{p.pendingNote}</small>
   </div>
   <div className="bento-metric bento-tone-purple">
    <div className="bento-metric-head"><span>当前身份</span><ShieldCheck size={20}/></div>
    <strong className="bento-metric-role">{p.role}</strong>
    <small>{p.preview?'未连接数据库 · 仅预览布局':'由服务器授权决定可用功能'}</small>
   </div>
  </div>

  <div className="bento-dashboard-grid">
   <section className="bento-section bento-quick-section">
    <div className="bento-section-head"><div><span className="bento-overline">QUICK ACCESS</span><h3>常用工作入口</h3><p>把每天最常用的操作放在手边</p></div><span className="bento-section-pill">{p.coreOnly?'3 个核心入口':'6 个快捷入口'}</span></div>
    <div className="bento-shortcuts">
     {entries.map(({id,name,desc,Icon,tone})=>p.coreOnly&&id!=='entry'&&id!=='review'&&id!=='students'?null:<button key={id} type="button" className="bento-shortcut" onClick={()=>p.onNavigate(id)}>
      <span className={'bento-shortcut-icon tone-'+tone}><Icon size={21} strokeWidth={2}/></span>
      <span className="bento-shortcut-copy"><strong>{name}</strong><small>{desc}</small></span><ArrowRight size={15} className="bento-shortcut-arrow"/>
     </button>)}
    </div>
   </section>
   <section className="bento-section bento-focus-section">
    <div className="bento-section-head"><div><span className="bento-overline">TODAY'S FOCUS</span><h3>工作提示</h3><p>{p.className||'尚未选择班级'}</p></div></div>
    <div className="bento-focus-card">
     <span className="bento-focus-icon"><ShieldCheck size={21}/></span>
     <div><strong>{p.preview?'安全布局预览':'权限内的数据才会显示'}</strong><p>{p.preview?'这里不连接数据库，所有指标保留空值；点击快捷入口可体验模块布局。':'无法确认的数据会显示“—”，而不是显示虚假的零。'}</p></div>
    </div>
    <div className="bento-focus-card">
     <span className="bento-focus-icon bento-focus-icon-green"><CheckCircle2 size={21}/></span>
     <div><strong>考勤先提交，再审核</strong><p>登记与批准分开处理，未确认操作需先核对服务器结果。</p></div>
    </div>
    <div className="bento-focus-foot"><FileArchive size={16}/><span>{p.coreOnly?'当前只验收花名册、考勤、审核和只读记录。高级模块仍关闭。':'成长档案和学期总结仍保留原有入口'}</span></div>
   </section>
  </div>
 </div>;
}
