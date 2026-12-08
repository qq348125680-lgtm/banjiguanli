import {useState} from 'react';
import {ChevronDown,ChevronsRight,Search,Users} from 'lucide-react';
import type {StudentItem} from '../lib/bridge';
import {nextOutstanding} from '../lib/entry-progress.mjs';
import {progressStudents} from '../lib/list-view.mjs';

export function EntryProgress({roster,completed,selected,onSelect,loading,preview=false}:{roster:StudentItem[];completed:string[];selected:string;onSelect:(id:string)=>void;loading:boolean;preview?:boolean}){
 const [onlyOutstanding,setOnlyOutstanding]=useState(true);
 const [search,setSearch]=useState('');
 const [showRoster,setShowRoster]=useState(false);
 const {remaining,visible,done,total}=progressStudents(roster,completed,search,onlyOutstanding);
 const doneIds=new Set(completed);
 const next=nextOutstanding(roster,completed,selected);
 const active=roster.find(student=>student.id===selected);
 const choose=(id:string)=>{onSelect(id);setShowRoster(false)};
 return <div className="entry-progress v7-entry-compact">
  <div className="entry-progress-head"><strong>连续登记助手</strong><span aria-live="polite">{preview?'— / — · 未连接学生名单':`${done} / ${total} 本次已提交 · ${remaining.length} 尚未提交`}</span></div>
  {!preview&&<div className="v7-entry-meter" role="progressbar" aria-label="本次页面提交进度" aria-valuemin={0} aria-valuemax={total||1} aria-valuenow={done}><span style={{width:`${total?done/total*100:0}%`}}/></div>}
  <p>{preview?'这里不连接学生数据，仅用于查看新版选人和快捷登记布局。':<>这里仅统计<strong>本次页面成功提交</strong>的申请，不是实际出勤统计，也不是正式考勤；刷新、切换日期后会重置。</>}</p>
  <div className="v7-entry-active" role="status">
   <span className="v7-entry-active-icon"><Users size={18}/></span>
   <div><small>当前登记学生</small><strong>{active?active.name:'尚未选择学生'}</strong></div>
   {active&&doneIds.has(active.id)&&<span className="v7-entry-active-done">本次已提交</span>}
  </div>
  <div className="entry-progress-actions v7-entry-actions">
   <button type="button" className="v7-entry-next" disabled={!next||loading} onClick={()=>choose(next)}><ChevronsRight size={17}/> 下一位未提交</button>
   <button type="button" className="v7-entry-list-toggle" disabled={loading} aria-expanded={showRoster} aria-controls="v7-entry-student-picker" onClick={()=>setShowRoster(v=>!v)}><Search size={16}/>{showRoster?'收起名单':'搜索／选择学生'}<ChevronDown size={15} className={showRoster?'rotated':''}/></button>
  </div>
  {showRoster&&<div id="v7-entry-student-picker" className="v7-entry-picker">
   <label className="entry-toggle"><input type="checkbox" checked={onlyOutstanding} onChange={e=>setOnlyOutstanding(e.target.checked)}/>只看本次未提交</label>
   <label className="entry-search-label">按姓名／学号查找<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="输入姓名或学号" aria-label="筛选考勤学生"/></label>
   <div className="entry-student-list" role="group" aria-label="本次登记学生列表">
    {visible.map(s=><button key={s.id} type="button" disabled={loading} aria-pressed={s.id===selected} className={`${s.id===selected?'chosen ':''}${doneIds.has(s.id)?'submitted':''}`} onClick={()=>choose(s.id)}><span>{s.name}</span><small>{doneIds.has(s.id)?'已提交待审':'待登记'}</small></button>)}
   </div>
   {visible.length===0&&<p className="muted" role="status">没有符合当前筛选条件的学生。</p>}
  </div>}
 </div>;
}
