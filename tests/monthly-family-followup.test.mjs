import test from 'node:test';
import assert from 'node:assert/strict';
import {schoolMonth,monthDates,shiftMonth,verifyMonthlyRows,buildMonthlyReportText} from '../src/lib/class-monthly-case-report.mjs';
import {familyFollowupWindows,verifyFamilyFollowupGroup} from '../src/lib/family-followup-model.mjs';

const cls='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const student='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const fake={id,class_id:cls,student_id:student,kind:'家校沟通',status:'处理中',title:'回访安排',due_on:'2026-11-30'};
const rows=[
 {metric:'created',item:'家校沟通',amount:2},
 {metric:'created',item:'请假',amount:1},
 {metric:'action',item:'创建',amount:3},
 {metric:'action',item:'反馈',amount:2},
 {metric:'action',item:'结案',amount:1},
 {metric:'action',item:'催办',amount:1},
 {metric:'closed',item:'家校沟通',amount:1},
 {metric:'action',item:'退回',amount:1}
];
test('真实月报按自然月和跨年范围而不是简单四周计算',()=>{
 assert.equal(schoolMonth('2026-11-30'),'2026-11');
 assert.deepEqual(monthDates('2026-11'),{start:'2026-11-01',end:'2026-11-30',endExclusive:'2026-12-01',month:'2026-11'});
 assert.deepEqual(monthDates('2028-02'),{start:'2028-02-01',end:'2028-02-29',endExclusive:'2028-03-01',month:'2028-02'});
 assert.deepEqual(monthDates('2026-12'),{start:'2026-12-01',end:'2026-12-31',endExclusive:'2027-01-01',month:'2026-12'});
 assert.equal(shiftMonth('2026-12',1),'2027-01');
 assert.equal(shiftMonth('2027-01',-1),'2026-12');
 assert.equal(shiftMonth('2028-03',-1),'2028-02');
 for(const bad of ['2026-00','2026-13','2026-1','2026-02-03',null])assert.throws(()=>monthDates(bad));
 assert.throws(()=>shiftMonth('2026-11',1.5));
});
test('月报复用已审计操作计数并生成不含个人隐私的中文正文',()=>{
 const result=verifyMonthlyRows(rows);
 assert.equal(result.createdTotal,3);
 assert.equal(result.closedTotal,1);
 assert.equal(result.familyCreated,2);
 assert.equal(result.familyClosed,1);
 assert.equal(result.nudgeCount,1);
 const text=buildMonthlyReportText('26级多媒体制作2班','2026-11',result);
 for(const s of ['2026-11-01 至 2026-11-30','新建工单：3 件','结案操作：1 次','本月新建家校沟通工单：2 件','结案为操作次数'])
  assert.ok(text.includes(s),s);
 assert.doesNotMatch(text,/13800000001|guardian_phone|联系人电话：\d+/);
 assert.throws(()=>buildMonthlyReportText('', '2026-11',result));
 assert.throws(()=>buildMonthlyReportText('班级','bad',result));
 assert.throws(()=>verifyMonthlyRows([...rows,{metric:'created',item:'家校沟通',amount:1}]));
 assert.throws(()=>verifyMonthlyRows([...rows,{metric:'action',item:'创建',amount:4}]));
});
test('回访提醒的三类日期窗口覆盖今天、未来七天、逾期与未安排',()=>{
 const g=familyFollowupWindows('2026-11-30');
 assert.deepEqual(g.map(x=>x.id),['late','week','unscheduled']);
 assert.equal(g[1].to,'2026-12-07');
 assert.equal(verifyFamilyFollowupGroup({data:[{...fake,due_on:'2026-11-29'}],count:1,error:null},g[0],cls).count,1);
 assert.equal(verifyFamilyFollowupGroup({data:[fake],count:1,error:null},g[1],cls).count,1);
 assert.equal(verifyFamilyFollowupGroup({data:[{...fake,due_on:'2026-12-07'}],count:1,error:null},g[1],cls).count,1);
 assert.equal(verifyFamilyFollowupGroup({data:[{...fake,due_on:null}],count:1,error:null},g[2],cls).count,1);
});
test('回访跨班、结案、非家校类别、范围错误或未完整读取一律拒绝',()=>{
 const [late,week,unscheduled]=familyFollowupWindows('2026-11-30');
 const res=(data,g=week,count=1,error=null)=>verifyFamilyFollowupGroup({data,count,error},g,cls);
 for(const row of [
  {...fake,class_id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'},
  {...fake,kind:'考勤'},
  {...fake,status:'已结案'},
  {...fake,due_on:'2026-12-08'},
  {...fake,due_on:'2026-11-29'}
 ])assert.throws(()=>res([row]));
 assert.throws(()=>res([{...fake,due_on:null}],late));
 assert.throws(()=>res([{...fake,due_on:'2026-11-30'}],unscheduled));
 assert.throws(()=>res([],week,null));
 assert.throws(()=>res([],week,0,{code:'42501'}));
 assert.throws(()=>res([fake],week,0));
});
