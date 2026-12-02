import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const entry=r('../src/components/EntryProgress.tsx');
const attendance=r('../src/components/AttendanceEntryPanel.tsx');
const review=r('../src/components/ReviewPanel.tsx');
const preview=r('../src/components/SafePreviewWorkspace.tsx');
const css=r('../src/style.css');

test('attendance primary flow is one tap to next authorized outstanding student',()=>{
 assert.match(entry,/nextOutstanding\(roster,completed,selected\)/);
 assert.match(entry,/const choose=\(id:string\)=>\{onSelect\(id\);setShowRoster\(false\)\}/);
 assert.match(entry,/onClick=\{\(\)=>choose\(next\)\}/);
 assert.match(entry,/disabled=\{!next\|\|loading\}/);
 assert.match(entry,/aria-expanded=\{showRoster\}/);
 assert.match(entry,/showRoster&&<div id="v7-entry-student-picker"/);
 assert.match(entry,/只看本次未提交/);
 assert.match(entry,/progressStudents\(roster,completed,search,onlyOutstanding\)/);
 assert.match(entry,/不是实际出勤统计/);
 assert.match(entry,/aria-label="本次页面提交进度"/);
});
test('student change never carries an earlier note or exceptional status',()=>{
 assert.match(attendance,/if\(id!==p\.selected\)\{p\.setNote\(''\);p\.setAttendance\('出勤'\)\}/);
 assert.match(attendance,/onSelect=\{pickFromRoster\}/);
 assert.match(attendance,/window\.innerWidth<=700/);
 assert.match(attendance,/formRef\.current\?\.scrollIntoView\(\{block:'start'\}\)/);
 assert.match(attendance,/!p\.completed\.includes\(p\.selected\)/);
 assert.match(attendance,/p\.uncertainStudentId!==p\.selected/);
 assert.match(attendance,/onClick=\{p\.submit\}/);
});
test('approve or reject actions must first arm a matching read-only inline confirmation',()=>{
 assert.match(review,/const \[confirm,setConfirm\]=useState</);
 assert.match(review,/const arm=\(i:Submission,action:'approve'\|'reject'\)/);
 assert.match(review,/\|\|p\.uncertainReviewId/);
 assert.match(review,/i\.entry_type!=='考勤'/);
 assert.match(review,/confirm\.studentId===i\.student_id/);
 assert.match(review,/confirm\.date===i\.occurred_on/);
 assert.match(review,/confirm\.status===String\(i\.details\?\.status\?\?''\)/);
 assert.match(review,/confirm\.note===\(p\.notes\[i\.id\]\?\?''\)/);
 assert.match(review,/canReviewSubmission\(p\.items,i\.id,confirm\.action\)/);
 assert.match(review,/onClick=\{\(\)=>arm\(i,'approve'\)\}/);
 assert.match(review,/onClick=\{\(\)=>arm\(i,'reject'\)\}/);
 assert.match(review,/role="group" aria-label="审核前二次确认"/);
 assert.match(review,/if\(choice\.action==='approve'\)p\.review\(i\.id,'approve'\)/);
 assert.match(review,/else p\.review\(i\.id,'reject'\)/);
 assert.match(review,/onClick=\{\(\)=>setConfirm\(null\)\}>取消/);
 assert.match(review,/onChange=\{e=>\{setConfirm\(null\);p\.setNotes/);
 assert.match(review,/const changePage=\(next:number\)=>\{setConfirm\(null\)/);
 assert.doesNotMatch(review,/\.rpc\(|\.insert\(|\.update\(|\.delete\(/);
});
test('mobile UI and public preview share real controls, without unauthorized data',()=>{
 assert.match(preview,/<EntryProgress preview roster=\{\[\]\} completed=\{\[\]\}/);
 assert.match(preview,/正式审批需再次核对/);
 assert.match(preview,/尚未连接已授权学生名单/); // do not falsely claim live data
 assert.match(css,/\.v7-entry-actions\{display:grid/);
 assert.match(css,/\.v7-entry-picker/);
 assert.match(css,/\.v7-workflow-panel>\.form-actions\{position:sticky/);
 assert.match(css,/\.v7-workflow-panel \.review-actions\{grid-template-columns:1fr 1fr/);
 assert.match(css,/\.v7-review-confirm-actions button\{min-height:48px\}/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
