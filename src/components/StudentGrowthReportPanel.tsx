import {useEffect,useState} from 'react';
import type {StudentItem,DossierPage} from '../lib/bridge';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {schoolToday} from '../lib/case-deadline-model.mjs';
import {reportProvenance,provenanceText} from '../lib/report-provenance.mjs';
import {verifyGrowthSnapshot,growthReportText,GROWTH_CATEGORIES,GROWTH_CASE_STATUSES} from '../lib/student-growth-report.mjs';
import {activatePrintArea} from '../lib/print-scope.mjs';
import {PrintDocument} from './PrintDocument';

const SECTIONS=['考勤','请假','违纪','积分','值日','家校沟通'] as const;
type Category=typeof SECTIONS[number];
type CaseSummary={counts:Record<string,number>;total:number};
type Props={
 student:StudentItem;className:string;
 fetchPage:(section:Category,page:number,pageSize:number)=>Promise<DossierPage>;
 fetchCaseSummary:(studentId:string)=>Promise<CaseSummary>;
};
type Snapshot=ReturnType<typeof verifyGrowthSnapshot>;
export function StudentGrowthReportPanel({student,className,fetchPage,fetchCaseSummary}:Props){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [onDate,setOnDate]=useState(''),[busy,setBusy]=useState(false),
 [error,setError]=useState(''),[copyNotice,setCopyNotice]=useState('');
 useEffect(()=>{setSnapshot(null);setOnDate('');setError('');setCopyNotice('')},[student.id]);
 const generate=async()=>{
  if(busy)return;
  setBusy(true);setSnapshot(null);setError('');setCopyNotice('');
  try{
   const [sections,summary]=await withReadDeadline(async()=>Promise.all([
    Promise.all(SECTIONS.map(async section=>{
     const result=await fetchPage(section,1,5);
     return {section,count:result.count};
    })),
    fetchCaseSummary(student.id)
   ]));
   const verified=verifyGrowthSnapshot(student,sections,summary);
   setOnDate(schoolToday());setSnapshot(verified);
  }catch{
   setError('六类记录或工单统计中有尚未完成的查询，已停止生成，请重新尝试。');
  }finally{setBusy(false)}
 };
 const provenance=snapshot?reportProvenance({type:'student-growth',scope:`${className} · ${snapshot.name} · 六类业务历史记录及全部工单状态（截至生成时）`,generatedOn:onDate,sources:['授权学生业务记录精确计数','事件工单状态精确计数'],limitations:'历史累计数量，不限于本学期；非独立事件数、成绩或品行评价。'}):null;
 const report=snapshot&&provenance?growthReportText(className,snapshot,onDate)+'\n\n四、数据来源与范围\n'+provenanceText(provenance):'';
 const copy=async()=>{
  if(!snapshot)return;
  try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');
   await navigator.clipboard.writeText(report);
   setCopyNotice('报告文字已复制，请妥善保护学生个人信息。');
  }catch{setCopyNotice('自动复制不可用，请选择下方报告文字手动复制。')}
 };
 return <section className="student-growth-report" aria-label="学生个人成长档案打印">
  <div className="student-growth-report-head">
   <div><strong>学生个人成长报告</strong><p className="muted">从六类原始记录和四种工单状态实时核对，不生成主观品行评分。</p></div>
   <button type="button" className="button secondary" disabled={busy} onClick={()=>void generate()}>{busy?'正在核对六类数据…':snapshot?'重新生成报告':'生成学生报告'}</button>
  </div>
  {error&&<p className="notice error" role="alert">{error}</p>}
  {snapshot&&<>
   <div className="student-growth-summary">
    <div><b>{snapshot.recordTotal}</b><span>六类业务记录</span></div>
    <div><b>{snapshot.caseTotal}</b><span>跟进工单</span></div>
    <div><b>{snapshot.cases['已结案']}</b><span>已结案工单</span></div>
   </div>
   <div className="student-growth-counts">
    {GROWTH_CATEGORIES.map(kind=><div key={kind}><span>{kind}</span><strong>{snapshot.counts[kind]}</strong></div>)}
   </div>
   <div className="student-growth-actions">
    <button type="button" className="button secondary" onClick={()=>void copy()}>复制报告</button>
    <button type="button" className="button secondary" onClick={()=>activatePrintArea('print-student-growth')}>打印学生报告</button>
   </div>
   {copyNotice&&<p className="muted" role="status">{copyNotice}</p>}
   <textarea className="weekly-report-text" rows={12} readOnly value={report} aria-label="学生成长报告正文" onFocus={e=>e.currentTarget.select()}/>
   <p className="muted">统计只代表记录数量，不等于学生品行评价；打印件请由班主任保管，不向班干部展示他人学生报告。</p>
   <PrintDocument id="print-student-growth">
    <h1>{className} · {student.name} 个人成长档案</h1>
    <p>学生学号：{snapshot.studentNo||'未提供'}　生成日期：{onDate}</p>
    <h2>六类业务记录汇总</h2>
    <table><thead><tr><th>业务类别</th><th>条数</th></tr></thead>
     <tbody>{GROWTH_CATEGORIES.map(kind=><tr key={kind}><td>{kind}</td><td>{snapshot.counts[kind]}</td></tr>)}</tbody></table>
    <p>六类记录合计：{snapshot.recordTotal} 条。不同类别不可直接解释为独立违纪或问题次数。</p>
    <h2>跟进工单办理情况</h2>
    <table><thead><tr><th>工单状态</th><th>件数</th></tr></thead>
     <tbody>{GROWTH_CASE_STATUSES.map(st=><tr key={st}><td>{st}</td><td>{snapshot.cases[st]}</td></tr>)}</tbody></table>
    <p>工单合计：{snapshot.caseTotal} 件。工单可能跟进上面已有记录，不能简单相加。</p>
    <h2>数据来源与统计范围</h2><pre>{provenance?provenanceText(provenance):''}</pre>
    <p>本报告由系统已授权业务记录自动生成，不涉及成绩或品行评分。建议结合原始材料核查，纸质件仅用于校内授权工作。</p>
   </PrintDocument>
  </>}
 </section>;
}
