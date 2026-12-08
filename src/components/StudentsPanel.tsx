import {useEffect,useRef,useState} from 'react';
import {Search,ArrowUpRight,Filter} from 'lucide-react';
import {WorkspaceSectionHeading} from './WorkspaceSectionHeading';
import type {StudentItem} from '../lib/bridge';
import {pageStudents,PAGE_SIZES} from '../lib/list-view.mjs';

export function StudentsPanel({students,search,onSearch,loading,onSelect,selectedId,preview=false}:{students:StudentItem[];search:string;onSearch:(s:string)=>void;loading:boolean;onSelect?:(id:string)=>void;selectedId?:string;preview?:boolean}){
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(10);
 const resultsRef=useRef<HTMLDivElement>(null);
 const goPage=(next:number)=>{setPage(next);resultsRef.current?.scrollIntoView({block:'start'});};
 useEffect(()=>setPage(1),[search,students]);
 const result=pageStudents(students,search,page,pageSize);
 return <section className="panel v7-student-center" aria-label="学生名单">
  <WorkspaceSectionHeading area="students" preview={preview} title="学生中心" description="把花名册与成长档案收在一处。仅显示已授权的姓名、学号，不公开个人敏感资料。" meta={loading?'读取中':`当前筛选 ${result.total} 人`}/>
  <div className="v7-roster-toolbar-label"><span><Filter size={16}/> 学生筛选</span><small>输入姓名或学号，快速定位</small></div>
  <div className="roster-controls">
   <label className="search"><Search size={17}/><input value={search} onChange={e=>onSearch(e.target.value)} placeholder="搜索姓名、学号" aria-label="搜索学生"/></label>
   <label className="roster-page-size">每页 <select aria-label="学生每页数量" value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1)}}>{PAGE_SIZES.map(n=><option key={n} value={n}>{n} 人</option>)}</select></label>
  </div>
  <div className="student-grid" ref={resultsRef} tabIndex={-1}>{result.items.map(s=><div className={`student-row ${selectedId===s.id?'student-selected':''}`} key={s.id}><span className="avatar" aria-hidden="true">{s.name.slice(-1)}</span><div className="v7-roster-identity"><strong>{s.name}</strong><small>{s.student_no||'未填写学号'}</small></div>{onSelect&&<button className="student-open" type="button" onClick={()=>onSelect(s.id)} aria-label={`查看${s.name}的业务档案`}>查看档案 <ArrowUpRight size={15}/></button>}</div>)}</div>
  {!loading&&result.total===0&&<p className="muted" role="status">{search.trim()?'没有符合搜索条件的学生。':'当前没有可查看的学生，或尚未获得读取权限。'}</p>}
  {result.total>0&&<div className="roster-pagination" role="navigation" aria-label="学生分页">
   <button type="button" disabled={loading||result.page<=1} onClick={()=>goPage(Math.max(1,result.page-1))}>上一页</button>
   <span aria-live="polite">第 {result.page}/{result.pages} 页 · 共 {result.total} 人</span>
   <button type="button" disabled={loading||result.page>=result.pages} onClick={()=>goPage(result.page+1)}>下一页</button>
  </div>}
 </section>;
}
