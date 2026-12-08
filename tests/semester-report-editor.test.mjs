import test from 'node:test';
import assert from 'node:assert/strict';
import {composeSemesterReport,semesterTrend,validateSemesterNotes,SEMESTER_NOTE_FIELDS} from '../src/lib/semester-report-editor.mjs';

test('teacher notes append to verified report without changing exact statistics',()=>{
 const checked='班级考勤：12 条\\n工单新增：2 件'.replace('\\n','\n');
 const value=composeSemesterReport(checked,{calendar:'学校实际开学时间另见校历',highlights:'开展了安全教育活动'});
 assert.ok(value.startsWith(checked));
 assert.match(value,/八、班主任工作补充（人工填写/);
 assert.match(value,/学校实际开学时间另见校历/);
 assert.match(value,/开展了安全教育活动/);
 assert.match(value,/不自动保存到学校业务数据库/);
});
test('blank manual fields do not add invented comments',()=>{
 assert.equal(composeSemesterReport('经核对：2 件',{}),'经核对：2 件');
 assert.throws(()=>composeSemesterReport('',{highlights:'活动'}),/尚未核对/);
});
test('length limits apply to each manually written section',()=>{
 const field=SEMESTER_NOTE_FIELDS.find(f=>f.key==='highlights');
 assert.ok(field);
 assert.throws(()=>validateSemesterNotes({highlights:'字'.repeat(field.max+1)}),/字数/);
 assert.equal(validateSemesterNotes({highlights:'  做好班务工作  '}).highlights,'做好班务工作');
});
test('trend percentages refer to maximum observed count, not closing rate',()=>{
 const trend=semesterTrend([
  {month:'2026-08',newCases:4,closeActions:0},
  {month:'2026-09',newCases:8,closeActions:4},
  {month:'2026-10',newCases:0,closeActions:9}
 ]);
 assert.equal(trend[0].newPct,44);
 assert.equal(trend[2].closePct,100);
 assert.equal(trend[2].newPct,0);
});
test('reject unverified monthly trend values, duplicate and out-of-order months',()=>{
 assert.throws(()=>semesterTrend([{month:'2026-09',newCases:-1,closeActions:0}]),/无法核对/);
 assert.throws(()=>semesterTrend([{month:'2026-09',newCases:2,closeActions:0},{month:'2026-09',newCases:3,closeActions:0}]),/无法核对/);
 assert.throws(()=>semesterTrend([{month:'2026-10',newCases:1,closeActions:0},{month:'2026-09',newCases:1,closeActions:0}]),/顺序/);
 assert.deepEqual(semesterTrend([{month:'2026-08',newCases:0,closeActions:0}]).map(x=>[x.newPct,x.closePct]),[[0,0]]);
});
