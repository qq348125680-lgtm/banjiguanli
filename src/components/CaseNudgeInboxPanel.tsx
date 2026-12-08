import {useEffect,useRef,useState} from 'react';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import {schoolToday} from '../lib/case-deadline-model.mjs';
import {filterNudgePreview,nudgeAgeDays} from '../lib/nudge-inbox-model.mjs';

type Pending={id:string;caseId:string;targetUserId:string;note:string;createdAt:string};
type Result={count:number;items:Pending[];owned:boolean};
type Props={load:()=>Promise<Result>;onOpen:(caseId:string)=>void};
export function CaseNudgeInboxPanel({load,onOpen}:Props){
 const [data,setData]=useState<Result|null>(null),[busy,setBusy]=useState(true);
 const [error,setError]=useState(''),[revision,setRevision]=useState(0);
 const [query,setQuery]=useState(''),[ageFilter,setAgeFilter]=useState<'all'|'aging'|'recent'>('all');
 const request=useRef(0);
 useEffect(()=>{
  const seq=++request.current;setBusy(true);setData(null);setError('');
  withReadDeadline(load).then(result=>{if(seq===request.current)setData(result)})
   .catch(()=>{if(seq===request.current)setError('催办状态读取失败，不能把未确认记录算作0条。')})
   .finally(()=>{if(seq===request.current)setBusy(false)});
  return ()=>{request.current++};
 },[load,revision]);
 return <section className="panel case-nudge-inbox" aria-label="工单催办待办">
  <div className="panel-head"><div><h2>工单催办</h2><p>班主任发送站内催办，负责人提交反馈后自动解除待回应状态</p></div>
   <button type="button" className="record-refresh" disabled={busy} onClick={()=>setRevision(v=>v+1)}>刷新催办</button></div>
  {busy&&<p className="muted" role="status">正在读取尚未回复的催办记录…</p>}
  {error&&<p className="notice error" role="alert">{error}</p>}
  {data&&<>
   <div className="case-nudge-count"><strong>{data.count}</strong><span>{data.owned?'条已催办、待干部反馈':'条分配给我、尚待反馈'}的工单</span></div>
   <div className="record-toolbar">
    <label>筛选当前已加载催办 <input aria-label="搜索催办内容" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索催办说明"/></label>
    <label>发出时长 <select aria-label="催办时长筛选" value={ageFilter} onChange={e=>setAgeFilter(e.target.value as 'all'|'aging'|'recent')}>
     <option value="all">全部</option><option value="aging">已等待至少3天</option><option value="recent">发出不足3天</option>
    </select></label>
   </div>
   <div className="case-nudge-list">{filterNudgePreview(data.items,{query,age:ageFilter,today:schoolToday()}).map(item=><button type="button" className="task-inbox-link" key={item.id} onClick={()=>onOpen(item.caseId)}>
    <div><strong>{item.note}</strong><small>催办日期 {item.createdAt?.slice(0,10)} · {nudgeAgeDays(item.createdAt,schoolToday())===null?'发送时间待核对':`已等待 ${nudgeAgeDays(item.createdAt,schoolToday())} 天`} · 待处理反馈</small></div>
    <span>{data.owned?'查看跟进':'立即反馈'} ›</span></button>)}</div>
   {data.count===0&&<p className="muted">当前没有需要回应的催办任务。</p>}
   {data.count>0&&filterNudgePreview(data.items,{query,age:ageFilter,today:schoolToday()}).length===0&&<p className="muted">当前已加载记录中没有符合筛选条件的催办；不能据此判断全部工单中没有。</p>}
   {data.count>data.items.length&&<p className="muted">仅加载最新的 {data.items.length} 条；搜索和时长筛选只作用于这些记录，其余请在事件工单中查看处理流水。</p>}
   <p className="muted">此提醒仅在工作台内展示，非短信、微信消息或已读回执；已反馈或转派的催办会自动从当前列表移除，历史仍保留。</p>
  </>}
 </section>;
}
