import {useEffect,useMemo,useRef,useState} from 'react';
import type {StudentItem,DossierPage} from '../lib/bridge';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {schoolToday} from '../lib/case-deadline-model.mjs';
import {GROWTH_CATEGORIES,GROWTH_CASE_STATUSES} from '../lib/student-growth-report.mjs';
import {collectBulkGrowth,MAX_BULK_GROWTH} from '../lib/bulk-growth-report.mjs';
import {activatePrintArea} from '../lib/print-scope.mjs';
import {PrintDocument} from './PrintDocument';

type Category='考勤'|'请假'|'违纪'|'积分'|'值日'|'家校沟通';
type Summary={counts:Record<string,number>;total:number};
type Snapshot={studentId:string;name:string;studentNo:string;counts:Record<string,number>;recordTotal:number;cases:Record<string,number>;caseTotal:number};
type Props={students:StudentItem[];className:string;readPage:(studentId:string,section:Category,page:number,pageSize:number)=>Promise<DossierPage>;readSummary:(studentId:string)=>Promise<Summary>};
export function BulkGrowthReportPanel({students,className,readPage,readSummary}:Props){
 const [selected,setSelected]=useState<string[]>([]);
 const [result,setResult]=useState<Snapshot[]|null>(null),[generatedOn,setGeneratedOn]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const sequence=useRef(0);
 const ids=useMemo(()=>new Set(students.map(s=>s.id)),[students]);
 useEffect(()=>{sequence.current++;setSelected([]);setResult(null);setGeneratedOn('');setBusy(false);setError('')},[students,readPage,readSummary]);
 const change=(id:string,checked:boolean)=>{
  setResult(null);setGeneratedOn('');setError('');
  setSelected(prev=>checked?[...prev,id].slice(0,MAX_BULK_GROWTH):prev.filter(x=>x!==id));
 };
 const generate=async()=>{
  if(busy||selected.length===0||selected.length>MAX_BULK_GROWTH)return;
  const token=++sequence.current;
  const choice=selected.map(id=>students.find(s=>s.id===id)).filter((s):s is StudentItem=>Boolean(s));
  if(choice.length!==selected.length||choice.some(s=>!ids.has(s.id))){setError('学生授权名单已变化，请重新选择');return;}
  setBusy(true);setError('');setResult(null);setGeneratedOn('');
  try{
   const data=await withReadDeadline(()=>collectBulkGrowth(choice,readPage,readSummary));
   if(token===sequence.current){setGeneratedOn(schoolToday());setResult(data)}
  }catch{
   if(token===sequence.current)setError('批量核对未完整完成：有学生档案、工单或权限读取失败。没有生成部分报告，请重新核对。');
  }finally{if(token===sequence.current)setBusy(false)}
 };
 return <section className="panel bulk-growth-panel" aria-label="批量学生成长报告">
  <div className="panel-head"><div><h2>批量学生成长报告</h2><p>班主任内部打印 · 每次最多 {MAX_BULK_GROWTH} 人 · 不新增导航</p></div>
   <span className="count">已选择 {selected.length} 人</span></div>
  <p className="muted">请手动选择需要生成报告的在读学生。逐人读取六类业务精确计数与工单状态，全部核对成功才允许批量打印；这是历史累计报告，不是本学期评价。</p>
  <div className="bulk-growth-roster">{students.map(student=><label key={student.id}>
   <input type="checkbox" checked={selected.includes(student.id)} disabled={busy||(!selected.includes(student.id)&&selected.length>=MAX_BULK_GROWTH)} onChange={e=>change(student.id,e.target.checked)}/>
   <span>{student.name} <small>{student.student_no}</small></span>
  </label>)}</div>
  <div className="student-growth-actions">
   <button type="button" className="button secondary" disabled={busy||selected.length===0} onClick={()=>{setSelected([]);setResult(null);setGeneratedOn('');setError('')}}>清空选择</button>
   <button type="button" className="button" disabled={busy||selected.length===0} onClick={()=>void generate()}>{busy?'正在核对全部学生…':'核对并生成 '+selected.length+' 份报告'}</button>
   {result&&<button type="button" className="button" onClick={()=>activatePrintArea('print-bulk-growth')}>打印全部 {result.length} 份 A4</button>}
  </div>
  {error&&<p className="notice error" role="alert">{error}</p>}
  {result&&<p className="notice success" role="status">已逐人核对 {result.length} 份报告，生成日期 {generatedOn}。打印前如业务记录有变动，请重新生成。</p>}
  {result&&<PrintDocument id="print-bulk-growth">
   {result.map(person=><article className="bulk-growth-sheet" key={person.studentId}>
    <h1>{className} · 学生个人成长报告</h1>
    <p>学生：{person.name}　学号：{person.studentNo||'未提供'}　生成：{generatedOn}</p>
    <h2>六类历史业务记录（精确计数）</h2>
    <table><thead><tr><th>类别</th><th>数量</th></tr></thead><tbody>
     {GROWTH_CATEGORIES.map(kind=><tr key={kind}><td>{kind}</td><td>{person.counts[kind]}</td></tr>)}
    </tbody></table>
    <p>六类记录合计：{person.recordTotal} 条。不同类别不代表独立事件。</p>
    <h2>跟进工单状态</h2>
    <table><thead><tr><th>状态</th><th>件数</th></tr></thead><tbody>
     {GROWTH_CASE_STATUSES.map(kind=><tr key={kind}><td>{kind}</td><td>{person.cases[kind]}</td></tr>)}
    </tbody></table>
    <p>工单合计：{person.caseTotal} 件；不能与上面的业务记录相加作为独立事件。</p>
    <p>统计范围：该生全部已授权历史记录（非本学期限定）。数据来源：六类业务记录与事件工单状态的服务端精确计数。记录不构成成绩、品行或成长水平评价。</p>
    <p>仅供班主任校内工作使用。打印后如原始记录变更，请重新核对。</p>
   </article>)}
  </PrintDocument>}
 </section>;
}
