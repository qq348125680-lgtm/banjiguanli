import {useEffect,useMemo,useRef,useState} from 'react';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {activatePrintArea} from '../lib/print-scope.mjs';
import {PrintDocument} from './PrintDocument';
import {CASE_KINDS} from '../lib/event-case-api.mjs';
import {WEEKLY_ACTIONS} from '../lib/class-weekly-case-report.mjs';
import {schoolMonth,monthDates,shiftMonth,verifyMonthlyRows,buildMonthlyReportText} from '../lib/class-monthly-case-report.mjs';

type Stats=ReturnType<typeof verifyMonthlyRows>;
type Props={load:(start:string)=>Promise<{metric:string;item:string;amount:number|string}[]>;className:string};
export function MonthlyCaseReportPanel({load,className}:Props){
 const [month,setMonth]=useState(()=>schoolMonth()),[data,setData]=useState<Stats|null>(null),
 [busy,setBusy]=useState(true),[error,setError]=useState(''),[copyStatus,setCopyStatus]=useState(''),
 [revision,setRevision]=useState(0);
 const seq=useRef(0);
 const period=useMemo(()=>monthDates(month),[month]);
 useEffect(()=>{
  const token=++seq.current;setData(null);setError('');setBusy(true);setCopyStatus('');
  withReadDeadline(()=>load(period.start)).then(rows=>{
   const result=verifyMonthlyRows(rows);
   if(seq.current===token)setData(result);
  }).catch(()=>{if(seq.current===token)setError('本月统计没有完整读取，暂不生成月报，避免将失败误报为0。')})
   .finally(()=>{if(seq.current===token)setBusy(false)});
  return ()=>{seq.current++};
 },[load,period.start,revision]);
 const report=useMemo(()=>data?buildMonthlyReportText(className,month,data):'',[className,data,month]);
 const copy=async()=>{
  if(!data)return;
  try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');
   await navigator.clipboard.writeText(report);
   setCopyStatus('已复制班主任月报正文，可粘贴到 Word 编辑。');
  }catch{setCopyStatus('浏览器不支持自动复制，请选择下方文字手动复制。')}
 };
 const download=()=>{
  if(!data)return;
  const url=URL.createObjectURL(new Blob(['\uFEFF'+report],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='班级事件月报_'+month+'.txt';a.click();
  URL.revokeObjectURL(url);
 };
 return <section className="panel monthly-case-report" aria-label="班主任事件跟进月报">
  <div className="panel-head"><div><h2>班主任事件跟进月报</h2><p>按自然月读取实际工单及处理流水，不重复录入</p></div><button className="record-refresh" type="button" disabled={busy} onClick={()=>setRevision(v=>v+1)}>刷新月报</button></div>
  <div className="monthly-date-toolbar">
   <button type="button" className="record-refresh" onClick={()=>setMonth(m=>shiftMonth(m,-1))}>上个月</button>
   <label>统计月份 <input type="month" max={schoolMonth()} value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></label>
   <button type="button" className="record-refresh" disabled={month>=schoolMonth()} onClick={()=>setMonth(m=>shiftMonth(m,1))}>下个月</button>
   <span>{period.start} — {period.end}</span>
  </div>
  {busy&&<p role="status" className="muted">正在核对本月真实操作数据…</p>}
  {error&&<p role="alert" className="notice error">{error}</p>}
  {data&&<>
   <div className="weekly-metrics">
    <div className="weekly-metric"><strong>{data.createdTotal}</strong><span>月新增工单</span><small>件</small></div>
    <div className="weekly-metric"><strong>{data.closedTotal}</strong><span>月结案操作</span><small>次</small></div>
    <div className="weekly-metric"><strong>{data.reviewCount}</strong><span>处理反馈</span><small>次</small></div>
    <div className="weekly-metric"><strong>{data.nudgeCount}</strong><span>月内催办</span><small>次</small></div>
    <div className="weekly-metric"><strong>{data.familyCreated}</strong><span>家校跟进新建</span><small>件</small></div>
   </div>
   <div className="weekly-summary-grid">
    <div><h3>新增事件类别分布</h3><div className="weekly-report-list">{CASE_KINDS.map(kind=><div key={kind}><span>{kind}</span><strong>{data.created[kind]}</strong></div>)}</div></div>
    <div><h3>本月工作流操作</h3><div className="weekly-report-list">{WEEKLY_ACTIONS.filter(k=>!['创建','结案'].includes(k)).map(k=><div key={k}><span>{k}</span><strong>{data.actions[k]}</strong></div>)}</div></div>
   </div>
   <div className="monthly-report-actions">
    <button type="button" className="button secondary" onClick={()=>void copy()}>复制月报</button>
    <button type="button" className="button secondary" onClick={download}>下载 TXT</button>
    <button type="button" className="button secondary" onClick={()=>activatePrintArea("print-monthly-case")}>打印月报</button>
   </div>
   {copyStatus&&<p role="status" className="muted">{copyStatus}</p>}
   <label className="weekly-report-text-label">月报正文（仅工单汇总）
    <textarea className="weekly-report-text" rows={14} readOnly value={report} onFocus={e=>e.currentTarget.select()}/>
   </label>
   <PrintDocument id="print-monthly-case"><h1>{className} · 班主任月报</h1><pre>{report}</pre><p>工单与处理操作汇总，打印前请班主任核对相关业务台账。</p></PrintDocument>
   <p className="muted">本月结案统计为流水操作次数，不是独立学生的结案人数；不含家长电话及谈话正文，也不代表原有六类业务台账的全部数量。</p>
  </>}
 </section>;
}
