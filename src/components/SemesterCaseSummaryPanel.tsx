import {useEffect,useMemo,useRef,useState} from 'react';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {schoolToday} from '../lib/case-deadline-model.mjs';
import {schoolMonth} from '../lib/class-monthly-case-report.mjs';
import {defaultSemesterStart,semesterPeriod,summarizeSemester,semesterReportText} from '../lib/class-semester-case-summary.mjs';
import {activatePrintArea} from '../lib/print-scope.mjs';
import {PrintDocument} from './PrintDocument';
import {reportProvenance,provenanceText} from '../lib/report-provenance.mjs';

type Stats=ReturnType<typeof summarizeSemester>;
type Props={load:(monthStart:string)=>Promise<{metric:string;item:string;amount:number|string}[]>;className:string};
export function SemesterCaseSummaryPanel({load,className}:Props){
 const [startMonth,setStartMonth]=useState(()=>defaultSemesterStart());
 const [value,setValue]=useState<Stats|null>(null),[busy,setBusy]=useState(true),
 [error,setError]=useState(''),[note,setNote]=useState(''),[revision,setRevision]=useState(0);
 const [verifiedOn,setVerifiedOn]=useState('');
 const request=useRef(0);
 const period=useMemo(()=>semesterPeriod(startMonth),[startMonth]);
 useEffect(()=>{
  const current=++request.current;setBusy(true);setValue(null);setVerifiedOn('');setError('');setNote('');
  withReadDeadline(async()=>{
   const rows=await Promise.all(period.activeMonths.map(async month=>({
    month,rows:await load(month+'-01')
   })));
   return summarizeSemester(period,rows);
  }).then(v=>{if(current===request.current){setVerifiedOn(schoolToday());setValue(v)}})
   .catch(()=>{if(current===request.current)setError('学期内有月份的数据未完整读取，无法生成可靠总结。请刷新再试。')})
   .finally(()=>{if(current===request.current)setBusy(false)});
  return ()=>{request.current++};
 },[load,period.start,revision]);
 const provenance=value&&verifiedOn?reportProvenance({type:'semester-cases',generatedOn:verifiedOn,scope:period.start+' 至 '+period.through+'（设定结束 '+period.end+'）',sources:['已授权事件工单月度统计','对应处理流水的月度操作统计'],limitations:'仅覆盖事件工单，不包含原始班级考勤等全量业务；结案、退回和催办均按操作次数统计。'}):null;
 const text=value&&provenance?semesterReportText(className,period,value)+String.fromCharCode(10,10)+'六、数据来源与范围'+String.fromCharCode(10)+provenanceText(provenance):'';
 const copy=async()=>{
  if(!value)return;
  try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');
   await navigator.clipboard.writeText(text);
   setNote('总结正文已复制，可以粘贴到 Word。');
  }catch{setNote('复制不可用，请选择下方总结正文手动复制。')}
 };
 const download=()=>{
  if(!value)return;
  const href=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=href;a.download='班主任学期事件总结_'+startMonth+'.txt';a.click();
  URL.revokeObjectURL(href);
 };
 return <section className="panel semester-case-summary" aria-label="班主任学期工作总结">
  <div className="panel-head"><div><h2>班主任学期事件跟进总结</h2><p>连续六个自然月的真实工单数据 · 学期起始月可调整</p></div><button type="button" className="record-refresh" disabled={busy} onClick={()=>setRevision(v=>v+1)}>重新核对</button></div>
  <div className="semester-toolbar">
   <label>学期起始月份 <input type="month" value={startMonth} max={schoolMonth()} onChange={e=>{if(e.target.value&&e.target.value<=schoolMonth())setStartMonth(e.target.value)}}/></label>
   <span>设定区间 {period.start} 至 {period.end}</span>
  </div>
  <p className="muted">统计截至 {period.through}，已纳入 {period.monthsReported}/6 个月。{period.complete?'设定周期已结束。':'本学期尚未结束，当前数据属于阶段性总结。'} 学期起始月请按学院实际校历调整。</p>
  {busy&&<p className="muted" role="status">正在逐月核对事件工单与处理流水…</p>}
  {error&&<p role="alert" className="notice error">{error}</p>}
  {value&&<>
   <div className="weekly-metrics">
    <div className="weekly-metric"><strong>{value.totalNew}</strong><span>工单新建</span><small>件</small></div>
    <div className="weekly-metric"><strong>{value.totalClose}</strong><span>结案操作</span><small>次</small></div>
    <div className="weekly-metric"><strong>{value.totalReply}</strong><span>工作反馈</span><small>次</small></div>
    <div className="weekly-metric"><strong>{value.totalNudge}</strong><span>到期催办</span><small>次</small></div>
    <div className="weekly-metric"><strong>{value.familyNew}</strong><span>家校跟进新增</span><small>件</small></div>
   </div>
   <div className="semester-month-breakdown">
    <h3>分月工作记录</h3><div className="archive-print-table-scroll"><table>
     <thead><tr><th>月份</th><th>新建工单</th><th>结案操作</th><th>家校跟进新建</th></tr></thead>
     <tbody>{value.monthly.map(m=><tr key={m.month}><td>{m.month}</td><td>{m.newCases}</td><td>{m.closeActions}</td><td>{m.familyNew}</td></tr>)}</tbody>
    </table></div>
   </div>
   <div className="monthly-report-actions">
    <button type="button" className="button secondary" onClick={()=>void copy()}>复制学期总结</button>
    <button type="button" className="button secondary" onClick={download}>下载 TXT</button>
    <button type="button" className="button secondary" onClick={()=>activatePrintArea('print-semester-report')}>打印 A4 总结</button>
   </div>
   {note&&<p role="status" className="muted">{note}</p>}
   <textarea className="weekly-report-text" readOnly rows={12} value={text} aria-label="学期事件工作总结正文" onFocus={e=>e.currentTarget.select()}/>
   <PrintDocument id="print-semester-report">
    <h1>{className} · 学期事件跟进工作总结</h1>
    <pre>{text}</pre>
    <p>系统依据设定周期内已授权工单与处理流水生成，请核对实际校历及完整班务台账后归档。</p>
   </PrintDocument>
   <p className="muted">仅统计当前工单系统中的已登记事项，不把事件次数当成学生成绩或品行判断，也不包含全部原始考勤记录。</p>
  </>}
 </section>;
}
