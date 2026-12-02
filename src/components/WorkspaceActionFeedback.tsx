import {useEffect,useState} from 'react';
import {AlertTriangle,CheckCircle2,CloudOff,RefreshCw,SearchCheck} from 'lucide-react';
import {selectOperationFeedback} from '../lib/action-feedback-model.mjs';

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
 const status=selectOperationFeedback({problem,feedback,pendingKind});
 if(!status&&!offline)return null;
 return <div className="v7-status-shell" aria-label="本次操作反馈">
  {offline&&<div className="v7-connectivity-warning" role="status">
   <CloudOff size={19} aria-hidden="true"/>
   <div><strong>设备报告当前离线</strong>
    <p>先恢复网络，再只读核对申请状态。网络恢复不代表之前的提交或审批一定成功，请勿连续重试。</p>
   </div>
  </div>}
  {status&&<section className={`v7-operation-status ${status.kind==='success'?'is-success':'has-problem'} ${status.kind==='pending'?'is-pending':''}`} role={status.kind==='success'?'status':'alert'}>
   <div className="v7-operation-status-top">
    {status.kind==='success'?<CheckCircle2 size={20} aria-hidden="true"/>:<AlertTriangle size={20} aria-hidden="true"/>}
    <div><strong>{status.title}</strong>
     <p>{status.message}</p>
    </div>
   </div>
   <div className="v7-operation-status-actions">
    {status.kind==='pending'?<button type="button" onClick={onLocatePending}><SearchCheck size={16}/> 定位核对入口</button>:
     status.kind==='error'?<button type="button" disabled={offline||refreshing} onClick={onRefreshAuthorized}>
      <RefreshCw size={16}/> {refreshing?'重新核验中…':'重新核验授权和读取'}
     </button>:null}
   </div>
   {status.kind!=='success'&&<small className="v7-operation-status-foot">只提供查询核对；不会自动重发考勤或审批请求。</small>}
  </section>}
 </div>;
}
