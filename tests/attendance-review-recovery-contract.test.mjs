import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workflow=readFileSync(new URL('../src/lib/safe-workflow.mjs',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
test('uncertain review fetches the owner-scoped submission AND exact official attendance',()=>{
 const start=workflow.indexOf('async function verifyReview('),end=workflow.indexOf('return Object.freeze(',start);
 assert.ok(start>=0&&end>start);
 const body=workflow.slice(start,end);
 assert.match(body,/\.select\('id,class_id,student_id,occurred_on,entry_type,details,status,reviewed_at,reviewed_by'\)/);
 assert.match(body,/assertReviewIdentity\(data,\{classId,submissionId\}\)/);
 assert.match(body,/if\(row\.status==='已通过'\)/);
 assert.match(body,/client\.from\('attendance'\)/);
 assert.match(body,/\.eq\('student_id',row\.student_id\)\.eq\('on_date',row\.occurred_on\)\.maybeSingle\(\)/);
 assert.match(body,/assertApprovedAttendancePosted\(row,attendance\)/);
 assert.doesNotMatch(body,/\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(/);
});
test('UI keeps uncertain submit/review locks if recovered marker cannot be cleared',()=>{
 const submit=app.slice(app.indexOf('async function reconcileUncertainSubmission'),app.indexOf('async function review',app.indexOf('async function reconcileUncertainSubmission')));
 const review=app.slice(app.indexOf('async function reconcileUncertainReview'),app.indexOf('const names=useMemo(',app.indexOf('async function reconcileUncertainReview')));
 assert.match(submit,/const cleared=finishKnownWrite\(browserSessionStorage\(\),'submit'/);
 assert.match(submit,/if\(!cleared\)\{[\s\S]*?return;[\s\S]*?\}\s*setUncertainSubmit\(null\)/);
 assert.match(review,/const cleared=finishKnownWrite\(browserSessionStorage\(\),'review'/);
 assert.match(review,/if\(!cleared\)\{[\s\S]*?return;[\s\S]*?\}\s*setUncertainReview\(null\)/);
 assert.match(review,/bridges\.writer\.verifyReview/);
});
