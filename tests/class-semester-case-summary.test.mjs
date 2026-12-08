import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSemesterStart,semesterPeriod,summarizeSemester,semesterReportText} from '../src/lib/class-semester-case-summary.mjs';

function monthlyRows(n=1){
 return [
  {metric:'created',item:'家校沟通',amount:n},
  {metric:'action',item:'创建',amount:n},
  {metric:'action',item:'结案',amount:1},
  {metric:'action',item:'反馈',amount:2},
  {metric:'closed',item:'家校沟通',amount:1}
 ];
}
test('six-month term starts can be adjusted; an unfinished term excludes future months',()=>{
 assert.equal(defaultSemesterStart('2026-11'),'2026-08');
 assert.equal(defaultSemesterStart('2026-03'),'2026-02');
 assert.equal(defaultSemesterStart('2026-01'),'2025-08');
 const p=semesterPeriod('2026-08','2026-11-30');
 assert.equal(p.start,'2026-08-01');
 assert.equal(p.end,'2027-01-31');
 assert.equal(p.through,'2026-11-30');
 assert.equal(p.complete,false);
 assert.deepEqual(p.activeMonths,['2026-08','2026-09','2026-10','2026-11']);
 assert.equal(p.monthsReported,4);
 const done=semesterPeriod('2026-08','2027-02-01');
 assert.equal(done.complete,true);assert.equal(done.monthsReported,6);
 assert.equal(done.through,'2027-01-31');
 assert.throws(()=>semesterPeriod('2027-12','2026-11-30'),/尚未开始/);
});
test('term summary aggregates only fully verified monthly reports without guessed counts',()=>{
 const p=semesterPeriod('2026-08','2026-11-30');
 const rows=p.activeMonths.map((month,i)=>({month,rows:monthlyRows(i+1)}));
 const stats=summarizeSemester(p,rows);
 assert.equal(stats.totalNew,10);
 assert.equal(stats.totalClose,4);
 assert.equal(stats.totalReply,8);
 assert.equal(stats.familyNew,10);
 assert.equal(stats.familyClose,4);
 assert.equal(stats.monthly.length,4);
 const report=semesterReportText('多媒体制作2班',p,stats);
 for(const text of ['2026-08-01 至 2027-01-31','统计截至：2026-11-30','已核对 4 / 6 个月','新建工单：10 件','家校沟通工单新建：10 件','结案和催办均为操作次数'])
  assert.ok(report.includes(text),text);
 assert.doesNotMatch(report,/13800000001|联系人电话|家长手机号/);
});
test('semester report fails on duplicated, missing, invalid or future month counts',()=>{
 const p=semesterPeriod('2026-08','2026-11-30');
 const rows=p.activeMonths.map(month=>({month,rows:monthlyRows()}));
 assert.throws(()=>summarizeSemester(p,rows.slice(1)));
 assert.throws(()=>summarizeSemester(p,rows.map((r,i)=>i===1?{...r,month:'2026-08'}:r)));
 assert.throws(()=>summarizeSemester(p,rows.map((r,i)=>i===1?{...r,month:'2027-01'}:r)));
 assert.throws(()=>summarizeSemester(p,rows.map((r,i)=>i===1?{...r,rows:[{metric:'created',item:'考勤',amount:1}]}:r)));
 const stats=summarizeSemester(p,rows);
 assert.throws(()=>semesterReportText('',p,stats));
 assert.throws(()=>semesterReportText('班级',null,stats));
});
