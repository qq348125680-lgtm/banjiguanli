import {useEffect,useState} from 'react';
import {AlertTriangle,CheckCircle2,CloudOff,RefreshCw,SearchCheck} from 'lucide-react';

type PendingKind='submit'|'review';
type Props={
 problem:string;
 feedback:string;
 pendingKind:PendingKind|null;
 onLocatePending:()=>void;
 onRefreshAuthorized:()=>void;
 refreshing:boolean;
};

/** A mobile-visible status panel. Never retries a write or infers that "online" means saved. */
export function WorkspaceActionFeedback({
 problem,feedback,pendingKind,onLocatePending,onRefreshAuthorized,refreshing
}:Props){
 const [offline,setOffline]=useState(()=>typeof navigator!=='undefined'&&navigator.onLine===false);
 useEffect(()=>{
  if(typeof window==='undefined')return;
  const change=()=>setOffline(navigator.onLine===false);
  window.addEventListener('online',change);
  window.addEventListener('offline',change);
  return ()=>{window.removeEventListener('online',change);window.removeEventListener('offline',change)};
 },[]);
 const message=problem||feedback;
 const error=Boolean(problem);
 if(!message&&!offline&&!pendingKind)return null;
 return <div className="v7-status-shell" aria-label="本次操作反馈">
  {offline&&<div className="v7-connectivity-warning" role="status">
   <CloudOff size={19} aria-hidden="true"/>
   <div><strong>设备报告当前离线</strong>
    <p>先恢复网络，再只读核对申请状态。网络恢复不代表之前的提交或审批一定成功，请勿连续重试。</p>
   </div>
  </div>}
  {(message||pendingKind)&&<section className={`v7-operation-status ${error||pendingKind?'has-problem':'is-success'}`} role={error||pendingKind?'alert':'status'}>
   <div className="v7-operation-status-top">
    {error||pendingKind?<AlertTriangle size={20} aria-hidden="true"/>:<CheckCircle2 size={20} aria-hidden="true"/>}
    <div><strong>{pendingKind?'有待核对的操作':error?'操作需要处理':'操作反馈'}</strong>
     <p>{message||(pendingKind==='submit'
      ?'有一笔考勤提交结果未确认，请先到原班级日期核对。'
      :'有一笔审核结果未确认，请先核对正式记录。')}</p>
    </div>
   </div>
   <div className="v7-operation-status-actions">
    {pendingKind?<button type="button" onClick={onLocatePending}><SearchCheck size={16}/> 定位核对入口</button>:
     error?<button type="button" disabled={offline||refreshing} onClick={onRefreshAuthorized}>
      <RefreshCw size={16}/> {refreshing?'重新核验中…':'重新核验授权和读取'}
     </button>:null}
   </div>
   {(error||pendingKind)&&<small className="v7-operation-status-foot">不会自动重发考勤或审批请求；结果不明确时维持原有写入锁。</small>}
  </section>}
 </div>;
}
