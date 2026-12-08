import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rcWriteScope} from '../src/lib/rc-write-scope.mjs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const client=readFileSync(new URL('../src/lib/client.ts',import.meta.url),'utf8');

test('RC0 and safe public preview never open any business module write path',()=>{
 assert.deepEqual(rcWriteScope({baseWriteAllowed:false,caseOptIn:true,guardianOptIn:true}),{
  attendance:false,cases:false,guardians:false
 });
 assert.match(client,/workflowWritesRequested=import\.meta\.env\.VITE_ENABLE_WORKFLOW_WRITES==='true'/);
 assert.match(client,/writeGateAcknowledged=import\.meta\.env\.VITE_V7_WRITE_GATE_ACKNOWLEDGED==='true'/);
});
test('first real-account RC trial can opt into attendance without enabling optional features',()=>{
 assert.deepEqual(rcWriteScope({baseWriteAllowed:true}),{
  attendance:true,cases:false,guardians:false
 });
 assert.deepEqual(rcWriteScope({baseWriteAllowed:true,caseOptIn:true}),{
  attendance:true,cases:true,guardians:false
 });
 assert.deepEqual(rcWriteScope({baseWriteAllowed:true,guardianOptIn:true}),{
  attendance:true,cases:false,guardians:true
 });
});
test('React application passes per-feature write scope, not the global attendance flag',()=>{
 assert.match(app,/const canWrite=writesEnabled&&!offline&&!networkNeedsRevalidation&&Boolean\(bridges\)/);
 assert.match(app,/caseOptIn:import\.meta\.env\.VITE_V7_ENABLE_CASE_WRITES==='true'/);
 assert.match(app,/guardianOptIn:import\.meta\.env\.VITE_V7_ENABLE_GUARDIAN_WRITES==='true'/);
 assert.equal((app.match(/<EventCaseBoard[^>]+canWrite=\{moduleWrites\.cases\}/g)||[]).length,2);
 assert.match(app,/<GuardianLinksPanel[^>]+canWrite=\{moduleWrites\.guardians\}/);
 assert.match(app,/onCreateCase=\{moduleWrites\.cases\?openCaseFromEvent:undefined\}/);
 assert.match(app,/const canSubmit=moduleWrites\.attendance&&canSubmitAsDelegate/);
 assert.doesNotMatch(app,/<EventCaseBoard[^>]+canWrite=\{canWrite\}/);
 assert.doesNotMatch(app,/<GuardianLinksPanel[^>]+canWrite=\{canWrite\}/);
});
test('feature scope is only a UI safety interlock, not a substitute for server permissions',()=>{
 assert.match(client,/Frontend switch is NOT authorization/);
 assert.match(app,/isAuthorizedClass&&!loading&&!authorizationChecking&&!authorizationBlocked/);
});
