import {useEffect,useMemo,useRef,useState} from 'react';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {activatePrintArea} from '../lib/print-scope.mjs';
import {PrintDocument} from './PrintDocument';
import {schoolToday} from '../lib/case-deadline-model.mjs';
import {reportProvenance,provenanceText} from '../lib/report-provenance.mjs';
import {collectCompleteArchive,MAX_ARCHIVE_PRINT_ROWS} from '../lib/complete-case-archive.mjs';
import {CASE_KINDS} from '../lib/event-case-api.mjs';
import type {StudentItem} from '../lib/bridge';
import {WorkspaceModuleBanner} from './WorkspaceModuleBanner';

type ArchiveItem={id:string;class_id:string;student_id:string;kind:string;title:string;status:string;created_at:string;closed_at:string};
type ArchiveResult={items:ArchiveItem[];count:number;page:number;pageSize:number};
type Props={
 load:(filters:{page:number;pageSize:number;kind:string;from:string;to:string})=>Promise<ArchiveResult>;
 roster:StudentItem[];onOpen:(caseId:string)=>void;className:string;
};
const fmt=(value:string)=>{
 try{return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value))}
 catch{return '日期无效'}
};
export function ClosedCaseArchivePanel({load,roster,onOpen,className}:Props){
 const [kind,setKind]=useState('全部'),[from,setFrom]=useState(''),[to,setTo]=useState('');
 const [page,setPage]=useState(1),[data,setData]=useState<ArchiveResult|null>(null);
 const [busy,setBusy]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0),seq=useRef(0);
 const [allArchive,setAllArchive]=useState<{items:ArchiveItem[];count:number;pageCount:number}|null>(null);
 const archiveListRef=useRef<HTMLDivElement>(null);
 const goPage=(next:number)=>{setPage(next);archiveListRef.current?.scrollIntoView({block:'start'});};
 const [verifiedDate,setVerifiedDate]=useState('');
 const [allBusy,setAllBusy]=useState(false),[allError,setAllError]=useState('');
 const allSeq=useRef(0);
 // Filters, owner-reader change and manual refresh must invalidate every cached bulk print.
 useEffect(()=>{allSeq.current++;setAllArchive(null);setVerifiedDate('');setAllError('');setAllBusy(false)},[kind,from,to,load,revision]);
 const prepareFull=async()=>{
  if(allBusy||busy||!data||data.count===0)return;
  const token=++allSeq.current;
  setAllBusy(true);setAllArchive(null);setVerifiedDate('');setAllError('');
  try{
   const result=await withReadDeadline(()=>collectCompleteArchive(load,{kind,from,to}),45000);
   if(token===allSeq.current){setVerifiedDate(schoolToday());setAllArchive(result)}
  }catch(e){if(token===allSeq.current)setAllError(e instanceof Error?e.message:'完整档案读取失败');}
  finally{if(token===allSeq.current)setAllBusy(false)}
 };
 useEffect(()=>{
  const current=++seq.current;setData(null);setError('');setBusy(true);
  withReadDeadline(()=>load({page,pageSize:10,kind,from,to}))
   .then(v=>{if(current===seq.current)setData(v)})
   .catch(()=>{if(current===seq.current)setError('结案记录读取失败，请检查日期、班主任权限或数据库模块是否完成迁移。')})
   .finally(()=>{if(current===seq.current)setBusy(false)});
  return ()=>{seq.current++};
 },[load,page,kind,from,to,revision]);
 const names=useMemo(()=>new Map(roster.map(s=>[s.id,s.name])),[roster]);
 const pages=data?Math.max(1,Math.ceil(data.count/10)):null;
 const archiveSource=allArchive?provenanceText(reportProvenance({type:'closed-archive',generatedOn:verifiedDate,scope:`${className} · ${kind} · ${from||'不限'} 至 ${to||'不限'} · 全部 ${allArchive.count} 条`,sources:['已授权结案工单分页记录','两轮页面内容一致性核对'],limitations:'打印件为核对时数据，非数据库事务快照；不包含工单全部处理流水。'})):'';
 return <section className="panel closed-case-archive v7-module-panel" aria-label="班级结案工单档案">
  <WorkspaceModuleBanner module="archive" title="已结案事件档案" description="按类别和结案日期查找原工单，查看完整处理流水；不复制和覆盖历史。" meta={busy?'正在核对档案':'原始记录 · 可核对打印'}/>
  <div className="v7-module-toolbar"><span>归档检索与打印</span><button type="button" className="record-refresh" disabled={busy} onClick={()=>setRevision(v=>v+1)}>刷新档案</button></div>
  <div className="archive-filter-row">
   <label>事件类别 <select value={kind} onChange={e=>{setKind(e.target.value);setPage(1)}}><option>全部</option>{CASE_KINDS.map(x=><option key={x}>{x}</option>)}</select></label>
   <label>结案开始日期 <input type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setPage(1)}}/></label>
   <label>结案结束日期 <input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setPage(1)}}/></label>
   <button type="button" className="record-refresh" onClick={()=>{setKind('全部');setFrom('');setTo('');setPage(1)}}>清除筛选</button>
  </div>
  <div className="case-archive-shortcuts">
   <button type="button" className="record-refresh" onClick={()=>{setKind('家校沟通');setPage(1)}}>只看家校沟通结案</button>
   <button type="button" className="button secondary" disabled={busy||!data||data.items.length===0||allBusy} onClick={()=>activatePrintArea("print-archive-page")}>打印当前页档案</button>
   <button type="button" className="button secondary" disabled={busy||!data||data.count===0||allBusy} onClick={()=>void prepareFull()}>{allBusy?'正在核对全部页面…':'核对并加载全部页（上限'+MAX_ARCHIVE_PRINT_ROWS+'条）'}</button>
   {allArchive&&<button type="button" className="button" onClick={()=>activatePrintArea("print-archive-all")}>打印已核对的全部 {allArchive.count} 条</button>}
   {data&&<span className="muted">符合条件：{data.count} 条工单</span>}
  </div>
  {busy&&<p className="muted" role="status">正在按条件读取服务器结案记录…</p>}
  {allBusy&&<p className="muted" role="status">正在两轮读取全部筛选页，核对记录数量、顺序与关键内容；完成前不会启用整批打印。</p>}
  {allError&&<p role="alert" className="notice error">{allError}</p>}
  {allArchive&&<p className="muted" role="status">已对 {allArchive.pageCount} 页进行两轮核对，共 {allArchive.count} 条且无重复。可打印本次核对结果；筛选或手动刷新后需要重新核对。</p>}
  {error&&<p className="notice error" role="alert">{error}</p>}
  {data&&<div className="closed-case-list" ref={archiveListRef} tabIndex={-1}>
   {data.items.map(item=><article className="closed-case-item" key={item.id}>
    <div className="closed-case-item-head"><span className="event-type">{item.kind}</span><strong>{item.title}</strong><span className="event-state">已结案</span></div>
    <p className="muted">关联学生：{names.get(item.student_id)??'当前花名册外历史学生'} · 结案：{fmt(item.closed_at)}</p>
    <button type="button" className="button secondary" onClick={()=>onOpen(item.id)}>查看原工单与完整处理流水</button>
   </article>)}
   {data.items.length===0&&<div className="preview-empty">当前筛选条件下没有已结案工单。本页不会把读取失败显示成“没有记录”。</div>}
  </div>}
  <div className="record-pagination" aria-label="已结案工单分页">
   <button type="button" disabled={busy||page<=1} onClick={()=>goPage(Math.max(1,page-1))}>上一页</button>
   <span>第 {page} / {pages??'—'} 页</span>
   <button type="button" disabled={busy||!data||page>=pages!} onClick={()=>goPage(page+1)}>下一页</button>
  </div>
  {data&&<PrintDocument id="print-archive-page">
   <h1>{className} · 已结案事件工单档案</h1>
   <p>筛选类别：{kind}　结案起止：{from||'不限'} — {to||'不限'}</p>
   <p>第 {page} 页 · 当前打印 {data.items.length} 条 · 符合条件共 {data.count} 条（仅打印本页）</p>
   <table><thead><tr><th>序号</th><th>学生</th><th>类别</th><th>原工单标题</th><th>结案日期</th></tr></thead>
    <tbody>{data.items.map((item,i)=><tr key={item.id}><td>{(page-1)*10+i+1}</td><td>{names.get(item.student_id)??'历史学生'}</td><td>{item.kind}</td><td>{item.title}</td><td>{fmt(item.closed_at)}</td></tr>)}</tbody>
   </table>
   <p>仅供班主任内部核对；归档表是工单摘要，具体处理依据及原始记录需打开工单核实。</p>
  </PrintDocument>}
  {allArchive&&<PrintDocument id="print-archive-all">
   <h1>{className} · 已结案事件工单完整筛选档案</h1>
   <p>筛选类别：{kind}　结案范围：{from||'不限'} — {to||'不限'}</p>
   <p>本次已核对 {allArchive.pageCount} 页，共 {allArchive.count} 条；仅用于班主任内部核对。</p><pre>{archiveSource}</pre>
   <table><thead><tr><th>序号</th><th>学生</th><th>类别</th><th>原工单标题</th><th>结案日期</th></tr></thead>
    <tbody>{allArchive.items.map((item,i)=><tr key={item.id}><td>{i+1}</td><td>{names.get(item.student_id)??'历史学生'}</td><td>{item.kind}</td><td>{item.title}</td><td>{fmt(item.closed_at)}</td></tr>)}</tbody>
   </table>
   <p>生成前对所有页面进行了两轮一致性核对；这不是数据库事务快照。打印前若有其他人更改工单，仍可能出现新变化，须重新核对。原处理流水以系统记录为准。</p>
  </PrintDocument>}
  <p className="muted">当前页可单独打印。跨页打印会对全部筛选记录进行两轮读取与核对，最多 {MAX_ARCHIVE_PRINT_ROWS} 条；超过上限必须缩小筛选范围，绝不静默截断。结案后退回重办的工单会离开“已结案”视图，原处理流水继续保留。</p>
 </section>;
}
