import {useEffect,useRef,useState} from 'react';
import {dateToday} from '../lib/domain.mjs';
import {withReadDeadline} from '../lib/read-deadline.mjs';

type Summary={
 startOn:string;endOn:string;currentRosterCount:number;
 sessionCount:number;settledSessionCount:number;ongoingSessionCount:number;
 otherSessionCount:number;checkinCount:number;basis:string;limitation:string;
};
type Props={load:(startOn:string,endOn:string)=>Promise<Summary>};

/** A separate class-period ledger; it MUST NOT feed daily absence/discipline KPIs. */
export function SessionCheckinSummaryPanel({load}:Props){
 const [startOn,setStartOn]=useState(()=>dateToday().slice(0,7)+'-01');
 const [endOn,setEndOn]=useState(()=>dateToday());
 const [summary,setSummary]=useState<Summary|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [revision,setRevision]=useState(0);
 const sequence=useRef(0);
 useEffect(()=>{
  const current=++sequence.current;
  setSummary(null);setError('');setBusy(true);
  withReadDeadline(()=>load(startOn,endOn)).then(result=>{
   if(current===sequence.current)setSummary(result);
  }).catch(()=>{
   if(current===sequence.current)setError('课时签到查询未能完整核验；不展示零条或沿用上次的统计结果，请核对账号权限、网络及日期范围。');
  }).finally(()=>{if(current===sequence.current)setBusy(false)});
  return ()=>{sequence.current++};
 },[load,startOn,endOn,revision]);
 return <section className="panel v7-session-checkin-summary" aria-label="课时签到台账（独立只读）">
  <div className="panel-head">
   <div><h2>课时签到台账</h2><p className="muted">独立统计旧版课时签到记录，不合并到日考勤或违纪处分。</p></div>
   <span className="badge pending">只读 · 独立口径</span>
  </div>
  <div className="fields v7-session-checkin-filters">
   <label>起始日期<input type="date" aria-label="课时签到起始日期" value={startOn} max={endOn} onChange={e=>setStartOn(e.target.value)}/></label>
   <label>结束日期<input type="date" aria-label="课时签到结束日期" value={endOn} min={startOn} onChange={e=>setEndOn(e.target.value)}/></label>
   <button className="button secondary" type="button" disabled={busy} onClick={()=>setRevision(v=>v+1)}>重新核对课时</button>
  </div>
  {busy&&<p role="status" className="muted">正在核对课次及已登记签到数量…</p>}
  {error&&<p className="notice error" role="alert">{error}</p>}
  {!busy&&summary&&<div className="report-metrics v7-session-checkin-metrics">
   <div className="report-metric"><span>本期课次</span><strong>{summary.sessionCount}</strong><small>班级已创建的课时记录</small></div>
   <div className="report-metric"><span>已结算课次</span><strong>{summary.settledSessionCount}</strong><small>另有进行中 {summary.ongoingSessionCount} 节{summary.otherSessionCount?', 其他状态 '+summary.otherSessionCount+' 节':''}</small></div>
   <div className="report-metric"><span>当前在读学生签到条数</span><strong>{summary.checkinCount}</strong><small>在读 {summary.currentRosterCount} 人 · 不是旷课节数</small></div>
  </div>}
  <p className="muted">来源：class_sessions + session_attendance。仅统计当前在读学生；已归档学生的历史不包含在内。课次处于“进行中”时签到可能尚未结算。<strong>不能根据签到条数推算旷课、迟到或处分。</strong> 日考勤由另一业务表独立管理。</p>
 </section>;
}
