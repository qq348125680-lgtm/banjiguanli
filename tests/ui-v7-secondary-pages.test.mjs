import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const header=read('../src/components/WorkspaceSectionHeading.tsx');
const students=read('../src/components/StudentsPanel.tsx');
const records=read('../src/components/ClassRecordsPanel.tsx');
const reports=read('../src/components/ReportsPanel.tsx');
const preview=read('../src/components/SafePreviewWorkspace.tsx');
const app=read('../src/App.tsx');
const css=read('../src/style.css');

test('student, records and reports reuse the same visual header and do not fabricate auth data',()=>{
 for(const [source,area] of [[students,'students'],[records,'records'],[reports,'reports']]){
  assert.match(source,new RegExp('<WorkspaceSectionHeading area="'+area+'"'));
  assert.doesNotMatch(source,/Math\.random\(|mockStudents|fakeRecords/);
 }
 assert.match(header,/preview\?'无数据预览':'授权内展示'/);
 assert.match(header,/aria-live="polite"/);
 assert.match(students,/loading\?'读取中'/);
 assert.match(reports,/rosterLoaded\?rosterCount:'—'/);
 assert.match(reports,/owned&&pendingCount!==null\?pendingCount:'—'/);
 assert.match(records,/total===null\?'记录总数未知'/);
});
test('student card actions and records filters/export keep existing wiring',()=>{
 assert.match(students,/pageStudents\(students,search,page,pageSize\)/);
 assert.match(students,/onChange=\{e=>onSearch\(e\.target\.value\)\}/);
 assert.match(students,/onClick=\{\(\)=>onSelect\(s\.id\)\}/);
 assert.match(students,/setPageSize\(Number\(e\.target\.value\)\)/);
 assert.match(records,/className="record-tabs"/);
 assert.match(records,/setKind\(item\);setPage\(1\)/);
 assert.match(records,/exportRecordPageCsv\(kind,result\.items,result\.students\)/);
 assert.match(records,/kind==='家校沟通'/);
 assert.match(records,/withReadDeadline\(\(\)=>load\(/);
 assert.match(reports,/summarizeVisibleReviews\(items\)/);
 assert.match(reports,/onClick=\{onReview\}/);
 assert.match(app,/view==='reports'/);
});
test('public preview supports real shared no-data roster, records and analytics layouts',()=>{
 assert.match(preview,/\['reports','数据分析',BarChart3\]/);
 assert.match(preview,/<StudentsPanel students=\{\[\]\} preview/);
 assert.match(preview,/tab==='records'&&<section className="panel class-records v7-records-center"/);
 assert.match(preview,/<WorkspaceSectionHeading area="records" preview/);
 assert.match(preview,/tab==='reports'&&<ReportsPanel preview items=\{\[\]\}/);
 assert.match(preview,/rosterLoaded=\{false\} pendingCount=\{null\}/);
 assert.match(preview,/数据库访问、身份认证及业务写入均不可用/);
 assert.doesNotMatch(preview,/\.rpc\(|\.insert\(|\.update\(|\.delete\(|fetch\(/);
});
test('responsive styles stay scoped to new pages, with clean print and accessible status bars',()=>{
 for(const x of ['.v7-section-hero','.v7-student-center','.v7-records-center','.v7-reports-center','.v7-record-filters','.v7-report-subheading'])assert.ok(css.includes(x));
 assert.match(css,/@media\(max-width:1050px\)/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media print\{\.v7-section-hero/);
 assert.match(reports,/role="img" aria-label=\{/);
 assert.match(reports,/summary\.sampleSize\?count\/summary\.sampleSize\*100:0/);
});
