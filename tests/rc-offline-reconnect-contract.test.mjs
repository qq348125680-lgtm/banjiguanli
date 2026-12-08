import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const app=read('../src/App.tsx');
const entry=read('../src/components/AttendanceEntryPanel.tsx');
const review=read('../src/components/ReviewPanel.tsx');
const feedback=read('../src/components/WorkspaceActionFeedback.tsx');
const durable=read('../src/lib/durable-pending-storage.mjs');

test('shared network gate prevents both forms from writing offline',()=>{
 assert.match(app,/const \[offline,setOffline\]=useState/);
 assert.match(app,/window.addEventListener\('offline',update\)/);
 assert.match(app,/const canWrite=writesEnabled&&!offline&&!networkNeedsRevalidation/);
 assert.match(app,/async function submit\(\)\{[\s\S]*?navigator\.onLine===false/);
 assert.match(app,/async function review\(id:string,action:[\s\S]*?navigator\.onLine===false/);
 assert.match(app,/<AttendanceEntryPanel offline=\{offline\}/);
 assert.match(app,/<ReviewPanel offline=\{offline\}/);
 assert.match(entry,/!p\.busy&&!p\.offline&&!p\.recheckRequired/);
 assert.match(review,/!p\.canWrite\|\|p\.offline\|\|p\.recheckRequired/);
 assert.match(feedback,/offline:boolean/);
 assert.match(app,/<WorkspaceActionFeedback offline=\{offline\}/);
});
test('coming back online never reopens writes before scoped server refresh succeeds',()=>{
 assert.match(app,/if\(disconnected\)\{networkRevisionRef\.current\+\+;setNetworkNeedsRevalidation\(true\);\}/);
 assert.match(app,/const loaded=await loadData/);
 assert.match(app,/connectionRevision===networkRevisionRef\.current\)setNetworkNeedsRevalidation\(false\)/);
 assert.match(app,/networkRevisionRef\.current\+\+/);
 assert.match(entry,/网络恢复后尚未重新核验/);
 assert.match(feedback,/网络已恢复 · 先核对班级数据/);
 assert.match(feedback,/onClick=\{onRefreshAuthorized\}/);
});
test('read-only reconciliation refuses offline work and does not clear uncertain marker',()=>{
 const submit=app.slice(app.indexOf('async function reconcileUncertainSubmission'),app.indexOf('async function review',app.indexOf('async function reconcileUncertainSubmission')));
 const review=app.slice(app.indexOf('async function reconcileUncertainReview'),app.indexOf('const names=useMemo'));
 assert.match(submit,/navigator\.onLine===false/);
 assert.match(submit,/未确认操作标记会继续保留/);
 assert.match(review,/navigator\.onLine===false/);
 assert.match(review,/操作锁会继续保留/);
});
test('browser restart recovery uses durable markers while maintaining account scopes',()=>{
 assert.match(app,/listAuthorizedPendingMarkers\(browserDurablePendingStorage\(\),user\.id,authorizedClassIds\)/);
 assert.match(app,/beginWriteIntent\(browserDurablePendingStorage\(\),'submit'/);
 assert.match(app,/beginWriteIntent\(browserDurablePendingStorage\(\),'review'/);
 assert.match(durable,/createDurablePendingStorage\(window\.localStorage,window\.sessionStorage\)/);
 assert.doesNotMatch(app,/browserSessionStorage\(\)/);
});
