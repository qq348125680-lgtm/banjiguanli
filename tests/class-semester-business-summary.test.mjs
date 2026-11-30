import test from 'node:test';
import assert from 'node:assert/strict';
import {SEMESTER_BUSINESS_KINDS,verifySemesterBusinessCounts,semesterBusinessText,semesterScopeKey} from '../src/lib/class-semester-business-summary.mjs';
const period={start:'2026-08-01',through:'2026-11-30'};
const counts=Object.fromEntries(SEMESTER_BUSINESS_KINDS.map((k,i)=>[k,i+1]));
const valid={startOn:period.start,endOn:period.through,currentRosterCount:34,counts};
test('six exact class record counts have the same school period as case summary',()=>{
 const x=verifySemesterBusinessCounts(valid,period);
 assert.equal(x.currentRosterCount,34);
 assert.equal(x.recordTotal,21);
 assert.deepEqual(x.counts,counts);
 const report=semesterBusinessText(x);
 assert.match(report,/当前在读学生：34 人/);
 assert.match(report,/六类记录数量之和：21 条/);
 assert.match(report,/已归档和离班学生历史未纳入/);
 assert.doesNotMatch(report,/手机号|身份证号|家庭住址/);
});
test('missing kind and extra untrusted category are rejected',()=>{
 const missing={...counts};delete missing['家校沟通'];
 assert.throws(()=>verifySemesterBusinessCounts({...valid,counts:missing},period),/分类缺失/);
 assert.throws(()=>verifySemesterBusinessCounts({...valid,counts:{...counts,电话记录:1}},period),/分类缺失/);
});
test('null, string, negative, and noninteger counts fail closed',()=>{
 for(const n of [null,'0',-1,1.5,Number.NaN]){
  assert.throws(()=>verifySemesterBusinessCounts({...valid,counts:{...counts,考勤:n}},period),/精确计数/);
 }
 assert.throws(()=>verifySemesterBusinessCounts({...valid,currentRosterCount:null},period),/在读学生/);
});
test('mismatched or invalid semester dates are not silently accepted',()=>{
 assert.throws(()=>verifySemesterBusinessCounts({...valid,endOn:'2026-12-01'},period),/范围/);
 assert.throws(()=>verifySemesterBusinessCounts(valid,{start:'2026-11-31',through:'2026-12-01'}),/日期/);
});
test('verified zero counts are allowed without inventing other outcomes',()=>{
 const zero=verifySemesterBusinessCounts({...valid,currentRosterCount:0,counts:Object.fromEntries(SEMESTER_BUSINESS_KINDS.map(k=>[k,0]))},period);
 assert.equal(zero.recordTotal,0);
});

test('report rendering rejects unchecked totals and incomplete category objects',()=>{
 const verified=verifySemesterBusinessCounts(valid,period);
 assert.throws(()=>semesterBusinessText({...verified,recordTotal:999}),/不一致/);
 const missing={...verified.counts};delete missing['考勤'];
 assert.throws(()=>semesterBusinessText({...verified,counts:missing}),/缺失/);
});

test('switching semester selection invalidates the previously verified export key',()=>{
 const first=semesterScopeKey(period);
 assert.equal(first,'2026-08-01|2026-11-30');
 assert.notEqual(first,semesterScopeKey({start:'2026-09-01',through:'2026-11-30'}));
 assert.throws(()=>semesterScopeKey({start:'2026-11-30',through:'2026-08-01'}),/日期范围/);
});
