import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectOperationFeedback} from '../src/lib/action-feedback-model.mjs';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const component=read('../src/components/WorkspaceActionFeedback.tsx');
const app=read('../src/App.tsx');
const css=read('../src/style.css');

test('pending writes take precedence over a stale success and never imply completion',()=>{
 assert.deepEqual(selectOperationFeedback({problem:'',feedback:'成功',pendingKind:'submit'}),{
  kind:'pending',
  title:'有待核对的操作',
  message:'有一笔考勤提交结果未确认，请先到原班级日期核对。'
 });
 const pending=selectOperationFeedback({problem:'审核确认失败，仍锁定',feedback:'已成功',pendingKind:'review'});
 assert.equal(pending.kind,'pending');
 assert.match(pending.message,/仍锁定/);
});
test('feedback presentation distinguishes errors, successes and no-message state',()=>{
 assert.equal(selectOperationFeedback(),null);
 assert.deepEqual(selectOperationFeedback({feedback:'已确认提交待审核'}),{
  kind:'success',title:'操作反馈',message:'已确认提交待审核'
 });
 assert.deepEqual(selectOperationFeedback({problem:'读取失败',feedback:'旧成功'}),{
  kind:'error',title:'操作需要处理',message:'读取失败'
 });
});
test('user can only navigate to existing scoped reconciliation or read-only authorization checks',()=>{
 assert.match(component,/selectOperationFeedback\(\{problem,feedback,pendingKind\}\)/);
 // Connectivity events now live in App so buttons and feedback share
 // one authoritative state instead of disagreeing during an offline transition.
 assert.match(app,/window.addEventListener\('online',update\)/);
 assert.match(app,/window.addEventListener\('offline',update\)/);
 assert.match(app,/navigator.onLine===false/);
 assert.match(component,/offline:boolean/);
 assert.match(app,/<WorkspaceActionFeedback offline=\{offline\}/);
 assert.match(component,/onClick=\{onLocatePending\}/);
 assert.match(component,/onClick=\{onRefreshAuthorized\}/);
 assert.match(component,/网络恢复不代表之前的提交或审批一定成功/);
 assert.doesNotMatch(component,/\.insert\(|\.rpc\(|\.update\(|\.delete\(/);
 assert.match(app,/activePendingReview=Boolean\(user&&isAuthorizedClass&&owned&&uncertainReview/);
 assert.match(app,/activePendingSubmit=Boolean\(user&&isAuthorizedClass&&uncertainSubmit/);
 assert.match(app,/uncertainSubmit.day===day/);
 assert.match(app,/onLocatePending=\{\(\)=>\{/);
 assert.match(app,/locateRecovery\(\{/);
 assert.match(app,/onRefreshAuthorized=\{\(\)=>void verifiedRefresh\(\)\}/);
});
test('status card matches UI style without blocking mobile keyboard or print output',()=>{
 assert.match(css,/\.v7-operation-status\.has-problem/);
 assert.match(css,/\.v7-operation-status\.is-success/);
 assert.match(css,/\.v7-status-shell :is\(button\):focus-visible/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/\.content:has\(:is\(input,select,textarea\):focus\) \.v7-status-shell/);
 assert.match(css,/@media print\{\.v7-status-shell\{display:none!important\}\}/);
});
