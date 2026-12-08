import {useEffect,useMemo,useRef,useState} from 'react';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {schoolToday} from '../lib/case-deadline-model.mjs';
import {schoolMonth} from '../lib/class-monthly-case-report.mjs';
import {defaultSemesterStart,semesterPeriod,summarizeSemester,semesterReportText} from '../lib/class-semester-case-summary.mjs';
import {activatePrintArea} from '../lib/print-scope.mjs';
import {PrintDocument} from './PrintDocument';
import {reportProvenance,provenanceText} from '../lib/report-provenance.mjs';
import {verifySemesterBusinessCounts,semesterBusinessText,SEMESTER_BUSINESS_KINDS,semesterScopeKey} from '../lib/class-semester-business-summary.mjs';
import {composeSemesterReport,semesterTrend,SEMESTER_NOTE_FIELDS} from '../lib/semester-report-editor.mjs';
import {makeSemesterDraft,restoreSemesterDraft,MAX_SEMESTER_DRAFT_BYTES} from '../lib/semester-note-draft.mjs';
import {WorkspaceModuleBanner} from './WorkspaceModuleBanner';

type Stats=ReturnType<typeof summarizeSemester>;
type BusinessRaw={startOn:string;endOn:string;currentRosterCount:number;counts:Record<string,number>};
type BusinessSummary=ReturnType<typeof verifySemesterBusinessCounts>;
type Props={load:(monthStart:string)=>Promise<{metric:string;item:string;amount:number|string}[]>;loadBusiness:(startOn:string,endOn:string)=>Promise<BusinessRaw>;className:string;classId:string};
export function SemesterCaseSummaryPanel({load,loadBusiness,className,classId}:Props){
 const [startMonth,setStartMonth]=useState(()=>defaultSemesterStart());
 const [value,setValue]=useState<Stats|null>(null),[business,setBusiness]=useState<BusinessSummary|null>(null),[busy,setBusy]=useState(true),
 [error,setError]=useState(''),[note,setNote]=useState(''),[revision,setRevision]=useState(0);
 const [verifiedOn,setVerifiedOn]=useState('');
 const [verifiedPeriodKey,setVerifiedPeriodKey]=useState('');
 const [teacherNotes,setTeacherNotes]=useState<Record<string,string>>({});
 const request=useRef(0);
 const draftScope=useRef({classId,startMonth});
 draftScope.current={classId,startMonth};
 const period=useMemo(()=>semesterPeriod(startMonth),[startMonth]);
 useEffect(()=>{
  const current=++request.current;setBusy(true);setValue(null);setBusiness(null);setVerifiedOn('');setVerifiedPeriodKey('');setError('');setNote('');
  withReadDeadline(async()=>{
   const [rows,rawBusiness]=await Promise.all([
    Promise.all(period.activeMonths.map(async month=>({month,rows:await load(month+'-01')}))),
    loadBusiness(period.start,period.through)
   ]);
   return {cases:summarizeSemester(period,rows),business:verifySemesterBusinessCounts(rawBusiness,period)};
  }).then(result=>{if(current===request.current){
   setVerifiedOn(schoolToday());setVerifiedPeriodKey(semesterScopeKey(period));setBusiness(result.business);setValue(result.cases);
  }})
   .catch(()=>{if(current===request.current)setError('学期内有月份或班务分类数据未完整读取，无法生成可靠的综合总结。请刷新后重试。')})
   .finally(()=>{if(current===request.current)setBusy(false)});
  return ()=>{request.current++};
 },[load,loadBusiness,period.start,period.through,revision]);
 const ready=Boolean(value&&business&&verifiedOn&&verifiedPeriodKey===semesterScopeKey(period));
 const provenance=ready?reportProvenance({type:'semester-cases',generatedOn:verifiedOn,scope:period.start+' 至 '+period.through+'（设定结束 '+period.end+'）',sources:['六类班务业务表的服务端精确计数','已授权事件工单月度统计','工单处理流水操作统计'],limitations:'六类班务统计只覆盖当前在读学生；历史归档学生不纳入。工单和原记录分别计数，同一事项可能重复出现，不计算独立事件总数或完成率。'}):null;
 const verifiedText=ready&&value&&business&&provenance?semesterReportText(className,period,value)+String.fromCharCode(10,10)+'六、综合班务记录'+String.fromCharCode(10)+semesterBusinessText(business)+String.fromCharCode(10,10)+'七、数据来源与范围'+String.fromCharCode(10)+provenanceText(provenance):'';
 const text=verifiedText?composeSemesterReport(verifiedText,teacherNotes):'';
 const trend=useMemo(()=>value?semesterTrend(value.monthly):[],[value]);
 const saveDraft=()=>{
  try{
   const raw=makeSemesterDraft(teacherNotes,{classId,startMonth},schoolToday());
   const url=URL.createObjectURL(new Blob([raw],{type:'application/json;charset=utf-8'}));
   const anchor=document.createElement('a');anchor.href=url;anchor.download='班主任手工总结草稿_'+startMonth+'.json';
   document.body.appendChild(anchor);anchor.click();anchor.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),1500);
   setNote('手工草稿已触发本地下载；文件只保存人工填写内容，不包含数据库记录。请妥善保管。');
  }catch(e){setNote(e instanceof Error?e.message:'草稿导出失败')}
 };
 const importDraft=async(file:File)=>{
  const scope={classId,startMonth};
  if(file.size>MAX_SEMESTER_DRAFT_BYTES){setNote('草稿文件超过大小限制，未导入。');return}
  try{
   const raw=await file.text();
   const recovered=restoreSemesterDraft(raw,scope);
   if(draftScope.current.classId!==scope.classId||draftScope.current.startMonth!==scope.startMonth){
    setNote('班级或学期已切换，取消旧草稿恢复。');return;
   }
   setTeacherNotes(recovered);
   setNote('已从本地文件恢复本班本学期的手工总结；系统统计数字没有被修改。');
  }catch(e){setNote('恢复失败：'+(e instanceof Error?e.message:'文件无法读取')+'。原草稿未被替换。')}
 };
 const copy=async()=>{
  if(!ready||!text)return;
  try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');
   await navigator.clipboard.writeText(text);
   setNote('总结正文已复制，可以粘贴到 Word。');
  }catch{setNote('复制不可用，请选择下方总结正文手动复制。')}
 };
 const download=()=>{
  if(!ready||!text)return;
  const href=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=href;a.download='班级学期综合工作总结_'+startMonth+'.txt';
  document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(href),1500);
 };
 return <section className="panel semester-case-summary v7-module-panel" aria-label="班级学期综合工作总结">
  <WorkspaceModuleBanner module="semester" title="班级学期综合工作总结" description="六类班务精确计数与事件工单分月统计，人工总结与自动数据分开保存。" meta={busy?'正在核对真实记录':error?'统计尚未完成':ready?'数据已核验':'等待核对'}/>
  <div className="v7-module-toolbar"><span>学期区间与报告操作</span><button type="button" className="record-refresh" disabled={busy} onClick={()=>setRevision(v=>v+1)}>重新核对</button></div>
  <div className="semester-toolbar">
   <label>学期起始月份 <input type="month" value={startMonth} max={schoolMonth()} onChange={e=>{if(e.target.value&&e.target.value<=schoolMonth()){setTeacherNotes({});setStartMonth(e.target.value)}}}/></label>
   <span>设定区间 {period.start} 至 {period.end}</span>
  </div>
  <p className="muted">统计截至 {period.through}，已纳入 {period.monthsReported}/6 个月。{period.complete?'设定周期已结束。':'本学期尚未结束，当前数据属于阶段性总结。'} 学期起始月请按学院实际校历调整。</p>
  {busy&&<p className="muted" role="status">正在核对六类班务总数、月度工单与处理流水…</p>}
  {error&&<p role="alert" className="notice error">{error}</p>}
  {ready&&value&&business&&<>
   <div className="semester-month-breakdown">
    <h3>六类班务记录 · 精确数量</h3>
    <p className="muted">统计 {business.startOn} 至 {business.endOn} · 当前在读 {business.currentRosterCount} 人；已归档学生历史不包含在内。</p>
    <div className="archive-print-table-scroll"><table>
     <thead><tr><th>业务类别</th><th>记录数量</th></tr></thead>
     <tbody>{SEMESTER_BUSINESS_KINDS.map(kind=><tr key={kind}><td>{kind}</td><td>{business.counts[kind]}</td></tr>)}</tbody>
     <tfoot><tr><th>六类数量之和</th><th>{business.recordTotal}</th></tr></tfoot>
    </table></div>
    <p className="muted">各类别数量之和不等于独立事件数；家校沟通只汇总数量，不导出谈话内容。</p>
   </div>
   <div className="weekly-metrics">
    <div className="weekly-metric"><strong>{value.totalNew}</strong><span>工单新建</span><small>件</small></div>
    <div className="weekly-metric"><strong>{value.totalClose}</strong><span>结案操作</span><small>次</small></div>
    <div className="weekly-metric"><strong>{value.totalReply}</strong><span>工作反馈</span><small>次</small></div>
    <div className="weekly-metric"><strong>{value.totalNudge}</strong><span>到期催办</span><small>次</small></div>
    <div className="weekly-metric"><strong>{value.familyNew}</strong><span>家校跟进新增</span><small>件</small></div>
   </div>
   <div className="semester-month-breakdown">
    <h3>学期分月趋势</h3>
    <p className="muted">各月新建工单（蓝）和结案操作（灰）的数量比较。柱长仅相对于这几个已核对月份的最大值；结案是操作次数，不能据此计算结案率。</p>
    <div className="semester-trend" role="img" aria-label="事件工单分月数量趋势">
     {trend.map(month=><div className="semester-trend-row" key={month.month}>
      <strong>{month.month}</strong>
      <div className="semester-trend-bars">
       <div><span className="semester-trend-bar is-created" style={{width:month.newPct+'%'}}/><small>新建 {month.newCases} 件</small></div>
       <div><span className="semester-trend-bar is-closed" style={{width:month.closePct+'%'}}/><small>结案操作 {month.closeActions} 次</small></div>
      </div>
     </div>)}
    </div>
   </div>
   <div className="semester-month-breakdown">
    <h3>分月工作记录</h3><div className="archive-print-table-scroll"><table>
     <thead><tr><th>月份</th><th>新建工单</th><th>结案操作</th><th>家校跟进新建</th></tr></thead>
     <tbody>{value.monthly.map(m=><tr key={m.month}><td>{m.month}</td><td>{m.newCases}</td><td>{m.closeActions}</td><td>{m.familyNew}</td></tr>)}</tbody>
    </table></div>
   </div>
   <div className="semester-notes-editor" aria-label="班主任手工补充内容">
    <div className="semester-notes-heading">
     <div><h3>班主任工作总结 · 手工补充</h3><p className="muted">以下内容由班主任亲自填写，与自动统计明确区分。不会保存在数据库；可主动下载 JSON 草稿，下次在同一班级、同一起始月份恢复。</p></div>
     <div className="semester-draft-controls">
      <button type="button" className="record-refresh" onClick={saveDraft}>下载手工草稿</button>
      <label className="semester-draft-import">恢复草稿 JSON
       <input type="file" accept=".json,application/json" aria-label="选择本班本学期的手工总结草稿" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importDraft(file)}}/>
      </label>
      <button type="button" className="record-refresh" onClick={()=>{setTeacherNotes({});setNote('手工补充已清空；如需恢复，请重新导入下载过的草稿。')}}>清空手工补充</button>
     </div>
    </div>
    <div className="semester-notes-grid">
     {SEMESTER_NOTE_FIELDS.map(field=><label key={field.key}>
      <strong>{field.label}</strong>
      <textarea value={teacherNotes[field.key]??''} rows={field.key==='calendar'?2:3} maxLength={field.max}
       placeholder={field.key==='calendar'?'例如：学院校历实际起止时间；整月统计与校历不完全一致时请注明':'请根据本班真实工作情况填写，不会由系统自动推断。'}
       onChange={e=>setTeacherNotes(prev=>({...prev,[field.key]:e.target.value}))}/>
      <small>{(teacherNotes[field.key]??'').length}/{field.max} 字</small>
     </label>)}
    </div>
   </div>
   <div className="monthly-report-actions">
    <button type="button" className="button secondary" onClick={()=>void copy()}>复制综合总结</button>
    <button type="button" className="button secondary" onClick={download}>下载综合报告 TXT</button>
    <button type="button" className="button secondary" onClick={()=>activatePrintArea('print-semester-report')}>打印 A4 综合总结</button>
   </div>
   {note&&<p role="status" className="muted">{note}</p>}
   <textarea className="weekly-report-text" readOnly rows={12} value={text} aria-label="学期综合工作总结正文" onFocus={e=>e.currentTarget.select()}/>
   <PrintDocument id="print-semester-report">
    <h1>{className} · 学期综合工作总结</h1>
    <div className="semester-print-body">
     {text.split(String.fromCharCode(10)).map((line,i)=>{
      if(!line.trim())return <div className="semester-print-gap" key={i} aria-hidden="true"/>;
      if(/^[一二三四五六七八九十]+、/.test(line))return <h2 key={i}>{line}</h2>;
      return <p key={i}>{line}</p>;
     })}
    </div>
    <p>系统依据六类班务精确计数、工单及处理流水生成。请核对学校实际校历和已归档学生台账后归档。</p>
   </PrintDocument>
   <p className="muted">六类业务只统计当前在读学生的记录数量，不含已归档学生；工单操作次数不能当作学生成绩或品行判断，也不代表完整的毕业学期历史台账。</p>
  </>}
 </section>;
}
