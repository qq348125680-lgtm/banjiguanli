import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const entry=read('../src/components/AttendanceEntryPanel.tsx');
const review=read('../src/components/ReviewPanel.tsx');
const guardians=read('../src/components/GuardianLinksPanel.tsx');
const cases=read('../src/components/EventCaseBoard.tsx');
const css=read('../src/style.css');

test('attendance gives actionable validation feedback without overriding the existing submission gate',()=>{
 for(const keyword of ['p.uncertainStudentId','p.busy','p.loading','!p.selected','!selectedAllowed','!dateAllowed','p.completed.includes(p.selected)','!p.canSubmit'])
  assert.ok(entry.includes(keyword),'missing protected condition '+keyword);
 assert.match(entry,/const ready=p.canSubmit&&canSubmitToRoster/);
 assert.match(entry,/!p.completed.includes\(p.selected\)/);
 assert.match(entry,/p.uncertainStudentId!==p.selected/);
 assert.match(entry,/className="v7-entry-readiness" role="status" aria-live="polite"/);
 assert.match(entry,/已填写 \{p.note.length\} \/ 500 字/);
 assert.match(entry,/maxLength=\{500\}/);
 assert.match(entry,/onClick=\{p.submit\}/);
});

test('review confirmation scrolls into focus and preserves the verified immutable confirmation snapshot',()=>{
 assert.match(review,/import \{useEffect,useRef,useState\} from 'react'/);
 assert.match(review,/const confirmRef=useRef<HTMLDivElement>\(null\)/);
 assert.match(review,/target.scrollIntoView\(\{block:'nearest'\}\);target.focus\(\{preventScroll:true\}\)/);
 assert.match(review,/role="group" aria-label="审核前二次确认" ref=\{confirmRef\} tabIndex=\{-1\}/);
 for(const phrase of ["confirm.studentId===i.student_id","confirm.date===i.occurred_on","confirm.note===(p.notes[i.id]??'')","canReviewSubmission(p.items,i.id,confirm.action)","!p.uncertainReviewId"])
  assert.ok(review.includes(phrase),'required pre-review check: '+phrase);
 assert.match(review,/审核意见.*?maxLength=\{500\}/);
 assert.match(review,/\(p.notes\[i.id\]\?\?''\)\.length\} \/ 500 字/);
 assert.match(review,/onClick=\{\(\)=>setConfirm\(null\)\}>取消/);
 assert.match(review,/if\(choice.action==='approve'\)p.review\(i.id,'approve'\)/);
 assert.match(review,/else p.review\(i.id,'reject'\)/);
 assert.doesNotMatch(review,/\.rpc\(|\.insert\(|\.update\(/);
});

test('guardian and case long forms provide visible required-field hints and direct mobile list navigation',()=>{
 for(const [source,kind] of [[guardians,'guardian'],[cases,'case']]){
  assert.match(source,new RegExp('href="#v7-'+kind+'-results"'));
  assert.match(source,new RegExp('id="v7-'+kind+'-results"'));
  assert.match(source,new RegExp('id="v7-'+kind+'-create"'));
  assert.match(source,/className="v7-inline-form-hint" role="status" aria-live="polite"/);
  assert.match(source,/uncertain\?/);
  assert.match(source,/!studentId\?/);
  assert.match(source,/!canWrite/);
 }
 assert.match(guardians,/contactName.trim\(\).length<2/);
 assert.match(guardians,/phone.trim\(\).length<7/);
 assert.match(guardians,/maskGuardianPhone\(item.contact_phone\)/);
 assert.match(cases,/title.trim\(\).length<2/);
 assert.match(cases,/api.findByRequestKey\(classId,requestKey\)/);
});

test('mobile keyboard/input and A4 print are scoped without altering desktop form layout',()=>{
 assert.match(css,/\.v7-workflow-panel:has\(\.v7-entry-fields :is\(input,select,textarea\):focus\)>\.form-actions/);
 assert.match(css,/position:static;backdrop-filter:none/);
 assert.match(css,/\.v7-mobile-task-jump\{display:grid/);
 assert.match(css,/\.guardian-center\.v7-module-panel .case-form-grid\{grid-template-columns:1fr\}/);
 assert.match(css,/font-size:16px/);
 assert.match(css,/@media print\{[\s\S]*?\.v7-entry-readiness,\.v7-inline-form-hint,\.v7-mobile-task-jump,\.v7-field-counter\{display:none!important\}/);
 assert.match(css,/\.v7-review-confirm:focus\{outline:3px/);
});
