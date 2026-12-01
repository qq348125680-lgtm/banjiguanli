import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSemesterDraft,restoreSemesterDraft,MAX_SEMESTER_DRAFT_BYTES} from '../src/lib/semester-note-draft.mjs';

const scope={classId:'12345678-1234-4234-8234-123456789abc',startMonth:'2026-08'};
const another={classId:'aaaaaaaa-1234-4234-8234-123456789abc',startMonth:'2026-08'};
const notes={calendar:'校历：9月初开学',highlights:'安全教育与宿舍管理',nextSteps:'加强考勤'};
test('roundtrip only manually-authored fields, scoped to this class and semester',()=>{
 const json=makeSemesterDraft(notes,scope,'2026-12-01');
 const draft=JSON.parse(json);
 assert.deepEqual(Object.keys(draft).sort(),['classId','createdOn','format','notes','startMonth','version'].sort());
 assert.deepEqual(restoreSemesterDraft(json,scope),{calendar:notes.calendar,highlights:notes.highlights,challenges:'',nextSteps:notes.nextSteps});
 assert.doesNotMatch(json,/recordTotal|guardian_phone|student_id/);
});
test('cross-class or cross-semester restoration is blocked',()=>{
 const draft=makeSemesterDraft(notes,scope,'2026-12-01');
 assert.throws(()=>restoreSemesterDraft(draft,another),/其他班级或学期/);
 assert.throws(()=>restoreSemesterDraft(draft,{...scope,startMonth:'2027-02'}),/其他班级或学期/);
});
test('reject wrong schema, unknown fields, truncated JSON, oversize drafts',()=>{
 const good=JSON.parse(makeSemesterDraft(notes,scope,'2026-12-01'));
 assert.throws(()=>restoreSemesterDraft('not json',scope),/有效的 JSON/);
 assert.throws(()=>restoreSemesterDraft(JSON.stringify({...good,version:99}),scope),/版本或类型/);
 assert.throws(()=>restoreSemesterDraft(JSON.stringify({...good,notes:{...good.notes,studentPhone:'123'}}),scope),/未知字段/);
 assert.throws(()=>restoreSemesterDraft('x'.repeat(MAX_SEMESTER_DRAFT_BYTES+1),scope),/过大/);
});
test('valid notes only; rejected restoration cannot change current report',()=>{
 const good=JSON.parse(makeSemesterDraft(notes,scope,'2026-12-01'));
 assert.throws(()=>restoreSemesterDraft(JSON.stringify({...good,notes:{...good.notes,highlights:'字'.repeat(801)}}),scope),/字数/);
 assert.throws(()=>makeSemesterDraft(notes,{classId:'not-uuid',startMonth:'2026-08'},'2026-12-01'),/班级身份/);
});
