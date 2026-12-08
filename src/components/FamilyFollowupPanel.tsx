import {useEffect,useMemo,useRef,useState} from 'react';
import {withReadDeadline} from '../lib/read-deadline.mjs';
import type {StudentItem} from '../lib/bridge';

type Item={id:string;studentId:string;title:string;status:string;dueOn:string|null};
type Group={id:string;title:string;count:number;items:Item[]};
type Data={today:string;groups:Group[];total:number};
type Props={load:()=>Promise<Data>;roster:StudentItem[];onOpen:(id:string)=>void};
export function FamilyFollowupPanel({load,roster,onOpen}:Props){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(true),
 [error,setError]=useState(''),[revision,setRevision]=useState(0);
 const request=useRef(0);
 const names=useMemo(()=>new Map(roster.map(x=>[x.id,x.name])),[roster]);
 useEffect(()=>{
  const token=++request.current;setData(null);setError('');setBusy(true);
  withReadDeadline(load).then(result=>{if(request.current===token)setData(result)})
   .catch(()=>{if(request.current===token)setError('家校回访数据读取失败，不能将未确认任务视为零。')})
   .finally(()=>{if(request.current===token)setBusy(false)});
  return ()=>{request.current++};
 },[load,revision]);
 return <section className="panel family-followup-panel" aria-label="家校沟通回访安排">
  <div className="panel-head"><div><h2>家校沟通回访</h2><p>利用现有事件工单提醒复访 · 不重复登记家校沟通</p></div><button type="button" className="record-refresh" disabled={busy} onClick={()=>setRevision(v=>v+1)}>刷新回访</button></div>
  {busy&&<p role="status" className="muted">正在从原工单读取回访安排…</p>}
  {error&&<p role="alert" className="notice error">{error}</p>}
  {data&&<>
   <p className="muted">学校日期 {data.today} · 此处只统计未结案的家校沟通工单；今天到期的回访也列入未来七天提醒。</p>
   <div className="family-followup-grid">{data.groups.map(group=><div className={'family-followup-group '+(group.id==='late'?'family-followup-late':'')} key={group.id}>
    <div className="family-followup-head"><strong>{group.title}</strong><b>{group.count}</b></div>
    {group.items.map(row=><button type="button" className="task-inbox-link" key={row.id} onClick={()=>onOpen(row.id)}>
     <div><strong>{row.title}</strong><small>{names.get(row.studentId)??'历史学生'} · {row.status} · {row.dueOn?'回访日期 '+row.dueOn:'待安排日期'}</small></div><span>打开工单 ›</span></button>)}
    {group.count===0&&<p className="muted">当前没有此类回访任务。</p>}
    {group.count>group.items.length&&<p className="muted">仅显示其中 {group.items.length} 条，请在工单列表查看其余任务。</p>}
   </div>)}</div>
   <p className="muted">未设置日期的工单单独提醒；要更改回访日期，请打开原工单修改截止日期并说明原因。此处没有联系家长、自动发消息或已读回执功能。</p>
  </>}
 </section>;
}
