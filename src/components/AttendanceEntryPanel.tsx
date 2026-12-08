import {useRef} from 'react';
import type {StudentItem} from '../lib/bridge';
import {attendanceStatuses,canSubmitToRoster,isValidDate} from '../lib/domain.mjs';
import {Button} from './Common';
import {WorkflowHeading} from './WorkflowHeading';
import {EntryProgress} from './EntryProgress';
export type AttendanceEntryProps={roster:StudentItem[];completed:string[];uncertainStudentId:string|null;verifyUncertain:()=>void;selected:string;setSelected:(s:string)=>void;loading:boolean;busy:boolean;offline:boolean;recheckRequired:boolean;day:string;setDay:(s:string)=>void;attendance:string;setAttendance:(s:string)=>void;note:string;setNote:(s:string)=>void;classId:string;owned:boolean;canSubmit:boolean;submit:()=>void};
export function AttendanceEntryPanel(p:AttendanceEntryProps){
 const formRef=useRef<HTMLDivElement>(null);
 const selectedAllowed=canSubmitToRoster({roster:p.roster,studentId:p.selected,classId:p.classId,owned:p.owned});
 const dateAllowed=isValidDate(p.day);
 const formHint=p.uncertainStudentId
  ?'上次提交结果尚未确认：请先核对服务器记录，暂停后续登记。'
  :p.offline?'当前设备离线：可以预填信息，但不得提交。恢复网络后先核对未确认记录。'
  :p.recheckRequired?'网络恢复后尚未重新核验班级授权和记录，暂不能提交。'
  :p.busy?'正在处理申请，请勿重复点击。'
  :p.loading?'正在读取授权名单，请核对学生后继续。'
  :!p.selected?'请先选择一名学生。'
  :!selectedAllowed?'当前学生不在授权的在读名单中，请重新选择。'
  :!dateAllowed?'日期无效，请选择正确的考勤日期。'
  :p.completed.includes(p.selected)?'该学生本次页面已成功提交，若需修改请先到审核中心核对。'
  :!p.canSubmit?'当前账号无提交权限，或正式写入尚未开放。'
  :'信息已填写，可提交班主任审核；提交不等于正式考勤入账。';
 const ready=p.canSubmit&&canSubmitToRoster({roster:p.roster,studentId:p.selected,classId:p.classId,owned:p.owned})&&isValidDate(p.day)&&!p.completed.includes(p.selected)&&p.uncertainStudentId!==p.selected&&!p.busy&&!p.offline&&!p.recheckRequired;
 // Never carry another student's free-text note or exceptional attendance
 // status into the next student's application.
 const selectStudent=(id:string)=>{
  if(id!==p.selected){p.setNote('');p.setAttendance('出勤')}
  p.setSelected(id);
 };
 const pickFromRoster=(id:string)=>{selectStudent(id);if(typeof window!=='undefined'&&window.innerWidth<=700)formRef.current?.scrollIntoView({block:'start'});};
 return <section className="panel v7-workflow-panel"><WorkflowHeading mode="entry" title="班干部快捷考勤" description="按名单连续登记，提交后进入班主任审核；不会直接覆盖正式考勤。"/>
 <EntryProgress roster={p.roster} completed={p.completed} selected={p.selected} onSelect={pickFromRoster} loading={p.loading||p.busy}/>
 {p.uncertainStudentId&&<div role="alert" className="notice"><strong>存在尚未确认的提交结果</strong><p>当前账号本班级本日的该学生考勤可能已经被服务器保存。核实前暂停本班本日其他考勤提交，避免未确认记录互相覆盖。请先查询服务器实际申请，再判断下一步。</p><button type="button" className="record-refresh" disabled={p.busy||p.loading} onClick={p.verifyUncertain}>{p.busy?'核对中…':'核对提交结果'}</button></div>}
 {p.offline&&<div className="v7-offline-inline" role="status"><strong>当前离线 · 暂停考勤提交</strong><span>填写内容暂留本页；网络恢复后先查询服务器，确认没有未处理操作再提交。</span></div>}
 <div className="fields v7-entry-fields" ref={formRef}><label>选择学生<select disabled={p.busy||p.loading} value={p.selected} onChange={e=>selectStudent(e.target.value)}><option value="">请选择学生</option>{p.roster.map(st=><option key={st.id} value={st.id}>{st.student_no} · {st.name}</option>)}</select></label>
 <label>日期<input type="date" disabled={p.busy} value={p.day} onChange={e=>p.setDay(e.target.value)}/></label>
 <label className="attendance-status-desktop">考勤状态<select disabled={p.busy||p.loading} value={p.attendance} onChange={e=>p.setAttendance(e.target.value)}>{attendanceStatuses.map((v:string)=><option key={v}>{v}</option>)}</select></label>
 <label className="wide">情况备注<textarea rows={2} disabled={p.busy||p.loading} value={p.note} maxLength={500} onChange={e=>p.setNote(e.target.value)} placeholder="填写实际情况（可选）"/><small className="v7-field-counter">已填写 {p.note.length} / 500 字</small></label></div>
 <div className="attendance-mobile-status" role="group" aria-label="快捷选择考勤状态">
  {attendanceStatuses.map((status:string)=><button key={status} type="button" disabled={p.busy||p.loading}
   aria-pressed={p.attendance===status} className={p.attendance===status?'active':''}
   onClick={()=>p.setAttendance(status)}>{status}</button>)}
 </div>
 <div className="v7-entry-readiness" role="status" aria-live="polite"><span className={ready?'v7-readiness-dot is-ready':'v7-readiness-dot'}/>{formHint}</div>
 <div className="form-actions"><Button disabled={!ready} onClick={p.submit}>{p.busy?'提交中…':'提交待审核'}</Button>{!p.canSubmit&&<span className="muted">仅授权班干部可提交。正式写入默认关闭，需完成数据库事务验收后启用。</span>}</div></section>;
}
