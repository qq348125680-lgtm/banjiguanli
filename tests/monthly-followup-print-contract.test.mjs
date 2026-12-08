import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('班主任月报从真实SQL聚合，按学校自然月、不读私密联系信息',()=>{
 const sql=read('sql/v7_monthly_case_report_STAGING_ONLY.sql');
 assert.match(sql,/STAGING ONLY/);
 assert.match(sql,/public\.v7_monthly_case_report\(p_class_id uuid,p_month_start date\)/);
 assert.match(sql,/c\.owner_id=v_actor/);
 assert.match(sql,/extract\(day from p_month_start\)<>1/);
 assert.match(sql,/p_month_start::timestamp at time zone 'Asia\/Shanghai'/);
 assert.match(sql,/p_month_start\+interval '1 month'/);
 assert.match(sql,/h\.action='结案'/);
 assert.match(sql,/revoke all on function public\.v7_monthly_case_report/);
 assert.doesNotMatch(sql,/contact_phone|guardian|family_contact_summary|student_name/i);
});
test('PG临时环境验证自然月聚合，跨班/干部/匿名访问与安全回退',()=>{
 const wf=read('.github/workflows/alpha47-postgres-contract.yml');
 const fixture=read('tests/postgres/monthly-case-report.sql');
 const rollback=read('sql/v7_monthly_case_report_STAGING_ONLY_ROLLBACK.sql');
 for(const path of ['v7_monthly_case_report_STAGING_ONLY.sql','monthly-case-report.sql','v7_monthly_case_report_STAGING_ONLY_ROLLBACK.sql'])assert.ok(wf.includes(path),path);
 for(const key of ['monthly created count not equal synthetic source','monthly close actions mismatch','monthly family followup mismatch','delegate can access teacher-only monthly report','other-class teacher can access unrelated monthly report','anonymous monthly report not blocked'])
 assert.ok(fixture.includes(key),key);
 assert.match(rollback,/drop function if exists public\.v7_monthly_case_report/);
 assert.doesNotMatch(rollback,/drop table|delete from public|truncate/i);
});
test('家校回访只读取已授权工单编号、学生、状态和日期，不额外建家长账号',()=>{
 const api=read('src/lib/event-case-api.mjs');
 const ui=read('src/components/FamilyFollowupPanel.tsx');
 const app=read('src/App.tsx');
 const model=read('src/lib/family-followup-model.mjs');
 assert.match(api,/async function familyFollowups\(classId\)/);
 assert.match(api,/\.eq\('kind','家校沟通'\)\.neq\('status','已结案'\)/);
 assert.match(api,/\.is\('due_on',null\)/);
 assert.match(api,/\.eq\('owner_id',u\.id\)\.maybeSingle\(\)/);
 assert.doesNotMatch(api,/contact_phone,|guardian_phone,/);
 assert.match(model,/家校回访任务未完整读取/);
 assert.match(ui,/未来七天待回访|家校沟通回访/);
 assert.match(ui,/onOpen\(row\.id\)/);
 assert.match(app,/owned&&<FamilyFollowupPanel/);
});
test('月报和结案档案真实打印A4，仅打印经过查询的本页而不冒充全量',()=>{
 const monthly=read('src/components/MonthlyCaseReportPanel.tsx');
 const archive=read('src/components/ClosedCaseArchivePanel.tsx');
 const style=read('src/style.css');
 const app=read('src/App.tsx');
 const preview=read('src/components/WeeklyCaseArchivePreview.tsx');
 assert.match(monthly,/activatePrintArea\([\"']print-monthly-case[\"']\)/);
 assert.match(monthly,/navigator\.clipboard\.writeText\(report\)/);
 assert.match(monthly,/new Blob\(/);
 assert.match(monthly,/verifyMonthlyRows\(rows\)/);
 assert.match(archive,/打印当前页档案/);
 assert.match(archive,/仅打印本页/);
 assert.match(archive,/data\.items\.map\(/);
 assert.match(style,/@page\{size:A4 portrait/);
 assert.match(style,/body \*\{visibility:hidden!important\}/);
 assert.match(style,/\.print-document,\.print-document \*\{visibility:visible!important\}/);
 assert.match(app,/<MonthlyCaseReportPanel key=/);
 assert.match(app,/<ClosedCaseArchivePanel key=/);
 assert.match(preview,/打印月报（预览不可用）/);
});
