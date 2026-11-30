import test from 'node:test';
import assert from 'node:assert/strict';
import {GROWTH_CATEGORIES,GROWTH_CASE_STATUSES,verifyGrowthSnapshot,growthReportText} from '../src/lib/student-growth-report.mjs';

const student={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'学生甲',student_no:'20260001'};
const sections=GROWTH_CATEGORIES.map((section,i)=>({section,count:i+1}));
const counts=Object.fromEntries(GROWTH_CASE_STATUSES.map((s,i)=>[s,i+1]));
const caseSummary={counts,total:10};
test('student report uses all six exact business types and four exact case statuses separately',()=>{
 const result=verifyGrowthSnapshot(student,sections,caseSummary);
 assert.equal(result.name,'学生甲');
 assert.equal(result.recordTotal,21);
 assert.equal(result.caseTotal,10);
 assert.equal(result.cases['已结案'],4);
 assert.equal(result.counts['家校沟通'],6);
 const output=growthReportText('多媒体制作班',result,'2026-11-30');
 for(const phrase of ['学生甲','20260001','六类记录合计：21 条','工单合计：10 件','不能将工单数量与原业务记录数量相加','不包含家庭谈话正文'])assert.ok(output.includes(phrase),phrase);
 assert.doesNotMatch(output,/13800000001|联系电话：|家长手机号/);
});
test('student report fails closed if one category is missing, duplicated, or unverified',()=>{
 const bad=[
  sections.slice(1),
  sections.map((v,i)=>i===0?{...v,section:'家校沟通'}:v),
  sections.map((v,i)=>i===0?{...v,count:null}:v),
  sections.map((v,i)=>i===0?{...v,count:-1}:v),
  sections.map((v,i)=>i===0?{...v,count:1.2}:v),
  sections.map((v,i)=>i===0?{...v,count:Infinity}:v)
 ];
 for(const input of bad)assert.throws(()=>verifyGrowthSnapshot(student,input,caseSummary));
});
test('student report rejects mismatching case status total, missing student identity and invalid print date',()=>{
 assert.throws(()=>verifyGrowthSnapshot(student,sections,{counts,total:9}));
 assert.throws(()=>verifyGrowthSnapshot(student,sections,{counts:{...counts,'已结案':null},total:6}));
 assert.throws(()=>verifyGrowthSnapshot({id:'',name:''},sections,caseSummary));
 const ready=verifyGrowthSnapshot(student,sections,caseSummary);
 assert.throws(()=>growthReportText('',ready,'2026-11-30'));
 assert.throws(()=>growthReportText('班级',null,'2026-11-30'));
 assert.throws(()=>growthReportText('班级',ready,'2026/11/30'));
});
