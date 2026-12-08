/** SYNTHETIC local browser test fixture.
 * This is served only by the local Vite dev server at tests/browser/fixture.html.
 * Vite's production build has only index.html as its input.
 * NO Supabase client, real account, network API, credential, or production data.
 */
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AttendanceEntryPanel} from '../../src/components/AttendanceEntryPanel';
import {ReviewPanel} from '../../src/components/ReviewPanel';
import {SessionCheckinSummaryPanel} from '../../src/components/SessionCheckinSummaryPanel';
import '../../src/style.css';

const classId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const firstId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const secondId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const reviewId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const roster=[
 {id:firstId,class_id:classId,student_no:'001',name:'虚构学生甲'},
 {id:secondId,class_id:classId,student_no:'002',name:'虚构学生乙'}
];
const fakeSubmissions=[{
 id:reviewId,class_id:classId,student_id:firstId,submitted_by:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
 entry_type:'考勤',occurred_on:'2026-12-08',details:{status:'迟到',note:'仅本地测试'},
 status:'待审核',review_note:'',created_at:'2026-12-08T02:00:00Z'
}];

/** Fixed local-only sample: never used as actual attendance or school data. */
async function syntheticSessionCheckins(startOn:string,endOn:string){
 return {
  startOn,endOn,currentRosterCount:2,sessionCount:2,
  settledSessionCount:1,ongoingSessionCount:1,otherSessionCount:0,
  checkinCount:3,basis:'虚构浏览器回归夹具',limitation:'只用作组件排版检查'
 };
}
function Fixture(){
 const [network,setNetwork]=useState<'offline'|'recheck'|'ready'>('ready');
 const [selected,setSelected]=useState(firstId);
 const [day,setDay]=useState('2026-12-08');
 const [status,setStatus]=useState('迟到');
 const [note,setNote]=useState('');
 const [completed,setCompleted]=useState<string[]>([]);
 const [writes,setWrites]=useState(0);
 const [reviews,setReviews]=useState(0);
 const [notes,setNotes]=useState<Record<string,string>>({});
 const offline=network==='offline',recheckRequired=network==='recheck';
 return <div className="shell">
  <main className="main">
   <div className="content" data-testid="local-fixture">
    <div className="top-heading"><div><div className="eyebrow">V7 RC · SYNTHETIC UI TEST ONLY</div>
     <h1>本地浏览器安全交互验收</h1>
     <p>全部为虚构测试 UUID 和姓名，不连接 Supabase、不发送业务请求；不用于学校正式系统。</p>
    </div></div>
    <section className="panel" data-testid="fixture-network-controls">
     <strong>人工模拟浏览器网络阶段（仅验证组件交互）</strong>
     <div className="form-actions">
      <button type="button" data-testid="net-offline" className="button secondary" onClick={()=>setNetwork('offline')}>切换为离线</button>
      <button type="button" data-testid="net-recheck" className="button secondary" onClick={()=>setNetwork('recheck')}>重连后待核验</button>
      <button type="button" data-testid="net-ready" className="button secondary" onClick={()=>setNetwork('ready')}>授权和数据已核验</button>
     </div>
     <p data-testid="network-phase">{network}</p>
     <p data-testid="submit-count">提交按钮回调：{writes}</p>
     <p data-testid="review-count">审批按钮回调：{reviews}</p>
    </section>
    <SessionCheckinSummaryPanel load={syntheticSessionCheckins}/>
    <AttendanceEntryPanel
     roster={roster} completed={completed} uncertainStudentId={null}
     verifyUncertain={()=>{}} selected={selected} setSelected={setSelected}
     loading={false} busy={false} offline={offline} recheckRequired={recheckRequired}
     day={day} setDay={setDay} attendance={status} setAttendance={setStatus}
     note={note} setNote={setNote} classId={classId} owned={false}
     canSubmit={true} submit={()=>{
      setWrites(n=>n+1);
      setCompleted(v=>v.includes(selected)?v:[...v,selected]);
     }}
    />
    <ReviewPanel
     owned={true} items={fakeSubmissions} names={new Map([[firstId,'虚构学生甲']])}
     total={1} page={1} pageSize={10} filter="待审核" loading={false} busy={false}
     offline={offline} recheckRequired={recheckRequired} cadreDirectory={[]}
     uncertainReviewId={null} verifyReview={()=>{}} canWrite={true}
     notes={notes} setNotes={setNotes} setFilter={()=>{}} setPage={()=>{}}
     setPageSize={()=>{}} review={()=>setReviews(n=>n+1)}
    />
   </div>
  </main>
 </div>;
}
const target=document.getElementById('root');
if(!target)throw Error('Missing isolated synthetic root');
createRoot(target).render(<Fixture/>);
